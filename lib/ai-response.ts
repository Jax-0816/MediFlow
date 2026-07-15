import { aiResultSchema } from "@/lib/schemas";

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
