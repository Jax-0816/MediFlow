import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import {
  videoProjectIdSchema,
  type Article,
  type VideoProject,
} from "@/lib/schemas";
import { selectShotRecipe } from "@/lib/video/shotcraft";

export class VideoApiError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export function videoApiFailure(error: unknown, fallback = "视频项目操作失败") {
  if (error instanceof Error && error.message === "UNAUTHORIZED") {
    return Response.json({ error: "登录已过期" }, {
      status: 401,
      headers: { "cache-control": "private, no-store" },
    });
  }
  if (error instanceof VideoApiError) {
    return Response.json({ error: error.message }, {
      status: error.status,
      headers: { "cache-control": "private, no-store" },
    });
  }
  if (error instanceof ZodError) {
    return Response.json({ error: error.issues[0]?.message ?? "视频项目格式不正确" }, {
      status: 400,
      headers: { "cache-control": "private, no-store" },
    });
  }
  return Response.json(
    { error: error instanceof Error ? error.message : fallback },
    { status: 400, headers: { "cache-control": "private, no-store" } },
  );
}

export function buildInitialVideoProject(article: Article, requestedTitle?: unknown): VideoProject {
  const timestamp = new Date().toISOString();
  const prefix = article.slug.slice(0, 58).replace(/-+$/u, "");
  const id = videoProjectIdSchema.parse(`${prefix}-video-${randomUUID().slice(0, 8)}`);
  const scenes = Array.from({ length: 6 }, (_, index) => {
    const caption = `待生成分镜 ${index + 1}`;
    const narration = "";
    const shot = selectShotRecipe({ caption, narration }, index);
    return {
      id: `scene-${index + 1}`,
      order: index + 1,
      caption,
      narration,
      imagePrompt: `请根据《${article.title}》生成第 ${index + 1} 幕 9:16 竖屏电影感画面`,
      imageFile: "",
      durationFrames: 150,
      shotRecipe: shot.recipe,
      motion: shot.motion,
    };
  });
  const customTitle = typeof requestedTitle === "string" ? requestedTitle.trim() : "";

  return {
    id,
    articleSlug: article.slug,
    articleTitle: article.title,
    title: customTitle || `${article.title} · 竖屏视频`,
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    fps: 30,
    status: "storyboard",
    styleDirection: "克制、清晰的纪实电影感",
    scenes,
    narrationFile: "",
    bgmFile: "",
    outputFile: "",
    error: "",
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}
