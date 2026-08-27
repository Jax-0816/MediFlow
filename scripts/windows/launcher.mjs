import { constants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const minimumNodeVersion = [22, 13, 0];
const adminUrl = "http://localhost:3000/admin";
const healthUrl = "http://127.0.0.1:3000/admin";

export function parseNodeVersion(value) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/u.exec(value.trim());
  return match ? match.slice(1, 4).map(Number) : null;
}

export function isSupportedNodeVersion(value) {
  const parsed = parseNodeVersion(value);
  if (!parsed) return false;
  for (let index = 0; index < minimumNodeVersion.length; index += 1) {
    if (parsed[index] > minimumNodeVersion[index]) return true;
    if (parsed[index] < minimumNodeVersion[index]) return false;
  }
  return true;
}

export function decideStartup({
  nodeVersion,
  environmentExists,
  environmentExampleExists,
  nodeModulesExists,
}) {
  if (!isSupportedNodeVersion(nodeVersion)) {
    return { kind: "error", message: "需要 Node.js 22.13.0 或更高版本。" };
  }
  if (!environmentExists) {
    if (!environmentExampleExists) {
      return { kind: "error", message: "找不到 .env.example，无法创建本机配置。" };
    }
    return { kind: "create-environment" };
  }
  return { kind: "start", installDependencies: !nodeModulesExists };
}

export function resolveRepositoryRoot(moduleFilename, platform = process.platform) {
  const pathApi = platform === "win32" ? path.win32 : path;
  return pathApi.resolve(pathApi.dirname(moduleFilename), "..", "..");
}

export function developmentServerLaunch() {
  return {
    file: "npm.cmd",
    args: ["run", "dev", "--", "--hostname", "127.0.0.1"],
  };
}

export function windowsProcessTreeStopCommand(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error("服务进程 ID 无效。");
  return {
    file: "taskkill.exe",
    args: ["/PID", String(pid), "/T", "/F"],
  };
}

export async function waitForServer({
  url,
  timeoutMs,
  intervalMs,
  fetchImpl = fetch,
  sleep = (duration) => new Promise((resolve) => setTimeout(resolve, duration)),
  now = Date.now,
}) {
  const startedAt = now();
  while (now() - startedAt <= timeoutMs) {
    try {
      const response = await fetchImpl(url, { redirect: "manual" });
      if (response.ok || (response.status >= 300 && response.status < 400)) return true;
    } catch {
      // The local development server is still starting.
    }
    await sleep(intervalMs);
  }
  return false;
}

function run(file, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { ...options, shell: false });
    child.once("error", reject);
    child.once("close", (code) => resolve(code ?? 1));
  });
}

async function exists(pathname) {
  try {
    await fs.access(pathname);
    return true;
  } catch {
    return false;
  }
}

export async function main() {
  if (process.platform !== "win32") {
    throw new Error("Windows 一键启动器只能在 Windows 10/11 上运行。");
  }

  const repositoryRoot = resolveRepositoryRoot(fileURLToPath(import.meta.url));
  const environmentPath = path.join(repositoryRoot, ".env.local");
  const environmentExample = path.join(repositoryRoot, ".env.example");
  const decision = decideStartup({
    nodeVersion: process.version,
    environmentExists: await exists(environmentPath),
    environmentExampleExists: await exists(environmentExample),
    nodeModulesExists: await exists(path.join(repositoryRoot, "node_modules")),
  });

  if (decision.kind === "error") throw new Error(decision.message);
  if (decision.kind === "create-environment") {
    await fs.copyFile(environmentExample, environmentPath, constants.COPYFILE_EXCL);
    console.error("已创建 .env.local。请填写 ADMIN_PASSWORD、SESSION_SECRET 和需要使用的 AI 配置，然后重新双击 Start-MediFlow.cmd。");
    process.exitCode = 2;
    return;
  }

  if (decision.installDependencies) {
    console.log("首次运行：正在安装依赖，请保持网络连接……");
    const installCode = await run("npm.cmd", ["install"], {
      cwd: repositoryRoot,
      stdio: "inherit",
    });
    if (installCode !== 0) throw new Error(`依赖安装失败（退出码 ${installCode}）。`);
  }

  console.log("正在启动 MediFlow……");
  const serverLaunch = developmentServerLaunch();
  const server = spawn(serverLaunch.file, serverLaunch.args, {
    cwd: repositoryRoot,
    stdio: "inherit",
    shell: false,
  });
  let serverExited = false;
  server.once("close", () => { serverExited = true; });
  const stopServer = async () => {
    if (serverExited || !server.pid) return;
    const stop = windowsProcessTreeStopCommand(server.pid);
    const stopCode = await run(stop.file, stop.args, {
      cwd: repositoryRoot,
      stdio: "ignore",
    });
    if (stopCode !== 0 && !serverExited) server.kill();
  };
  process.once("SIGINT", () => { void stopServer(); });
  process.once("SIGTERM", () => { void stopServer(); });

  const ready = await waitForServer({
    url: healthUrl,
    timeoutMs: 60_000,
    intervalMs: 1_000,
  });
  if (!ready) {
    await stopServer();
    throw new Error("60 秒内未能启动服务。请检查上方日志，并确认 3000 端口未被其他程序占用。");
  }

  spawn("explorer.exe", [adminUrl], {
    detached: true,
    stdio: "ignore",
    shell: false,
  }).unref();
  console.log(`MediFlow 已在 ${adminUrl} 就绪。关闭此窗口会停止本地服务。`);

  const exitCode = await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("close", (code) => resolve(code ?? 1));
  });
  if (exitCode !== 0) throw new Error(`MediFlow 服务已退出（退出码 ${exitCode}）。`);
}

const invokedDirectly = process.argv[1]
  && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  main().catch((error) => {
    console.error(`启动失败：${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
