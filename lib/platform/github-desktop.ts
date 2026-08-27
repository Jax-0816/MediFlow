export type GitHubDesktopLaunch = {
  file: string;
  args: string[];
};

export function githubDesktopLaunch(
  platform: NodeJS.Platform,
  repositoryUrl: string,
): GitHubDesktopLaunch {
  let parsed: URL;
  try {
    parsed = new URL(repositoryUrl);
  } catch {
    throw new Error("GitHub 仓库地址无效");
  }
  if (parsed.protocol !== "https:"
    || parsed.hostname !== "github.com"
    || parsed.username
    || parsed.password
    || parsed.search
    || parsed.hash
    || parsed.pathname.split("/").filter(Boolean).length !== 2) {
    throw new Error("GitHub 仓库地址无效");
  }

  if (platform === "darwin") {
    return {
      file: "open",
      args: ["-a", "GitHub Desktop", repositoryUrl],
    };
  }
  if (platform === "win32") {
    return {
      file: "explorer.exe",
      args: [`x-github-client://openRepo/${repositoryUrl}`],
    };
  }
  throw new Error("当前系统不支持自动打开 GitHub Desktop");
}
