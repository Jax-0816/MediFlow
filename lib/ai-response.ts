import { aiResultSchema, videoSceneSchema } from "@/lib/schemas";
import { selectShotRecipe } from "@/lib/video/shotcraft";

function removeCodeFence(value: string) {
  return value
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(asText).filter(Boolean).join("\n");
  if (value && typeof value === "object") return JSON.stringify(value, null, 2);
  return "";
}

function unwrap(value: unknown): unknown {
  let current = value;
  for (let depth = 0; depth < 3; depth += 1) {
    if (typeof current === "string") {
      current = JSON.parse(removeCodeFence(current));
      continue;
    }
    if (Array.isArray(current) && current.length === 1) {
      current = current[0];
      continue;
    }
    if (current && typeof current === "object" && "result" in current) {
      current = (current as { result: unknown }).result;
      continue;
    }
    break;
  }
  return current;
}

export function parseAiResponse(raw: string) {
  if (!raw.trim()) throw new Error("AI 返回了空内容，请重试");

  let value: unknown;
  try {
    value = unwrap(JSON.parse(removeCodeFence(raw)));
  } catch {
    throw new Error("AI 没有返回有效 JSON，请重试");
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("AI 返回内容结构不完整，请重试");
  }

  const record = value as Record<string, unknown>;
  const rawTags = record.tags;
  const tags = Array.isArray(rawTags)
    ? rawTags.map(asText).filter(Boolean)
    : typeof rawTags === "string"
      ? rawTags.split(/[,，、\n]/).map((tag) => tag.trim()).filter(Boolean)
      : [];

  return aiResultSchema.parse({
    title: asText(record.title),
    body: asText(record.body ?? record.content ?? record.angles ?? record.ideas ?? record.outline ?? record.article),
    summary: asText(record.summary ?? record.description),
    tags,
    seoTitle: asText(record.seoTitle ?? record.seo_title),
    seoDescription: asText(record.seoDescription ?? record.seo_description),
  });
}

type StoryboardSceneInput = {
  caption?: unknown;
  narration?: unknown;
  imagePrompt?: unknown;
  image_prompt?: unknown;
  durationSeconds?: unknown;
  duration_seconds?: unknown;
};

export function parseVideoStoryboardResponse(raw: string) {
  if (!raw.trim()) throw new Error("AI 返回了空分镜，请重试");

  let value: unknown;
  try {
    value = unwrap(JSON.parse(removeCodeFence(raw)));
  } catch {
    throw new Error("AI 没有返回有效的分镜 JSON，请重试");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("AI 返回的分镜结构不完整，请重试");
  }

  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.scenes) || record.scenes.length < 6 || record.scenes.length > 10) {
    throw new Error("AI 分镜必须包含 6 到 10 幕，请重试或手动编辑");
  }

  const sourceScenes = record.scenes as StoryboardSceneInput[];
  const rawFrames = sourceScenes.map((scene) => {
    const seconds = Number(scene.durationSeconds ?? scene.duration_seconds ?? 5);
    return Math.round((Number.isFinite(seconds) ? Math.min(12, Math.max(3, seconds)) : 5) * 30);
  });
  const rawTotal = rawFrames.reduce((sum, frames) => sum + frames, 0);
  const targetTotal = Math.min(1800, Math.max(900, rawTotal));
  let allocated = 0;

  const scenes = sourceScenes.map((source, index) => {
    const caption = asText(source.caption).trim();
    const narration = asText(source.narration).trim();
    const imagePrompt = asText(source.imagePrompt ?? source.image_prompt).trim();
    const remaining = targetTotal - allocated;
    const durationFrames = index === sourceScenes.length - 1
      ? remaining
      : Math.max(1, Math.round(rawFrames[index] / rawTotal * targetTotal));
    allocated += durationFrames;
    const shot = selectShotRecipe({ caption, narration }, index);
    return videoSceneSchema.parse({
      id: `scene-${index + 1}`,
      order: index + 1,
      caption,
      narration,
      imagePrompt,
      imageFile: "",
      durationFrames,
      shotRecipe: shot.recipe,
      motion: shot.motion,
    });
  });

  return {
    title: asText(record.title).trim(),
    styleDirection: asText(record.styleDirection ?? record.style_direction).trim(),
    scenes,
  };
}
