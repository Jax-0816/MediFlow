import { describe, expect, it, vi } from "vitest";
import { handleVideoRenderRequest } from "@/lib/video/render-response";
import { VideoRenderError } from "@/lib/video/render-project";

describe("video render response boundary", () => {
  it("returns a generic 500 and logs an unexpected server failure", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await handleVideoRenderRequest("article-video", {
      authenticate: async () => undefined,
      render: async () => {
        throw new Error("/Users/private/secret executable");
      },
    });
    const payload = await response.json();

    expect(response.status).toBe(500);
    expect(payload.error).toBe("视频渲染失败，请检查本地渲染环境后重试");
    expect(JSON.stringify(payload)).not.toContain("/Users/private");
    expect(log).toHaveBeenCalledOnce();
  });

  it("preserves an actionable VideoRenderError without exposing other errors", async () => {
    const response = await handleVideoRenderRequest("article-video", {
      authenticate: async () => undefined,
      render: async () => {
        throw new VideoRenderError("缺少分镜 scene-3 的图片", 400);
      },
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "缺少分镜 scene-3 的图片",
    });
  });

  it("authenticates before invoking the renderer", async () => {
    const render = vi.fn();
    const response = await handleVideoRenderRequest("article-video", {
      authenticate: async () => {
        throw new Error("UNAUTHORIZED");
      },
      render,
    });

    expect(response.status).toBe(401);
    expect(render).not.toHaveBeenCalled();
  });
});
