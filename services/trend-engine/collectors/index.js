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

export async function collectTrendCandidates() {
  const settled = await Promise.allSettled(collectors.map(async ([name, collect]) => {
    const result = await collect();
    return Array.isArray(result) ? { name, items: result } : { name, ...result };
  }));
  const sources = settled.map((result, index) => {
    const name = collectors[index][0];
    if (result.status === "rejected") return { name, status: "failed", count: 0, error: result.reason?.message || "采集失败" };
    if (result.value.skipped) return { name, status: "skipped", count: 0, error: result.value.reason };
    return { name, status: "ok", count: result.value.items.length };
  });
  return {
    sources,
    candidates: settled.flatMap((result) => result.status === "fulfilled" ? result.value.items : []),
  };
}
