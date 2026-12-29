import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Article, VideoProject } from "@/lib/schemas";

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  listArticles: vi.fn(),
  store: {
    get: vi.fn(),
    list: vi.fn(),
    save: vi.fn(),
    privatePath: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({ requireAuth: mocks.requireAuth }));
vi.mock("@/lib/content", () => ({ listArticles: mocks.listArticles }));
vi.mock("@/lib/video/project-store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/video/project-store")>();
  return { ...original, videoProjectStore: mocks.store };
});

import { parseVideoStoryboardResponse } from "@/lib/ai-response";
import { GET as listProjects, POST as createProject } from "@/app/api/admin/video-projects/route";
import { GET as getProject, PUT as updateProject } from "@/app/api/admin/video-projects/[id]/route";
import { POST as uploadAsset } from "@/app/api/admin/video-projects/[id]/assets/route";
import { GET as streamAsset } from "@/app/api/admin/video-projects/[id]/assets/[name]/route";
import { POST as generateStoryboard } from "@/app/api/admin/video-projects/[id]/storyboard/route";
import { PUT as updateCutStatus } from "@/app/api/admin/video-projects/[id]/cut-status/route";
import { POST as uploadFinalCut } from "@/app/api/admin/video-projects/[id]/final-cut/route";

const temporaryRoots: string[] = [];
const now = "2026-07-30T08:00:00.000Z";
const article: Article = {
  title: "AI 内容工作流",
  slug: "ai-content-workflow",
  summary: "一篇用于生成视频项目的完整测试文章摘要。",
  cover: "",
  category: "AI 电商",
  tags: ["AI"],
  status: "draft",
  createdAt: now,
  updatedAt: now,
  publishedAt: "",
  seoTitle: "",
  seoDescription: "",
  body: "这是文章正文，包含适合拆分为六幕竖屏视频的完整内容。",
};

function makeProject(): VideoProject {
  return {
    id: "ai-content-workflow-video-a1b2c3d4",
    articleSlug: article.slug,
    articleTitle: article.title,
    title: `${article.title} · 竖屏视频`,
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    fps: 30,
    status: "awaiting-assets",
    styleDirection: "克制、清晰的纪实电影感",
    scenes: Array.from({ length: 6 }, (_, index) => ({
      id: `scene-${index + 1}`,
      order: index + 1,
      caption: `第 ${index + 1} 幕`,
      narration: `第 ${index + 1} 幕旁白`,
      imagePrompt: `竖屏电影画面 ${index + 1}`,
      imageFile: "",
      durationFrames: 150,
      shotRecipe: "hero-push-in",
      motion: "push-in",
    })),
    narrationFile: "",
    bgmFile: "",
    outputFile: "",
    error: "",
    createdAt: now,
    updatedAt: now,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAuth.mockResolvedValue(undefined);
  mocks.listArticles.mockResolvedValue([article]);
  mocks.store.get.mockResolvedValue(makeProject());
  mocks.store.list.mockResolvedValue([makeProject()]);
  mocks.store.save.mockImplementation(async (value) => value);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await Promise.all(temporaryRoots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

describe("video project route authentication", () => {
  it("returns 401 before reading projects when the session is missing", async () => {
    mocks.requireAuth.mockRejectedValueOnce(new Error("UNAUTHORIZED"));
    const response = await listProjects();
    expect(response.status).toBe(401);
    expect(mocks.store.list).not.toHaveBeenCalled();
  });

  it("protects item reads and writes with the same authentication gate", async () => {
    mocks.requireAuth.mockRejectedValue(new Error("UNAUTHORIZED"));
    const context = { params: Promise.resolve({ id: "ai-content-workflow-video-a1b2c3d4" }) };
    await expect(getProject(new Request("http://localhost"), context).then((response) => response.status)).resolves.toBe(401);
    await expect(updateProject(new Request("http://localhost", {
      method: "PUT",
      body: JSON.stringify({ project: makeProject() }),
    }), context).then((response) => response.status)).resolves.toBe(401);
    expect(mocks.store.get).not.toHaveBeenCalled();
    expect(mocks.store.save).not.toHaveBeenCalled();
  });

  it("protects storyboard generation before calling the configured model", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    mocks.requireAuth.mockRejectedValueOnce(new Error("UNAUTHORIZED"));
    const response = await generateStoryboard(new Request("http://localhost", { method: "POST" }), {
      params: Promise.resolve({ id: makeProject().id }),
    });
    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("protects upload and streaming before parsing forms or resolving files", async () => {
    mocks.requireAuth.mockRejectedValue(new Error("UNAUTHORIZED"));
    const request = new Request("http://localhost", { method: "POST", body: new FormData() });
    const formData = vi.spyOn(request, "formData");
    const upload = await uploadAsset(request, {
      params: Promise.resolve({ id: makeProject().id }),
    });
    const stream = await streamAsset(new Request("http://localhost"), {
      params: Promise.resolve({ id: makeProject().id, name: "scene-1.jpg" }),
    });
    expect(upload.status).toBe(401);
    expect(stream.status).toBe(401);
    expect(formData).not.toHaveBeenCalled();
    expect(mocks.store.get).not.toHaveBeenCalled();
    expect(mocks.store.privatePath).not.toHaveBeenCalled();
  });
});

describe("video project CRUD", () => {
  it("creates a Git-trackable project from an existing article", async () => {
    const response = await createProject(new Request("http://localhost", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ articleSlug: article.slug }),
    }));
    const payload = await response.json();

    expect(response.status).toBe(201);
    expect(payload.item).toMatchObject({
      articleSlug: article.slug,
      articleTitle: article.title,
      aspectRatio: "9:16",
      width: 1080,
      height: 1920,
      fps: 30,
      status: "storyboard",
    });
    expect(payload.item.scenes).toHaveLength(6);
    expect(mocks.store.save).toHaveBeenCalledOnce();
  });

  it("rejects missing articles and invalid project ids", async () => {
    mocks.listArticles.mockResolvedValueOnce([]);
    const missing = await createProject(new Request("http://localhost", {
      method: "POST",
      body: JSON.stringify({ articleSlug: article.slug }),
    }));
    expect(missing.status).toBe(404);

    const invalid = await getProject(new Request("http://localhost"), {
      params: Promise.resolve({ id: "../secret" }),
    });
    expect(invalid.status).toBe(400);
    expect(mocks.store.get).not.toHaveBeenCalled();
  });

  it("allows updates only to title, style, and scenes while deriving status on the server", async () => {
    const existing = makeProject();
    mocks.store.get.mockResolvedValueOnce(existing);
    const clientProject = {
      ...existing,
      id: "client-replacement",
      articleSlug: "different-source",
      articleTitle: "被篡改的源文章",
      title: "允许修改的标题",
      styleDirection: "允许修改的视觉方向",
      status: "published",
      narrationFile: "client.mp3",
      bgmFile: "client.m4a",
      outputFile: "client.mp4",
      createdAt: "2025-01-01T00:00:00.000Z",
    };
    const response = await updateProject(new Request("http://localhost", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ project: clientProject }),
    }), { params: Promise.resolve({ id: existing.id }) });

    expect(response.status).toBe(200);
    expect(mocks.store.save).toHaveBeenCalledWith(expect.objectContaining({
      id: existing.id,
      articleSlug: existing.articleSlug,
      articleTitle: existing.articleTitle,
      title: "允许修改的标题",
      styleDirection: "允许修改的视觉方向",
      status: "awaiting-assets",
      narrationFile: existing.narrationFile,
      bgmFile: existing.bgmFile,
      outputFile: existing.outputFile,
      createdAt: existing.createdAt,
    }));
  });
});

describe("storyboard parsing", () => {
  it("normalizes a fenced 6-scene response into a valid 30-second storyboard", () => {
    const raw = `\`\`\`json
      {"title":"六幕短片","styleDirection":"低饱和纪实电影感","scenes":[
        {"caption":"开场","narration":"开场旁白","imagePrompt":"开场竖屏画面","durationSeconds":5},
        {"caption":"问题","narration":"问题旁白","imagePrompt":"问题竖屏画面","durationSeconds":5},
        {"caption":"方法","narration":"方法旁白","imagePrompt":"方法竖屏画面","durationSeconds":5},
        {"caption":"步骤","narration":"步骤旁白","imagePrompt":"步骤竖屏画面","durationSeconds":5},
        {"caption":"结果","narration":"结果旁白","imagePrompt":"结果竖屏画面","durationSeconds":5},
        {"caption":"结尾","narration":"结尾旁白","imagePrompt":"结尾竖屏画面","durationSeconds":5}
      ]}
    \`\`\``;
    const result = parseVideoStoryboardResponse(raw);
    expect(result.title).toBe("六幕短片");
    expect(result.scenes).toHaveLength(6);
    expect(result.scenes.reduce((sum, scene) => sum + scene.durationFrames, 0)).toBe(900);
    expect(result.scenes.map((scene) => scene.order)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("rejects an incomplete storyboard instead of persisting partial AI output", () => {
    expect(() => parseVideoStoryboardResponse(JSON.stringify({
      title: "不完整",
      styleDirection: "纪实",
      scenes: [{ caption: "只有一幕", narration: "", imagePrompt: "画面", durationSeconds: 5 }],
    }))).toThrow("6 到 10");
  });
});

describe("private video asset API", () => {
  it("stores a validated scene image outside public and updates the project", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-video-api-"));
    temporaryRoots.push(root);
    mocks.store.privatePath.mockImplementation((id: string, ...segments: string[]) => path.join(root, id, ...segments));
    const form = new FormData();
    form.set("kind", "image");
    form.set("sceneId", "scene-1");
    form.set("file", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "unsafe name.JPG", { type: "image/jpeg" }));

    const response = await uploadAsset(new Request("http://localhost", { method: "POST", body: form }), {
      params: Promise.resolve({ id: makeProject().id }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.asset.name).toMatch(/^scene-1-[a-f0-9]{8}\.jpg$/);
    await expect(fs.readFile(path.join(root, makeProject().id, "images", payload.asset.name)))
      .resolves.toEqual(Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
    expect(mocks.store.save).toHaveBeenCalledWith(expect.objectContaining({
      scenes: expect.arrayContaining([expect.objectContaining({ id: "scene-1", imageFile: payload.asset.name })]),
    }));
  });

  it("rejects unsupported MIME types and files over the per-kind limit", async () => {
    const unsupported = new FormData();
    unsupported.set("kind", "image");
    unsupported.set("sceneId", "scene-1");
    unsupported.set("file", new File(["plain"], "scene.txt", { type: "text/plain" }));
    const unsupportedResponse = await uploadAsset(new Request("http://localhost", { method: "POST", body: unsupported }), {
      params: Promise.resolve({ id: makeProject().id }),
    });
    expect(unsupportedResponse.status).toBe(415);

    const tooLarge = new FormData();
    tooLarge.set("kind", "image");
    tooLarge.set("sceneId", "scene-1");
    tooLarge.set("file", new File([new Uint8Array(12 * 1024 * 1024 + 1)], "scene.jpg", { type: "image/jpeg" }));
    const tooLargeResponse = await uploadAsset(new Request("http://localhost", { method: "POST", body: tooLarge }), {
      params: Promise.resolve({ id: makeProject().id }),
    });
    expect(tooLargeResponse.status).toBe(413);
    expect(mocks.store.save).not.toHaveBeenCalled();
  });

  it.each([
    ["image", "scene.jpg", "image/jpeg", [0xff, 0xd8, 0xff, 0xe0]],
    ["image", "scene.png", "image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
    ["image", "scene.webp", "image/webp", [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]],
    ["narration", "voice.mp3", "audio/mpeg", [0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]],
    ["narration", "voice.wav", "audio/wav", [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]],
    ["narration", "voice.m4a", "audio/mp4", [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]],
  ])("accepts a real %s signature for %s", async (kind, filename, mime, bytes) => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-video-signature-"));
    temporaryRoots.push(root);
    mocks.store.privatePath.mockImplementation((id: string, ...segments: string[]) => path.join(root, id, ...segments));
    const form = new FormData();
    form.set("kind", kind);
    if (kind === "image") form.set("sceneId", "scene-1");
    form.set("file", new File([new Uint8Array(bytes)], filename, { type: mime }));
    const response = await uploadAsset(new Request("http://localhost", { method: "POST", body: form }), {
      params: Promise.resolve({ id: makeProject().id }),
    });
    expect(response.status).toBe(200);
  });

  it("rejects empty files and MIME-spoofed content", async () => {
    const empty = new FormData();
    empty.set("kind", "image");
    empty.set("sceneId", "scene-1");
    empty.set("file", new File([], "empty.jpg", { type: "image/jpeg" }));
    const emptyResponse = await uploadAsset(new Request("http://localhost", { method: "POST", body: empty }), {
      params: Promise.resolve({ id: makeProject().id }),
    });
    expect(emptyResponse.status).toBe(400);

    const spoofed = new FormData();
    spoofed.set("kind", "image");
    spoofed.set("sceneId", "scene-1");
    spoofed.set("file", new File(["this is not a jpeg"], "spoofed.jpg", { type: "image/jpeg" }));
    const spoofedResponse = await uploadAsset(new Request("http://localhost", { method: "POST", body: spoofed }), {
      params: Promise.resolve({ id: makeProject().id }),
    });
    expect(spoofedResponse.status).toBe(415);
    expect(mocks.store.save).not.toHaveBeenCalled();
  });

  it("rejects an oversized request from content-length before parsing multipart data", async () => {
    const request = new Request("http://localhost", {
      method: "POST",
      headers: { "content-length": String(30 * 1024 * 1024 + 1) },
      body: new FormData(),
    });
    const formData = vi.spyOn(request, "formData");
    const response = await uploadAsset(request, {
      params: Promise.resolve({ id: makeProject().id }),
    });
    expect(response.status).toBe(413);
    expect(formData).not.toHaveBeenCalled();
    expect(mocks.store.get).not.toHaveBeenCalled();
  });

  it("deletes the replaced image only after metadata save succeeds", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-video-replace-"));
    temporaryRoots.push(root);
    const project = makeProject();
    project.scenes[0].imageFile = "old-scene.jpg";
    mocks.store.get.mockResolvedValueOnce(project);
    mocks.store.privatePath.mockImplementation((id: string, ...segments: string[]) => path.join(root, id, ...segments));
    const oldFile = path.join(root, project.id, "images", "old-scene.jpg");
    await fs.mkdir(path.dirname(oldFile), { recursive: true });
    await fs.writeFile(oldFile, new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
    const form = new FormData();
    form.set("kind", "image");
    form.set("sceneId", "scene-1");
    form.set("file", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "new.png", { type: "image/png" }));
    const response = await uploadAsset(new Request("http://localhost", { method: "POST", body: form }), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(response.status).toBe(200);
    await expect(fs.stat(oldFile)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("keeps the old image and removes the new file when metadata save fails", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-video-rollback-"));
    temporaryRoots.push(root);
    const project = makeProject();
    project.scenes[0].imageFile = "old-scene.jpg";
    mocks.store.get.mockResolvedValueOnce(project);
    mocks.store.save.mockRejectedValueOnce(new Error("save failed"));
    mocks.store.privatePath.mockImplementation((id: string, ...segments: string[]) => path.join(root, id, ...segments));
    const imageDirectory = path.join(root, project.id, "images");
    const oldFile = path.join(imageDirectory, "old-scene.jpg");
    await fs.mkdir(imageDirectory, { recursive: true });
    await fs.writeFile(oldFile, new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
    const form = new FormData();
    form.set("kind", "image");
    form.set("sceneId", "scene-1");
    form.set("file", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "new.jpg", { type: "image/jpeg" }));
    const response = await uploadAsset(new Request("http://localhost", { method: "POST", body: form }), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(response.status).toBe(400);
    await expect(fs.readFile(oldFile)).resolves.toBeInstanceOf(Buffer);
    expect(await fs.readdir(imageDirectory)).toEqual(["old-scene.jpg"]);
  });

  it("rejects path traversal before attempting to stream an asset", async () => {
    const response = await streamAsset(new Request("http://localhost"), {
      params: Promise.resolve({ id: makeProject().id, name: "../secret.jpg" }),
    });
    expect(response.status).toBe(400);
    expect(mocks.store.privatePath).not.toHaveBeenCalled();
  });

  it("streams only the currently referenced asset with private no-store headers", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-video-stream-"));
    temporaryRoots.push(root);
    const project = makeProject();
    project.scenes[0].imageFile = "current.jpg";
    mocks.store.get.mockResolvedValue(project);
    mocks.store.privatePath.mockImplementation((id: string, ...segments: string[]) => path.join(root, id, ...segments));
    const imageDirectory = path.join(root, project.id, "images");
    await fs.mkdir(imageDirectory, { recursive: true });
    await fs.writeFile(path.join(imageDirectory, "current.jpg"), new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
    await fs.writeFile(path.join(imageDirectory, "stale.jpg"), new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));

    const current = await streamAsset(new Request("http://localhost"), {
      params: Promise.resolve({ id: project.id, name: "current.jpg" }),
    });
    expect(current.status).toBe(200);
    expect(current.headers.get("cache-control")).toContain("no-store");
    expect(current.headers.get("content-type")).toBe("image/jpeg");
    expect(current.headers.get("content-disposition")).toBe('inline; filename="current.jpg"');
    expect(current.headers.get("x-content-type-options")).toBe("nosniff");

    const stale = await streamAsset(new Request("http://localhost"), {
      params: Promise.resolve({ id: project.id, name: "stale.jpg" }),
    });
    expect(stale.status).toBe(404);
  });
});

describe("OpenCut handoff API", () => {
  it("moves an exported project into editing only after a package exists", async () => {
    const exported = {
      ...makeProject(),
      cutStatus: "exported" as const,
      opencutPackage: {
        fileName: `${makeProject().id}-opencut.zip`,
        manifestPath: "manifest.json" as const,
        createdAt: now,
      },
    };
    mocks.store.get.mockResolvedValueOnce(exported);
    const response = await updateCutStatus(new Request("http://localhost", {
      method: "PUT",
      body: JSON.stringify({ status: "editing" }),
    }), { params: Promise.resolve({ id: exported.id }) });

    expect(response.status).toBe(200);
    expect(mocks.store.save).toHaveBeenCalledWith(expect.objectContaining({ cutStatus: "editing" }));
  });

  it("stores a signature-checked MP4 in the private final-output directory", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-final-cut-"));
    temporaryRoots.push(root);
    const project = makeProject();
    mocks.store.get.mockResolvedValueOnce(project);
    mocks.store.privatePath.mockImplementation((id: string, ...segments: string[]) => path.join(root, id, ...segments));
    const bytes = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
    const form = new FormData();
    form.set("file", new File([bytes], "final.mp4", { type: "video/mp4" }));

    const response = await uploadFinalCut(new Request("http://localhost", { method: "POST", body: form }), {
      params: Promise.resolve({ id: project.id }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.item.cutStatus).toBe("finalized");
    expect(payload.item.finalCut).toMatchObject({ contentType: "video/mp4", size: bytes.length });
    await expect(fs.readFile(path.join(root, project.id, "final-output", payload.item.finalCut.fileName)))
      .resolves.toEqual(Buffer.from(bytes));
  });

  it("rejects a MIME-spoofed final cut before saving project metadata", async () => {
    const form = new FormData();
    form.set("file", new File(["not an mp4"], "final.mp4", { type: "video/mp4" }));
    const response = await uploadFinalCut(new Request("http://localhost", { method: "POST", body: form }), {
      params: Promise.resolve({ id: makeProject().id }),
    });

    expect(response.status).toBe(415);
    expect(mocks.store.save).not.toHaveBeenCalled();
  });
});

describe("storyboard asset cleanup", () => {
  it("removes superseded images and output only after the new storyboard is saved", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-storyboard-cleanup-"));
    temporaryRoots.push(root);
    const project = makeProject();
    project.scenes = project.scenes.map((scene) => ({ ...scene, imageFile: `${scene.id}.jpg` }));
    project.outputFile = "final.mp4";
    project.status = "rendered";
    mocks.store.get.mockResolvedValueOnce(project);
    mocks.store.privatePath.mockImplementation((id: string, ...segments: string[]) => path.join(root, id, ...segments));
    for (const scene of project.scenes) {
      const file = path.join(root, project.id, "images", scene.imageFile);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
    }
    const output = path.join(root, project.id, "output", project.outputFile);
    await fs.mkdir(path.dirname(output), { recursive: true });
    await fs.writeFile(output, "video");
    vi.stubEnv("AI_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({
        title: "新分镜",
        styleDirection: "新视觉",
        scenes: Array.from({ length: 6 }, (_, index) => ({
          caption: `新场景 ${index + 1}`,
          narration: `新旁白 ${index + 1}`,
          imagePrompt: `新提示词 ${index + 1}`,
          durationSeconds: 5,
        })),
      }) } }],
    }), { status: 200 })));

    const response = await generateStoryboard(new Request("http://localhost", { method: "POST" }), {
      params: Promise.resolve({ id: project.id }),
    });
    expect(response.status).toBe(200);
    for (const scene of project.scenes) {
      await expect(fs.stat(path.join(root, project.id, "images", scene.imageFile))).rejects.toMatchObject({ code: "ENOENT" });
    }
    await expect(fs.stat(output)).rejects.toMatchObject({ code: "ENOENT" });
  });
});
