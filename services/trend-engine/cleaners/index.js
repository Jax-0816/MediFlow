import { scoreCandidate } from "../scoring/index.js";

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

function keywordList(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean).slice(0, 8);
  return String(value || "").split(/[,，/、\s]+/).map((item) => item.trim()).filter(Boolean).slice(0, 8);
}

export function cleanCandidates(candidates, existing = []) {
  const seen = new Set(existing.map((item) => slugify(item.title)));
  const now = new Date().toISOString();
  return candidates
    .map((candidate) => ({
      title: String(candidate.title || "").trim(),
      source: candidate.source || "未知来源",
      keywords: keywordList(candidate.keywords),
      rawContent: String(candidate.rawContent || "").trim(),
      trendDirection: candidate.trendDirection || "上涨",
      sourceUrl: candidate.sourceUrl || "",
    }))
    .filter((candidate) => candidate.title.length >= 3)
    .filter((candidate) => {
      const key = slugify(candidate.title);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((candidate) => ({
      id: `trend-${slugify(candidate.title) || crypto.randomUUID()}`,
      title: candidate.title,
      source: candidate.source,
      keywords: candidate.keywords,
      rawContent: candidate.sourceUrl ? `${candidate.rawContent}\n\n来源链接：${candidate.sourceUrl}`.trim() : candidate.rawContent,
      heatScore: scoreCandidate(candidate),
      trendDirection: candidate.trendDirection,
      analysisResult: null,
      status: "待分析",
      createdAt: now,
      updatedAt: now,
    }));
}
