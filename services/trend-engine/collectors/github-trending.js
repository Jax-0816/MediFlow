function strip(value) {
  return String(value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export async function collectGitHubTrending() {
  const response = await fetch("https://github.com/trending?since=daily", { headers: { "user-agent": "MediFlow Trend Bot" } });
  if (!response.ok) return [];
  const html = await response.text();
  const articles = html.match(/<article[\s\S]*?<\/article>/gi) || [];
  return articles.slice(0, 10).map((article) => {
    const repo = strip(article.match(/<h2[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] || "").replace(/\s*\/\s*/g, "/");
    const description = strip(article.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] || "");
    const language = strip(article.match(/itemprop="programmingLanguage"[^>]*>([\s\S]*?)</i)?.[1] || "");
    return {
      title: repo ? `GitHub Trending：${repo}` : "",
      source: "GitHub Trending",
      keywords: ["GitHub", language, "开源", "AI"].filter(Boolean),
      rawContent: description || "GitHub 当日趋势项目。",
      sourceUrl: repo ? `https://github.com/${repo}` : "",
    };
  }).filter((item) => item.title);
}
