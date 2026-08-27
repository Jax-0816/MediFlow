import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { requireAuth } from "@/lib/auth";
import { githubDesktopLaunch } from "@/lib/platform/github-desktop";

const execFileAsync = promisify(execFile);

async function gitRemote() {
  try {
    const { stdout } = await execFileAsync(
      "git",
      ["remote", "get-url", "origin"],
      { cwd: process.cwd(), timeout: 2_000 },
    );
    return stdout.trim()
      .replace(/^git@github\.com:/u, "https://github.com/")
      .replace(/\.git$/u, "");
  } catch {
    return "";
  }
}

export async function POST() {
  try {
    await requireAuth();
    const remote = await gitRemote();
    if (!remote) {
      return Response.json({ error: "未找到 GitHub origin 远程仓库。" }, { status: 400 });
    }
    const launch = githubDesktopLaunch(process.platform, remote);
    await execFileAsync(launch.file, launch.args, {
      cwd: process.cwd(),
      timeout: 3_000,
    });
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return Response.json({ error: "登录已过期" }, { status: 401 });
    }
    return Response.json(
      { error: "无法打开 GitHub Desktop，请确认已安装并手动打开当前仓库。" },
      { status: 400 },
    );
  }
}
