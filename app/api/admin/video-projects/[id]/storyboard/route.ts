import fs from "node:fs/promises";
import { requireAuth } from "@/lib/auth";
import { listArticles } from "@/lib/content";
import { parseVideoStoryboardResponse } from "@/lib/ai-response";
import { videoProjectIdSchema } from "@/lib/schemas";
import { VideoApiError, videoApiFailure } from "@/lib/video/api";
import { videoProjectStore } from "@/lib/video/project-store";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    await requireAuth();
    const id = videoProjectIdSchema.parse((await context.params).id);
    const project = await videoProjectStore.get(id);
    if (!project) throw new VideoApiError("视频项目不存在", 404);
    const article = (await listArticles(true)).find((item) => item.slug === project.articleSlug);
    if (!article) throw new VideoApiError("源文章不存在或已删除", 404);
    const key = process.env.AI_API_KEY;
    if (!key) throw new VideoApiError("尚未配置 AI_API_KEY，请先在 .env.local 中设置");
    const base = (process.env.AI_API_BASE_URL || "https://api.openai.com/v1").replace(/\/$/u, "");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "gpt-4.1-mini",
        temperature: 0.5,
        max_tokens: 6000,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: [
              "你是竖屏知识短视频分镜导演。",
              "把文章改写为 6 到 10 幕、总时长 30 到 60 秒的 9:16 静态图片电影化视频。",
              "每幕必须提供 caption、narration、imagePrompt、durationSeconds。",
              "imagePrompt 要能直接复制到 GPT 生图，明确主体、环境、构图、光线、色彩、镜头和 9:16，禁止在画面中生成文字。",
              "旁白不得虚构原文没有的数字、案例或效果。",
              '只返回 JSON：{"title":"短片标题","styleDirection":"统一视觉方向","scenes":[{"caption":"短字幕","narration":"旁白","imagePrompt":"生图提示词","durationSeconds":5}]}。',
            ].join(""),
          },
          {
            role: "user",
            content: `文章标题：${article.title}\n文章摘要：${article.summary}\n\n文章正文：\n${article.body.slice(0, 30_000)}`,
          },
        ],
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    if (!response.ok) {
      const detail = await response.text();
      throw new VideoApiError(`AI 服务返回 ${response.status}：${detail.slice(0, 160)}`);
    }
    const data = await response.json() as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (typeof raw !== "string") throw new VideoApiError("AI 返回格式不完整，请重试");
    const storyboard = parseVideoStoryboardResponse(raw);
    const oldImageFiles = [...new Set(project.scenes.map((scene) => scene.imageFile).filter(Boolean))];
    const oldOutputFile = project.outputFile;
    const item = await videoProjectStore.save({
      ...project,
      title: storyboard.title || project.title,
      styleDirection: storyboard.styleDirection || project.styleDirection,
      scenes: storyboard.scenes,
      status: "awaiting-assets",
      outputFile: "",
      error: "",
      updatedAt: new Date().toISOString(),
    });
    await Promise.all([
      ...oldImageFiles.map((name) => (
        fs.rm(videoProjectStore.privatePath(id, "images", name), { force: true })
          .catch(() => undefined)
      )),
      oldOutputFile
        ? fs.rm(videoProjectStore.privatePath(id, "output", oldOutputFile), { force: true })
          .catch(() => undefined)
        : Promise.resolve(),
    ]);
    return Response.json({ item });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return videoApiFailure(new VideoApiError("AI 请求超时，原项目已保留"));
    }
    return videoApiFailure(error, "分镜生成失败");
  }
}
