import { buildTrendAnalysisPrompt } from "./prompt.js";

function normalizeAnalysis(value) {
  const angles = Array.isArray(value?.contentAngles) ? value.contentAngles : [];
  const score = Number(value?.score);
  return {
    summary: String(value?.summary || ""),
    reason: String(value?.reason || ""),
    trend: String(value?.trend || ""),
    audience: String(value?.audience || ""),
    contentAngles: angles.map((item) => String(item).trim()).filter(Boolean).slice(0, 5),
    score: Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : 0,
  };
}

export async function analyzeTrend(trend) {
  const base = (process.env.AI_API_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const key = process.env.AI_API_KEY;
  if (!key) throw new Error("尚未配置 AI_API_KEY，请先在 .env.local 中设置");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.AI_MODEL || "gpt-4.1-mini",
      temperature: 0.5,
      max_tokens: 2048,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "你是严谨的 AI 行业趋势分析师。不要虚构具体数据、日期或未给出的事实。" },
        { role: "user", content: buildTrendAnalysisPrompt(trend) },
      ],
    }),
    signal: controller.signal,
  }).finally(() => clearTimeout(timer));
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`AI 服务返回 ${response.status}：${text.slice(0, 160)}`);
  }
  const data = await response.json();
  const raw = data.choices?.[0]?.message?.content;
  if (typeof raw !== "string") throw new Error("AI 返回格式不完整，请重试");
  return normalizeAnalysis(JSON.parse(raw));
}

export function buildTopicsFromAnalysis(trend, analysis) {
  const angles = analysis.contentAngles.length ? analysis.contentAngles : ["热点解读", "用户影响", "实操建议"];
  return angles.slice(0, 3).map((angle, index) => ({
    id: `${trend.id}-topic-${Date.now()}-${index}`,
    title: `${trend.title}：${angle}`,
    trendId: trend.id,
    contentAngle: angle,
    aiScore: analysis.score,
    status: "待审核",
    createdAt: new Date().toISOString(),
  }));
}
