import { collectAiNewsRss } from "./ai-news-rss.js";
import { collectGitHubTrending } from "./github-trending.js";
import { collectProductHunt } from "./product-hunt.js";
import { collectTavilySearch } from "./tavily-search.js";

const collectors = [
  ["AI新闻RSS", collectAiNewsRss],
  ["GitHub Trending", collectGitHubTrending],
  ["Product Hunt", collectProductHunt],
  ["Tavily搜索", collectTavilySearch],
];

export const defaultTrendSources = ["AI新闻RSS", "GitHub Trending"];

function normalizeSources(sources) {
  const available = new Set(collectors.map(([name]) => name));
  const selected = Array.isArray(sources) ? sources : defaultTrendSources;
  const normalized = selected.map((name) => String(name).trim()).filter((name) => available.has(name));
  return normalized.length ? new Set(normalized) : new Set(defaultTrendSources);
}

export async function collectTrendCandidates(sources) {
  const selected = normalizeSources(sources);
  const settled = await Promise.allSettled(collectors.map(async ([name, collect]) => {
    if (!selected.has(name)) return { name, disabled: true, items: [] };
    const result = await collect();
    return Array.isArray(result) ? { name, items: result } : { name, ...result };
  }));
  const sourceStatuses = settled.map((result, index) => {
    const name = collectors[index][0];
    if (result.status === "rejected") return { name, status: "failed", count: 0, error: result.reason?.message || "采集失败" };
    if (result.value.disabled) return { name, status: "disabled", count: 0 };
    if (result.value.skipped) return { name, status: "skipped", count: 0, error: result.value.reason };
    return { name, status: "ok", count: result.value.items.length };
  });
  return {
    sources: sourceStatuses,
    candidates: settled.flatMap((result) => result.status === "fulfilled" && !result.value.disabled ? result.value.items : []),
  };
}
