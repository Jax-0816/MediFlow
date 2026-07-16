export async function collectTavilySearch() {
  const key = process.env.TAVILY_API_KEY;
  if (!key) {
    return { skipped: true, reason: "未配置 TAVILY_API_KEY", items: [] };
  }
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      api_key: key,
      query: process.env.TAVILY_TREND_QUERY || "latest AI model launches AI agent tools developer trends",
      search_depth: "basic",
      max_results: 8,
      include_answer: true,
    }),
  });
  if (!response.ok) return [];
  const data = await response.json();
  return (data.results || []).map((result) => ({
    title: `Tavily搜索：${result.title}`,
    source: "Tavily搜索",
    keywords: ["AI", "搜索", "趋势"],
    rawContent: result.content || data.answer || "",
    sourceUrl: result.url || "",
  })).filter((item) => item.title !== "Tavily搜索：undefined");
}
