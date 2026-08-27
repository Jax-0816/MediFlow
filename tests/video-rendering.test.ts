import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VideoProject } from "@/lib/schemas";
import { createVideoProjectStore } from "@/lib/video/project-store";
import {
  browserExecutableCandidates,
  createVideoRenderManifest,
  renderVideoProject,
  resolveBrowserExecutable,
} from "@/lib/video/render-project";
import { serveVideoOutput } from "@/lib/video/output-response";
import {
  getSceneOpacity,
  getSceneTransform,
} from "@/video/remotion/VideoComposition";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const temporaryRoots: string[] = [];
const now = "2026-07-30T08:00:00.000Z";

function makeProject(overrides: Partial<VideoProject> = {}): VideoProject {
  return {
    id: "article-video",
    articleSlug: "source-article",
    articleTitle: "源文章标题",
    title: "文章视频",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    fps: 30,
    status: "ready",
    styleDirection: "温暖、克制的纪实电影感",
    scenes: Array.from({ length: 6 }, (_, index) => ({
      id: `scene-${index + 1}`,
      order: index + 1,
      caption: `第 ${index + 1} 幕字幕`,
      narration: `第 ${index + 1} 幕旁白`,
      imagePrompt: `竖屏电影感画面 ${index + 1}`,
      imageFile: `scene-${index + 1}.jpg`,
      durationFrames: 150,
      shotRecipe: "slow-push-in",
      motion: "push-in",
    })),
    narrationFile: "",
    bgmFile: "",
    outputFile: "",
    error: "",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

async function makeStoreWithProject(project = makeProject()) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-render-"));
  temporaryRoots.push(root);
  const store = createVideoProjectStore({
    dataRoot: path.join(root, "data"),
    privateRoot: path.join(root, ".mediflow", "video-projects"),
  });
  await store.save(project);
  return { root, store };
}

async function writeSceneImages(
  store: Awaited<ReturnType<typeof makeStoreWithProject>>["store"],
  project = makeProject(),
) {
  const imagesDirectory = store.privatePath(project.id, "images");
  await fs.mkdir(imagesDirectory, { recursive: true });
  await Promise.all(project.scenes.map((scene) => (
    fs.writeFile(path.join(imagesDirectory, scene.imageFile), `image:${scene.id}`)
  )));
}

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(temporaryRoots.splice(0).map((root) => (
    fs.rm(root, { recursive: true, force: true })
  )));
});

describe("Remotion render manifest", () => {
  it("sorts scenes and derives the exact composition duration", () => {
    const project = makeProject({
      scenes: makeProject().scenes
        .map((scene, index) => ({ ...scene, durationFrames: 145 + index * 2 }))
        .reverse(),
    });

    const manifest = createVideoRenderManifest(project);

    expect(manifest.composition).toEqual({
      id: "MediFlowVideo",
      width: 1080,
      height: 1920,
      fps: 30,
      durationInFrames: 900,
    });
    expect(manifest.inputProps.project.scenes.map((scene) => scene.id)).toEqual([
      "scene-1",
      "scene-2",
      "scene-3",
      "scene-4",
      "scene-5",
      "scene-6",
    ]);
  });

  it("turns shot motion into restrained deterministic frame styles", () => {
    expect(getSceneTransform("push-in", 0, 150)).toBe(
      "translate3d(0%, 0%, 0) scale(1.03)",
    );
    expect(getSceneTransform("push-in", 149, 150)).toBe(
      "translate3d(0%, 0%, 0) scale(1.14)",
    );
    expect(getSceneTransform("pan-left", 149, 150)).toBe(
      "translate3d(-4%, 0%, 0) scale(1.08)",
    );
    expect(getSceneOpacity(0, 150)).toBe(0);
    expect(getSceneOpacity(15, 150)).toBe(1);
    expect(getSceneOpacity(149, 150)).toBeLessThan(0.1);
  });

  it("uses an explicit local browser and rejects a stale configured path", () => {
    expect(resolveBrowserExecutable({
      configuredPath: "/opt/browser",
      platform: "darwin",
      exists: (candidate) => candidate === "/opt/browser",
    })).toBe("/opt/browser");
    expect(() => resolveBrowserExecutable({
      configuredPath: "/missing/browser",
      platform: "darwin",
      exists: () => false,
    })).toThrow("MEDIFLOW_BROWSER_EXECUTABLE");
    expect(resolveBrowserExecutable({
      platform: "darwin",
      exists: (candidate) => candidate.includes("Google Chrome.app"),
    })).toBeNull();
  });

  it("builds Windows Remotion, Chrome, and Edge candidates from injected directories", () => {
    expect(browserExecutableCandidates({
      platform: "win32",
      arch: "x64",
      cwd: "C:\\MediFlow",
      env: {
        PROGRAMFILES: "C:\\Program Files",
        "PROGRAMFILES(X86)": "C:\\Program Files (x86)",
        LOCALAPPDATA: "C:\\Users\\mac\\AppData\\Local",
      },
    })).toEqual([
      "C:\\MediFlow\\node_modules\\.remotion\\chrome-headless-shell\\win64\\chrome-headless-shell-win64\\chrome-headless-shell.exe",
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Users\\mac\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Users\\mac\\AppData\\Local\\Microsoft\\Edge\\Application\\msedge.exe",
    ]);
  });

  it("returns the first installed Windows candidate after the configured path", () => {
    const installed = "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe";
    expect(resolveBrowserExecutable({
      platform: "win32",
      arch: "x64",
      cwd: "C:\\MediFlow",
      env: { PROGRAMFILES: "C:\\Program Files" },
      exists: (candidate) => candidate === installed,
    })).toBe(installed);
  });
});

describe("local video rendering", () => {
  it("refuses to start when a referenced scene image is not on disk", async () => {
    const { store } = await makeStoreWithProject();
    const engine = vi.fn();

    await expect(renderVideoProject("article-video", { store, engine }))
      .rejects.toThrow("scene-1");

    expect(engine).not.toHaveBeenCalled();
    await expect(store.get("article-video")).resolves.toMatchObject({
      status: "ready",
      outputFile: "",
    });
  });

  it("persists rendering before work and rendered only after a private MP4 exists", async () => {
    const { store } = await makeStoreWithProject();
    await writeSceneImages(store);
    const engine = vi.fn(async ({ outputPath }: { outputPath: string }) => {
      await expect(store.get("article-video")).resolves.toMatchObject({
        status: "rendering",
        outputFile: "",
      });
      await fs.writeFile(outputPath, Buffer.from("private mp4"));
    });

    const rendered = await renderVideoProject("article-video", {
      store,
      engine,
      now: () => "2026-07-30T08:01:00.000Z",
    });

    expect(rendered).toMatchObject({
      status: "rendered",
      error: "",
      updatedAt: "2026-07-30T08:01:00.000Z",
    });
    expect(rendered.outputFile).toMatch(/^final-[a-f0-9-]+\.mp4$/u);
    await expect(fs.readFile(store.privatePath("article-video", "output", rendered.outputFile), "utf8"))
      .resolves.toBe("private mp4");
  });

  it("allows only one renderer to enter before the first asynchronous store read", async () => {
    const { store } = await makeStoreWithProject();
    await writeSceneImages(store);
    let release = () => undefined;
    const engine = vi.fn(({ outputPath }: { outputPath: string }) => (
      new Promise<void>((resolve) => {
        release = () => {
          fs.writeFile(outputPath, "one render").then(() => resolve());
        };
      })
    ));

    const first = renderVideoProject("article-video", { store, engine });
    const second = renderVideoProject("article-video", { store, engine });
    await expect(second).rejects.toMatchObject({ status: 409 });
    await vi.waitFor(() => expect(engine).toHaveBeenCalledOnce());
    release();
    await expect(first).resolves.toMatchObject({ status: "rendered" });
    expect(engine).toHaveBeenCalledOnce();
  });

  it("recovers a stale file lock and an interrupted rendering status", async () => {
    const project = makeProject({ status: "rendering" });
    const { store } = await makeStoreWithProject(project);
    await writeSceneImages(store, project);
    await fs.mkdir(store.privatePath(project.id), { recursive: true });
    await fs.writeFile(
      store.privatePath(project.id, "render.lock"),
      JSON.stringify({ startedAt: 1_000 }),
    );
    const engine = vi.fn(async ({ outputPath }: { outputPath: string }) => {
      await fs.writeFile(outputPath, "recovered render");
    });

    await expect(renderVideoProject(project.id, {
      store,
      engine,
      nowMs: () => 1_000 + 31 * 60 * 1000,
    })).resolves.toMatchObject({ status: "rendered" });
    await expect(fs.stat(store.privatePath(project.id, "render.lock"))).rejects.toMatchObject({
      code: "ENOENT",
    });
  });

  it("durably records a recoverable failure without losing project assets", async () => {
    const { store } = await makeStoreWithProject();
    await writeSceneImages(store);
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(renderVideoProject("article-video", {
      store,
      engine: async () => {
        throw new Error("Chrome renderer unavailable");
      },
      now: () => "2026-07-30T08:02:00.000Z",
    })).rejects.toThrow("请检查 Chrome");

    await expect(store.get("article-video")).resolves.toMatchObject({
      status: "failed",
      outputFile: "",
      error: "视频渲染失败，请检查 Chrome、素材格式和本地磁盘空间后重试",
      updatedAt: "2026-07-30T08:02:00.000Z",
    });
    await expect(fs.readFile(store.privatePath("article-video", "images", "scene-1.jpg"), "utf8"))
      .resolves.toBe("image:scene-1");
  });

  it("keeps the previous MP4 downloadable when a re-render fails", async () => {
    const project = makeProject({
      status: "rendered",
      outputFile: "final.mp4",
    });
    const { store } = await makeStoreWithProject(project);
    await writeSceneImages(store, project);
    const previousOutput = store.privatePath(project.id, "output", "final.mp4");
    await fs.mkdir(path.dirname(previousOutput), { recursive: true });
    await fs.writeFile(previousOutput, "previous render");
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(renderVideoProject(project.id, {
      store,
      engine: async () => {
        throw new Error("secret executable path");
      },
    })).rejects.toThrow("请检查 Chrome");

    await expect(store.get(project.id)).resolves.toMatchObject({
      status: "rendered",
      outputFile: "final.mp4",
      error: "视频渲染失败，请检查 Chrome、素材格式和本地磁盘空间后重试",
    });
    await expect(fs.readFile(previousOutput, "utf8")).resolves.toBe("previous render");
  });

  it("does not replace the previous MP4 when committing new metadata fails", async () => {
    const project = makeProject({ status: "rendered", outputFile: "final-old.mp4" });
    const { store } = await makeStoreWithProject(project);
    await writeSceneImages(store, project);
    const previousOutput = store.privatePath(project.id, "output", project.outputFile);
    await fs.mkdir(path.dirname(previousOutput), { recursive: true });
    await fs.writeFile(previousOutput, "previous render");
    let rejectedCommit = false;
    const guardedStore = {
      ...store,
      save: async (input: unknown) => {
        const candidate = input as VideoProject;
        if (candidate.status === "rendered"
          && candidate.outputFile !== project.outputFile
          && !rejectedCommit) {
          rejectedCommit = true;
          throw new Error("metadata disk full");
        }
        return store.save(input);
      },
    };
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(renderVideoProject(project.id, {
      store: guardedStore,
      engine: async ({ outputPath }) => fs.writeFile(outputPath, "new render"),
    })).rejects.toThrow("请检查 Chrome");

    await expect(fs.readFile(previousOutput, "utf8")).resolves.toBe("previous render");
    expect(await fs.readdir(path.dirname(previousOutput))).toEqual(["final-old.mp4"]);
    await expect(store.get(project.id)).resolves.toMatchObject({
      status: "rendered",
      outputFile: "final-old.mp4",
    });
  });
});

describe("private rendered output", () => {
  it("checks authentication before project metadata or files", async () => {
    const get = vi.fn();
    const response = await serveVideoOutput(new Request("http://localhost/output"), "article-video", {
      authenticate: async () => {
        throw new Error("UNAUTHORIZED");
      },
      store: {
        get,
        privatePath: vi.fn(),
      },
    });

    expect(response.status).toBe(401);
    expect(get).not.toHaveBeenCalled();
  });

  it("streams only the rendered project's private MP4 as an attachment", async () => {
    const project = makeProject({ status: "scheduled", outputFile: "final.mp4" });
    const { store } = await makeStoreWithProject(project);
    const outputPath = store.privatePath(project.id, "output", "final.mp4");
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, Buffer.from("private mp4"));

    const response = await serveVideoOutput(new Request("http://localhost/output"), project.id, {
      authenticate: async () => undefined,
      store,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("video/mp4");
    expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(Buffer.from(await response.arrayBuffer()).toString("utf8")).toBe("private mp4");
  });

  it("streams byte ranges and rejects unsatisfiable ranges", async () => {
    const project = makeProject({ status: "rendered", outputFile: "final.mp4" });
    const { store } = await makeStoreWithProject(project);
    const outputPath = store.privatePath(project.id, "output", "final.mp4");
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, "0123456789");

    const partial = await serveVideoOutput(new Request("http://localhost/output", {
      headers: { range: "bytes=2-5" },
    }), project.id, { authenticate: async () => undefined, store });
    expect(partial.status).toBe(206);
    expect(partial.headers.get("accept-ranges")).toBe("bytes");
    expect(partial.headers.get("content-range")).toBe("bytes 2-5/10");
    expect(await partial.text()).toBe("2345");

    const invalid = await serveVideoOutput(new Request("http://localhost/output", {
      headers: { range: "bytes=20-30" },
    }), project.id, { authenticate: async () => undefined, store });
    expect(invalid.status).toBe(416);
    expect(invalid.headers.get("content-range")).toBe("bytes */10");
  });
});

describe("video-shotcraft local installer", () => {
  it("clones the reference library and detaches at the approved upstream commit", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-shotcraft-"));
    temporaryRoots.push(root);
    const fakeGit = path.join(root, "fake-git");
    const log = path.join(root, "git.log");
    const target = path.join(root, "tools", "video-shotcraft");
    await fs.writeFile(fakeGit, `#!/bin/sh
printf '%s\\n' "$*" >> "$VIDEO_SHOTCRAFT_TEST_LOG"
if [ "$1" = "init" ]; then mkdir -p "$2/.git"; fi
`, { mode: 0o755 });

    const { stdout } = await execFileAsync(process.execPath, [
      path.join(process.cwd(), "scripts", "install-video-shotcraft.mjs"),
      "--target",
      target,
    ], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        VIDEO_SHOTCRAFT_GIT_BIN: fakeGit,
        VIDEO_SHOTCRAFT_TEST_LOG: log,
      },
    });

    expect(await fs.readFile(log, "utf8")).toBe(
      `init ${target}\n`
      + `-C ${target} remote add origin https://github.com/Vincentwei1021/video-shotcraft.git\n`
      + `-C ${target} fetch --depth 1 origin d4915443232e89527fdc9d7e79f132ba411fc440\n`
      + `-C ${target} checkout --detach d4915443232e89527fdc9d7e79f132ba411fc440\n`,
    );
    expect(stdout).toContain(target);
  });

  it("refuses to fetch into an existing checkout with a different origin", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-shotcraft-origin-"));
    temporaryRoots.push(root);
    const fakeGit = path.join(root, "fake-git");
    const log = path.join(root, "git.log");
    const target = path.join(root, "tools", "video-shotcraft");
    await fs.mkdir(path.join(target, ".git"), { recursive: true });
    await fs.writeFile(fakeGit, `#!/bin/sh
printf '%s\\n' "$*" >> "$VIDEO_SHOTCRAFT_TEST_LOG"
if [ "$4" = "get-url" ]; then printf '%s\\n' 'https://example.com/untrusted.git'; fi
`, { mode: 0o755 });

    await expect(execFileAsync(process.execPath, [
      path.join(process.cwd(), "scripts", "install-video-shotcraft.mjs"),
      "--target",
      target,
    ], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        VIDEO_SHOTCRAFT_GIT_BIN: fakeGit,
        VIDEO_SHOTCRAFT_TEST_LOG: log,
      },
    })).rejects.toThrow();

    expect(await fs.readFile(log, "utf8")).toBe(
      `-C ${target} remote get-url origin\n`,
    );
  });
});
