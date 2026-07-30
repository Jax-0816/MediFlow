import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  videoProjectIdSchema,
  videoProjectSchema,
  type VideoProject,
} from "@/lib/schemas";
import {
  createVideoProjectStore,
  deriveVideoProjectReadiness,
  resolvePrivateProjectPath,
} from "@/lib/video/project-store";
import { selectShotRecipe } from "@/lib/video/shotcraft";

const temporaryRoots: string[] = [];
const now = "2026-07-30T08:00:00.000Z";

function makeScenes(count = 6, withImages = true) {
  return Array.from({ length: count }, (_, index) => ({
    id: `scene-${index + 1}`,
    order: index + 1,
    caption: `第 ${index + 1} 幕字幕`,
    narration: `第 ${index + 1} 幕旁白`,
    imagePrompt: `竖屏电影感画面 ${index + 1}`,
    imageFile: withImages ? `scene-${index + 1}.jpg` : "",
    durationFrames: 150,
    shotRecipe: "slow-push-in",
    motion: "push-in" as const,
  }));
}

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
    scenes: makeScenes(),
    narrationFile: "",
    bgmFile: "",
    outputFile: "",
    error: "",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

describe("video project schema", () => {
  it("accepts only safe project identifiers", () => {
    expect(videoProjectIdSchema.parse("article-video-01")).toBe("article-video-01");
    for (const unsafe of ["../secret", "video/project", ".hidden", "UPPERCASE", "a"]) {
      expect(() => videoProjectIdSchema.parse(unsafe)).toThrow();
    }
  });

  it("requires 6 to 10 scenes", () => {
    expect(() => videoProjectSchema.parse(makeProject({ scenes: makeScenes(5) }))).toThrow();
    expect(videoProjectSchema.parse(makeProject({ scenes: makeScenes(6) })).scenes).toHaveLength(6);
    expect(videoProjectSchema.parse(makeProject({ scenes: makeScenes(10) })).scenes).toHaveLength(10);
    expect(() => videoProjectSchema.parse(makeProject({ scenes: makeScenes(11) }))).toThrow();
  });

  it("keeps the total duration between 30 and 60 seconds", () => {
    expect(() => videoProjectSchema.parse(makeProject({
      scenes: makeScenes().map((scene) => ({ ...scene, durationFrames: 149 })),
    }))).toThrow();
    expect(videoProjectSchema.parse(makeProject()).scenes).toHaveLength(6);
    expect(() => videoProjectSchema.parse(makeProject({
      scenes: makeScenes(10).map((scene) => ({ ...scene, durationFrames: 181 })),
    }))).toThrow();
  });

  it("accepts empty or opaque asset filenames without embedding directories", () => {
    const parsed = videoProjectSchema.parse(makeProject({
      scenes: makeScenes().map((scene, index) => ({ ...scene, imageFile: index ? scene.imageFile : "scene_01.webp" })),
      narrationFile: "narration-final.mp3",
      bgmFile: "bgm.m4a",
      outputFile: "final-v1.mp4",
    }));

    expect(parsed.scenes[0].imageFile).toBe("scene_01.webp");
    expect(videoProjectSchema.parse(makeProject({
      scenes: makeScenes(6, false),
      narrationFile: "",
      bgmFile: "",
      outputFile: "",
      status: "awaiting-assets",
    })).outputFile).toBe("");
  });

  it("rejects traversal, directory, absolute, hidden, and dot asset references", () => {
    const malicious = [
      "../secret.jpg",
      "images/scene.jpg",
      String.raw`images\scene.jpg`,
      "/tmp/scene.jpg",
      ".hidden.jpg",
      "..",
      ".",
    ];

    for (const value of malicious) {
      expect(() => videoProjectSchema.parse(makeProject({
        scenes: makeScenes().map((scene, index) => index === 0 ? { ...scene, imageFile: value } : scene),
      }))).toThrow();
      expect(() => videoProjectSchema.parse(makeProject({ narrationFile: value }))).toThrow();
      expect(() => videoProjectSchema.parse(makeProject({ bgmFile: value }))).toThrow();
      expect(() => videoProjectSchema.parse(makeProject({ outputFile: value }))).toThrow();
    }
  });

  it("requires unique scene identifiers and a unique continuous order from one", () => {
    const duplicateIds = makeScenes().map((scene, index) => index === 1 ? { ...scene, id: "scene-1" } : scene);
    const duplicateOrder = makeScenes().map((scene, index) => index === 1 ? { ...scene, order: 1 } : scene);
    const skippedOrder = makeScenes().map((scene, index) => index === 5 ? { ...scene, order: 7 } : scene);

    expect(() => videoProjectSchema.parse(makeProject({ scenes: duplicateIds }))).toThrow();
    expect(() => videoProjectSchema.parse(makeProject({ scenes: duplicateOrder }))).toThrow();
    expect(() => videoProjectSchema.parse(makeProject({ scenes: skippedOrder }))).toThrow();
  });
});

describe("video project readiness", () => {
  it("reports every scene that is missing a confirmed image", () => {
    const project = makeProject({
      scenes: makeScenes().map((scene, index) => index === 1 || index === 4
        ? { ...scene, imageFile: "" }
        : scene),
    });

    expect(deriveVideoProjectReadiness(project)).toEqual({
      ready: false,
      missingSceneIds: ["scene-2", "scene-5"],
      status: "awaiting-assets",
    });
  });

  it("allows rendering without optional narration or background music", () => {
    expect(deriveVideoProjectReadiness(makeProject({
      narrationFile: "",
      bgmFile: "",
    }))).toEqual({
      ready: true,
      missingSceneIds: [],
      status: "ready",
    });
  });

  it("never reports a project with a malicious image reference as ready", () => {
    const project = makeProject({
      scenes: makeScenes().map((scene, index) => index === 0
        ? { ...scene, imageFile: "../secret.jpg" }
        : scene),
    });

    expect(() => deriveVideoProjectReadiness(project)).toThrow();
  });
});

describe("video project store", () => {
  it("persists validated JSON metadata and lists it after a fresh store instance", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-video-"));
    temporaryRoots.push(root);
    const dataRoot = path.join(root, "data");
    const privateRoot = path.join(root, ".mediflow");
    const first = createVideoProjectStore({ dataRoot, privateRoot });

    await first.save(makeProject());

    const metadata = JSON.parse(await fs.readFile(path.join(dataRoot, "article-video.json"), "utf8"));
    expect(metadata.id).toBe("article-video");
    expect(metadata.scenes).toHaveLength(6);
    const second = createVideoProjectStore({ dataRoot, privateRoot });
    await expect(second.get("article-video")).resolves.toMatchObject({
      id: "article-video",
      articleSlug: "source-article",
    });
    await expect(second.list()).resolves.toEqual([
      expect.objectContaining({ id: "article-video" }),
    ]);
  });

  it("rejects invalid data before replacing an existing project", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-video-"));
    temporaryRoots.push(root);
    const store = createVideoProjectStore({
      dataRoot: path.join(root, "data"),
      privateRoot: path.join(root, ".mediflow"),
    });
    await store.save(makeProject());

    await expect(store.save({ ...makeProject(), scenes: makeScenes(5) })).rejects.toThrow();
    const persisted = await store.get("article-video");
    expect(persisted?.scenes).toHaveLength(6);
  });

  it("keeps private paths inside one safe project directory", () => {
    const root = path.join(os.tmpdir(), "mediflow-private");
    expect(resolvePrivateProjectPath(root, "article-video", "images", "scene-1.jpg"))
      .toBe(path.join(root, "article-video", "images", "scene-1.jpg"));
    expect(() => resolvePrivateProjectPath(root, "../secret", "images", "scene.jpg")).toThrow();
    expect(() => resolvePrivateProjectPath(root, "article-video", "..", "secret")).toThrow();
    expect(() => resolvePrivateProjectPath(root, "article-video", "images", "../secret")).toThrow();
  });

  it("keeps concurrent saves independent and leaves no temporary metadata files", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-video-"));
    temporaryRoots.push(root);
    const dataRoot = path.join(root, "data");
    const store = createVideoProjectStore({
      dataRoot,
      privateRoot: path.join(root, ".mediflow"),
    });
    const originalNow = Date.now;
    Date.now = () => 123456789;
    try {
      const results = await Promise.allSettled([
        store.save(makeProject({ title: "并发保存版本一" })),
        store.save(makeProject({ title: "并发保存版本二" })),
      ]);
      expect(results.map((result) => result.status)).toEqual(["fulfilled", "fulfilled"]);
    } finally {
      Date.now = originalNow;
    }

    const persisted = await store.get("article-video");
    expect(["并发保存版本一", "并发保存版本二"]).toContain(persisted?.title);
    expect((await fs.readdir(dataRoot)).filter((file) => file.endsWith(".tmp"))).toEqual([]);
  });
});

describe("shotcraft adapter", () => {
  it("selects a deterministic supported recipe from scene intent and order", () => {
    expect(selectShotRecipe({ caption: "打开产品首页，聚焦核心功能", narration: "先看主界面" }, 0)).toEqual({
      recipe: "hero-push-in",
      motion: "push-in",
      reference: "video-shotcraft:hero-product-reveal",
    });
    expect(selectShotRecipe({ caption: "对比左右两个方案", narration: "差异非常明显" }, 1)).toEqual({
      recipe: "comparison-pan",
      motion: "pan-right",
      reference: "video-shotcraft:split-screen-comparison",
    });
    expect(selectShotRecipe({ caption: "普通过渡场景", narration: "继续往下看" }, 2))
      .toEqual(selectShotRecipe({ caption: "普通过渡场景", narration: "继续往下看" }, 2));
  });
});
