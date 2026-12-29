import { describe, expect, it, vi } from "vitest";
import type { VideoProject } from "@/lib/schemas";
import {
  createDraftRevisionTracker,
  createVideoProjectLauncher,
  persistThenRenderVideoProject,
  persistThenUploadVideoAsset,
  requestStoryboardRegeneration,
  type VideoProjectRequest,
} from "@/components/admin/workspaces/production/video-operations";

const now = "2026-07-30T08:00:00.000Z";

function makeProject(): VideoProject {
  return {
    id: "article-video",
    articleSlug: "source-article",
    articleTitle: "源文章标题",
    title: "尚未保存的标题",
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

describe("video project destructive-operation ordering", () => {
  it("persists the current draft before uploading an asset", async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const project = makeProject();
    const request: VideoProjectRequest = async (url, options) => {
      calls.push({ url, body: options?.body });
      if (url.endsWith("/assets")) {
        return { item: { ...project, narrationFile: "narration.mp3" } };
      }
      return { item: { ...project, updatedAt: "2026-07-30T09:00:00.000Z" } };
    };

    const result = await persistThenUploadVideoAsset({
      project,
      kind: "narration",
      file: new File(["voice"], "voice.mp3", { type: "audio/mpeg" }),
      request,
    });

    expect(calls.map((call) => call.url)).toEqual([
      "/api/admin/video-projects/article-video",
      "/api/admin/video-projects/article-video/assets",
    ]);
    expect(JSON.parse(String(calls[0].body))).toEqual({ project });
    expect(calls[1].body).toBeInstanceOf(FormData);
    expect(result.item.narrationFile).toBe("narration.mp3");
  });

  it("does not upload when saving the current draft fails", async () => {
    const request = vi.fn<VideoProjectRequest>().mockRejectedValueOnce(new Error("保存失败"));

    await expect(persistThenUploadVideoAsset({
      project: makeProject(),
      kind: "image",
      sceneId: "scene-1",
      file: new File(["image"], "scene.jpg", { type: "image/jpeg" }),
      request,
    })).rejects.toThrow("保存失败");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("persists the current draft before starting a render", async () => {
    const calls: string[] = [];
    const request: VideoProjectRequest = async (url) => {
      calls.push(url);
      return { item: makeProject() };
    };

    await persistThenRenderVideoProject(makeProject(), request);

    expect(calls).toEqual([
      "/api/admin/video-projects/article-video",
      "/api/admin/video-projects/article-video/render",
    ]);
  });
});

describe("video project draft protection", () => {
  it("cancels storyboard regeneration without a request when a dirty draft is not discarded", async () => {
    const request = vi.fn<VideoProjectRequest>();
    const confirmDiscard = vi.fn(() => false);

    const result = await requestStoryboardRegeneration({
      projectId: "article-video",
      dirty: true,
      hasDestructiveAssets: false,
      confirmDiscard,
      request,
    });

    expect(result).toEqual({ cancelled: true });
    expect(confirmDiscard).toHaveBeenCalledOnce();
    expect(request).not.toHaveBeenCalled();
  });

  it("requires confirmation for a clean project when regeneration would discard images or output", async () => {
    const request = vi.fn<VideoProjectRequest>();
    const confirmDiscard = vi.fn(() => false);

    const result = await requestStoryboardRegeneration({
      projectId: "article-video",
      dirty: false,
      hasDestructiveAssets: true,
      confirmDiscard,
      request,
    });

    expect(result).toEqual({ cancelled: true });
    expect(confirmDiscard).toHaveBeenCalledWith(
      "重新生成分镜会丢弃未保存修改，并删除已上传的分镜图片或现有视频。确定继续吗？",
    );
    expect(request).not.toHaveBeenCalled();
  });

  it("regenerates without confirmation when the clean project has no destructive assets", async () => {
    const request = vi.fn<VideoProjectRequest>().mockResolvedValue({ item: makeProject() });
    const confirmDiscard = vi.fn(() => false);

    const result = await requestStoryboardRegeneration({
      projectId: "article-video",
      dirty: false,
      hasDestructiveAssets: false,
      confirmDiscard,
      request,
    });

    expect(result.cancelled).toBe(false);
    expect(confirmDiscard).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledOnce();
  });

  it("does not apply an operation response after a newer local edit", () => {
    const tracker = createDraftRevisionTracker();
    const operationRevision = tracker.capture();
    tracker.markEdited();
    let applied = false;

    expect(tracker.applyIfCurrent(operationRevision, () => { applied = true; })).toBe(false);
    expect(applied).toBe(false);
    expect(tracker.isDirty()).toBe(true);
  });
});

describe("article-to-video creation guard", () => {
  it("allows only one POST while creation is in flight", async () => {
    let release: ((value: { item: VideoProject }) => void) | undefined;
    const request = vi.fn<VideoProjectRequest>().mockImplementation(() => new Promise((resolve) => {
      release = resolve;
    }));
    const launch = createVideoProjectLauncher(request);

    const first = launch("source-article");
    const second = await launch("source-article");
    expect(second).toEqual({ status: "busy" });
    expect(request).toHaveBeenCalledTimes(1);

    release?.({ item: makeProject() });
    await expect(first).resolves.toEqual({
      status: "created",
      href: "/admin/production/video/article-video",
    });
  });

  it("releases the guard after an error so the user can retry", async () => {
    const request = vi.fn<VideoProjectRequest>()
      .mockRejectedValueOnce(new Error("网络失败"))
      .mockResolvedValueOnce({ item: makeProject() });
    const launch = createVideoProjectLauncher(request);

    await expect(launch("source-article")).rejects.toThrow("网络失败");
    await expect(launch("source-article")).resolves.toEqual({
      status: "created",
      href: "/admin/production/video/article-video",
    });
    expect(request).toHaveBeenCalledTimes(2);
  });
});
