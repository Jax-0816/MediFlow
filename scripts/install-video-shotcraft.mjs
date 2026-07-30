#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const REPOSITORY = "https://github.com/Vincentwei1021/video-shotcraft.git";
const COMMIT = "d4915443232e89527fdc9d7e79f132ba411fc440";
const git = process.env.VIDEO_SHOTCRAFT_GIT_BIN || "git";
const targetFlag = process.argv.indexOf("--target");
const target = path.resolve(
  targetFlag >= 0 && process.argv[targetFlag + 1]
    ? process.argv[targetFlag + 1]
    : path.join(process.cwd(), ".mediflow", "tools", "video-shotcraft"),
);

function run(args) {
  const result = spawnSync(git, args, {
    stdio: "inherit",
    env: process.env,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} 执行失败（退出码 ${result.status}）`);
  }
}

fs.mkdirSync(path.dirname(target), { recursive: true });
if (!fs.existsSync(path.join(target, ".git"))) {
  if (fs.existsSync(target) && fs.readdirSync(target).length > 0) {
    throw new Error(`目标目录已存在且不是 Git 仓库：${target}`);
  }
  run(["init", target]);
  run(["-C", target, "remote", "add", "origin", REPOSITORY]);
} else {
  const origin = spawnSync(git, ["-C", target, "remote", "get-url", "origin"], {
    encoding: "utf8",
    env: process.env,
  });
  if (origin.status !== 0 || origin.stdout.trim() !== REPOSITORY) {
    throw new Error(`video-shotcraft origin 不匹配：${origin.stdout.trim() || "未配置"}`);
  }
}
run(["-C", target, "fetch", "--depth", "1", "origin", COMMIT]);
run(["-C", target, "checkout", "--detach", COMMIT]);

console.log(`video-shotcraft 已安装到 ${target}`);
console.log(`固定上游提交：${COMMIT}`);
