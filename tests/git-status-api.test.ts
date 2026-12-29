import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const exec = promisify(execFile);

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ requireAuth: mocks.requireAuth }));

import { GET } from "@/app/api/admin/git/route";

const roots: string[] = [];
const originalCwd = process.cwd();

async function writeFile(root: string, file: string, value: string) {
  const target = path.join(root, file);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, value);
}

describe("admin git status route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAuth.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    process.chdir(originalCwd);
    await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
  });

  it("reports an unknown state for a ZIP without Git metadata", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-zip-status-"));
    roots.push(root);
    process.chdir(root);
    const payload = await (await GET()).json();
    expect(payload.error).toBe("Git 状态读取失败");
  });

  it("keeps authentication required when Git is unavailable", async () => {
    mocks.requireAuth.mockRejectedValue(new Error("unauthorized"));
    expect((await GET()).status).toBe(401);
  });

  it("counts source changes separately from generated local content", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-git-status-"));
    roots.push(root);
    await exec("git", ["init"], { cwd: root });
    process.chdir(root);

    await writeFile(root, "app/api/admin/example/route.ts", "export const runtime = 'nodejs';\n");
    await writeFile(root, "data/trends.json", "[]\n");
    await writeFile(root, "data/video-projects/example.json", "{}\n");
    await writeFile(root, "content/articles/posts/generated.md", "---\nstatus: draft\n---\n");
    await writeFile(root, "graphify-out/graph.json", "{}\n");

    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      dirty: true,
      count: 1,
      syncableCount: 1,
      generatedCount: 4,
      totalCount: 5,
    });
  });
});
