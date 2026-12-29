import { describe, expect, it, vi } from "vitest";
import {
  decideStartup,
  npmLaunch,
  developmentServerLaunch,
  isSupportedNodeVersion,
  parseNodeVersion,
  resolveRepositoryRoot,
  waitForServer,
  windowsProcessTreeStopCommand,
} from "@/scripts/windows/launcher.mjs";

describe("Windows launcher core", () => {
  it("parses Node versions and enforces the 22.13 minimum", () => {
    expect(parseNodeVersion("v22.13.0\r\n")).toEqual([22, 13, 0]);
    expect(parseNodeVersion("not-a-version")).toBeNull();
    expect(isSupportedNodeVersion("v22.12.9")).toBe(false);
    expect(isSupportedNodeVersion("v22.13.0")).toBe(true);
    expect(isSupportedNodeVersion("v23.0.0")).toBe(true);
  });

  it("resolves the repository root with Windows path semantics", () => {
    expect(resolveRepositoryRoot(
      "C:\\Users\\mac\\MediFlow\\scripts\\windows\\launcher.mjs",
      "win32",
    )).toBe("C:\\Users\\mac\\MediFlow");
  });

  it("binds the development server to loopback and stops only its process tree", () => {
    expect(developmentServerLaunch()).toEqual({
      file: "cmd.exe",
      args: ["/d", "/s", "/c", "npm.cmd run dev -- --hostname 127.0.0.1"],
    });
    expect(npmLaunch("install").args.at(-1)).toBe("npm.cmd install");
    expect(() => npmLaunch("install & arbitrary-command")).toThrow();
    expect(windowsProcessTreeStopCommand(4242)).toEqual({
      file: "taskkill.exe",
      args: ["/PID", "4242", "/T", "/F"],
    });
  });

  it("creates the environment once and installs only when dependencies are absent", () => {
    expect(decideStartup({
      nodeVersion: "v22.13.0",
      environmentExists: false,
      environmentExampleExists: true,
      nodeModulesExists: false,
    })).toEqual({ kind: "create-environment" });

    expect(decideStartup({
      nodeVersion: "v22.13.0",
      environmentExists: true,
      environmentExampleExists: true,
      nodeModulesExists: false,
    })).toEqual({ kind: "start", installDependencies: true });

    expect(decideStartup({
      nodeVersion: "v22.13.0",
      environmentExists: true,
      environmentExampleExists: true,
      nodeModulesExists: true,
    })).toEqual({ kind: "start", installDependencies: false });
  });

  it("returns actionable errors for unsupported Node or a missing template", () => {
    expect(decideStartup({
      nodeVersion: "v20.0.0",
      environmentExists: true,
      environmentExampleExists: true,
      nodeModulesExists: true,
    })).toEqual({ kind: "error", message: "需要 Node.js 22.13.0 或更高版本。" });
    expect(decideStartup({
      nodeVersion: "v22.13.0",
      environmentExists: false,
      environmentExampleExists: false,
      nodeModulesExists: true,
    })).toEqual({ kind: "error", message: "找不到 .env.example，无法创建本机配置。" });
  });

  it("polls until the local admin server responds", async () => {
    const fetchImpl = vi.fn()
      .mockRejectedValueOnce(new Error("not ready"))
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true });
    const sleep = vi.fn().mockResolvedValue(undefined);

    await expect(waitForServer({
      url: "http://localhost:3000/admin",
      timeoutMs: 5_000,
      intervalMs: 500,
      fetchImpl,
      sleep,
      now: (() => {
        let current = 0;
        return () => current += 500;
      })(),
    })).resolves.toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("stops readiness checks when the child exits", async () => {
    const fetchImpl = vi.fn();
    await expect(waitForServer({url:"http://localhost:3000/admin", timeoutMs:1000,
      intervalMs:10, fetchImpl, shouldContinue:()=>false})).resolves.toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("stops polling after the readiness deadline", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("not ready"));
    const sleep = vi.fn().mockResolvedValue(undefined);
    const times = [0, 500, 1_000, 1_500];

    await expect(waitForServer({
      url: "http://localhost:3000/admin",
      timeoutMs: 1_000,
      intervalMs: 500,
      fetchImpl,
      sleep,
      now: () => times.shift() ?? 1_500,
    })).resolves.toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
