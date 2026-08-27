import { describe, expect, it } from "vitest";
import { githubDesktopLaunch } from "@/lib/platform/github-desktop";

describe("GitHub Desktop platform launch", () => {
  const repositoryUrl = "https://github.com/example/mediflow";

  it("builds a parameterized macOS launch without a shell", () => {
    expect(githubDesktopLaunch("darwin", repositoryUrl)).toEqual({
      file: "open",
      args: ["-a", "GitHub Desktop", repositoryUrl],
    });
  });

  it("opens the registered GitHub Desktop protocol through Explorer on Windows", () => {
    expect(githubDesktopLaunch("win32", repositoryUrl)).toEqual({
      file: "explorer.exe",
      args: [`x-github-client://openRepo/${repositoryUrl}`],
    });
  });

  it("rejects unsupported systems and unsafe repository URLs", () => {
    expect(() => githubDesktopLaunch("linux", repositoryUrl))
      .toThrow("当前系统不支持自动打开 GitHub Desktop");
    expect(() => githubDesktopLaunch("win32", "https://example.com/$(calc).git"))
      .toThrow("GitHub 仓库地址无效");
  });
});
