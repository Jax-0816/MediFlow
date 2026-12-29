import AdmZip from "adm-zip";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { videoProjectSchema, type VideoProject } from "@/lib/schemas";
import { createOpenCutPackage } from "@/lib/video/opencut";
import { createVideoProjectStore } from "@/lib/video/project-store";

const roots: string[] = [];
const now = "2026-08-10T08:00:00.000Z";

function makeProject(): VideoProject {
  return {
    id: "opencut-demo-video",
    articleSlug: "opencut-demo",
    articleTitle: "OpenCut 集成演示",
    title: "OpenCut 集成演示 · 竖屏视频",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    fps: 30,
    status: "rendered",
    cutStatus: "none",
    styleDirection: "清晰、克制的纪实电影感",
    scenes: Array.from({ length: 6 }, (_, index) => ({
      id: `scene-${index + 1}`,
      order: index + 1,
      caption: `第 ${index + 1} 幕`,
      narration: `第 ${index + 1} 幕旁白`,
      imagePrompt: `竖屏画面 ${index + 1}`,
      imageFile: `scene-${index + 1}.jpg`,
      durationFrames: 150,
      shotRecipe: "hero-push-in",
      motion: "push-in",
    })),
    narrationFile: "narration.mp3",
    bgmFile: "bgm.mp3",
    outputFile: "draft.mp4",
    error: "",
    createdAt: now,
    updatedAt: now,
  };
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

describe("OpenCut handoff package", () => {
  it("exports a portable zip with a relative manifest and available assets", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-opencut-"));
    roots.push(root);
    const store = createVideoProjectStore({
      dataRoot: path.join(root, "data"),
      privateRoot: path.join(root, "private"),
      opencutRoot: path.join(root, "opencut"),
    });
    const project = makeProject();
    await store.save(project);
    await fs.mkdir(store.privatePath(project.id, "images"), { recursive: true });
    await fs.mkdir(store.privatePath(project.id, "audio"), { recursive: true });
    await fs.mkdir(store.privatePath(project.id, "output"), { recursive: true });
    await Promise.all([
      ...project.scenes.map((scene) => fs.writeFile(
        store.privatePath(project.id, "images", scene.imageFile),
        `image-${scene.id}`,
      )),
      fs.writeFile(store.privatePath(project.id, "audio", project.narrationFile), "narration"),
      fs.writeFile(store.privatePath(project.id, "audio", project.bgmFile), "bgm"),
      fs.writeFile(store.privatePath(project.id, "output", project.outputFile), "draft"),
    ]);

    const result = await createOpenCutPackage(project.id, { store });
    const zip = new AdmZip(result.packagePath);
    const manifest = JSON.parse(zip.readAsText("manifest.json")) as {
      project: { id: string; width: number; height: number; fps: number };
      assets: { scenes: Array<{ file: string }>; narration?: { file: string }; bgm?: { file: string }; draft?: { file: string } };
    };
    const names = zip.getEntries().map((entry) => entry.entryName);

    expect(result.item.cutStatus).toBe("exported");
    expect(result.item.opencutPackage?.manifestPath).toBe("manifest.json");
    expect(manifest.project).toMatchObject({ id: project.id, width: 1080, height: 1920, fps: 30 });
    expect(manifest.assets.scenes).toHaveLength(6);
    expect(manifest.assets.scenes.every((scene) => scene.file.startsWith("assets/"))).toBe(true);
    expect(manifest.assets.narration?.file).toBe("assets/audio/narration.mp3");
    expect(manifest.assets.bgm?.file).toBe("assets/audio/bgm.mp3");
    expect(manifest.assets.draft?.file).toBe("assets/draft.mp4");
    expect(names).toContain("manifest.json");
    expect(names).toContain("assets/audio/narration.mp3");
    expect(names).toContain("assets/draft.mp4");
    expect(names.every((name) => !path.isAbsolute(name) && !name.includes(".."))).toBe(true);
  });

  it("keeps older projects valid when cut metadata is absent", () => {
    const legacy = makeProject() as Record<string, unknown>;
    delete legacy.cutStatus;
    const parsed = videoProjectSchema.parse(legacy);
    expect(parsed.cutStatus).toBe("none");
    expect(parsed.opencutPackage).toBeUndefined();
    expect(parsed.finalCut).toBeUndefined();
  });
});
