import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { VideoProject } from "@/lib/schemas";
import {
  compileImagePrompts,
  createVideoProjectNavigation,
  moveVideoScene,
  summarizeVideoReadiness,
} from "@/components/admin/workspaces/production/video-model";
import {
  VideoProjectEditorView,
  VideoProjectListView,
} from "@/components/admin/workspaces/production/VideoProduction";

const now = "2026-07-30T08:00:00.000Z";

function makeProject(withImages = false): VideoProject {
  return {
    id: "article-video",
    articleSlug: "source-article",
    articleTitle: "源文章标题",
    title: "文章视频",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    fps: 30,
    status: withImages ? "ready" : "awaiting-assets",
    styleDirection: "克制、清晰的纪实电影感",
    scenes: Array.from({ length: 6 }, (_, index) => ({
      id: `scene-${index + 1}`,
      order: index + 1,
      caption: `第 ${index + 1} 幕`,
      narration: `第 ${index + 1} 幕旁白`,
      imagePrompt: `竖屏电影画面 ${index + 1}`,
      imageFile: withImages ? `scene-${index + 1}.jpg` : "",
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

describe("video production UI model", () => {
  it("moves a scene while preserving continuous one-based ordering", () => {
    const scenes = makeProject().scenes;
    const moved = moveVideoScene(scenes, "scene-3", "up");

    expect(moved.map((scene) => `${scene.id}:${scene.order}`)).toEqual([
      "scene-1:1",
      "scene-3:2",
      "scene-2:3",
      "scene-4:4",
      "scene-5:5",
      "scene-6:6",
    ]);
    expect(moveVideoScene(scenes, "scene-1", "up")).toEqual(scenes);
  });

  it("keeps rendering gated until every scene has an image", () => {
    expect(summarizeVideoReadiness(makeProject())).toEqual({
      ready: false,
      missingCount: 6,
      totalSeconds: 30,
      message: "还需上传 6 张分镜图片",
    });
    expect(summarizeVideoReadiness(makeProject(true))).toEqual({
      ready: true,
      missingCount: 0,
      totalSeconds: 30,
      message: "素材齐全，可以开始渲染",
    });
  });

  it("compiles numbered prompts that preserve each scene caption", () => {
    expect(compileImagePrompts(makeProject())).toBe([
      "《文章视频》统一视觉：克制、清晰的纪实电影感",
      "",
      "[01｜第 1 幕]",
      "竖屏电影画面 1",
      "",
      "[02｜第 2 幕]",
      "竖屏电影画面 2",
      "",
      "[03｜第 3 幕]",
      "竖屏电影画面 3",
      "",
      "[04｜第 4 幕]",
      "竖屏电影画面 4",
      "",
      "[05｜第 5 幕]",
      "竖屏电影画面 5",
      "",
      "[06｜第 6 幕]",
      "竖屏电影画面 6",
    ].join("\n"));
  });

  it("creates a project from the selected article and returns its editor route", async () => {
    const href = await createVideoProjectNavigation("source-article", async (url, options) => {
      expect(url).toBe("/api/admin/video-projects");
      expect(options).toEqual({
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ articleSlug: "source-article" }),
      });
      return { item: makeProject() };
    });

    expect(href).toBe("/admin/production/video/article-video");
  });
});

describe("video production views", () => {
  it("renders a useful empty state and direct return to article production", () => {
    const markup = renderToStaticMarkup(React.createElement(VideoProjectListView, {
      projects: [],
    }));

    expect(markup).toContain("还没有视频项目");
    expect(markup).toContain("先从内容生产列表选择一篇文章");
    expect(markup).toContain('href="/admin/production"');
  });

  it("renders editable scenes, upload controls, prompt copy, and a disabled render action when images are missing", () => {
    const markup = renderToStaticMarkup(React.createElement(VideoProjectEditorView, {
      project: makeProject(),
      busy: "",
      error: "",
      notice: "",
      onProjectChange: () => undefined,
      onSave: () => undefined,
      onGenerateStoryboard: () => undefined,
      onCopyPrompts: () => undefined,
      onUpload: () => undefined,
      onMoveScene: () => undefined,
      onRender: () => undefined,
    }));

    expect(markup.match(/aria-label="第 [1-6] 幕分镜图片"/g)).toHaveLength(6);
    expect(markup).toContain("复制全部生图提示词");
    expect(markup).toContain("上传旁白音频");
    expect(markup).toContain("仅支持 MP3、WAV 或 M4A");
    expect(markup).toContain("还需上传 6 张分镜图片");
    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*>[^<]*开始渲染/);
  });

  it("enables rendering and exposes the private output after a project is ready or rendered", () => {
    const readyMarkup = renderToStaticMarkup(React.createElement(VideoProjectEditorView, {
      project: makeProject(true),
      busy: "",
      error: "",
      notice: "",
      onProjectChange: () => undefined,
      onSave: () => undefined,
      onGenerateStoryboard: () => undefined,
      onCopyPrompts: () => undefined,
      onUpload: () => undefined,
      onMoveScene: () => undefined,
      onRender: () => undefined,
    }));
    expect(readyMarkup).toMatch(/<button[^>]*>[^<]*开始渲染/);
    expect(readyMarkup).not.toMatch(/<button[^>]*disabled=""[^>]*>[^<]*开始渲染/);

    const rendered = { ...makeProject(true), status: "rendered" as const, outputFile: "final.mp4" };
    const renderedMarkup = renderToStaticMarkup(React.createElement(VideoProjectEditorView, {
      project: rendered,
      busy: "",
      error: "",
      notice: "",
      onProjectChange: () => undefined,
      onSave: () => undefined,
      onGenerateStoryboard: () => undefined,
      onCopyPrompts: () => undefined,
      onUpload: () => undefined,
      onMoveScene: () => undefined,
      onRender: () => undefined,
    }));
    expect(renderedMarkup).toContain(`/api/admin/video-projects/${rendered.id}/output`);
    expect(renderedMarkup).toContain("下载 MP4");
  });
});
