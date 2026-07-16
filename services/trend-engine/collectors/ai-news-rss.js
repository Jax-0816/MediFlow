const defaultFeeds = [
  "https://openai.com/news/rss.xml",
  "https://www.anthropic.com/news/rss.xml",
  "https://blog.google/technology/ai/rss/",
];

function text(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchTag(item, tag) {
  return text(item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"))?.[1] || "");
}

export async function collectAiNewsRss() {
  const feeds = (process.env.AI_NEWS_RSS_URLS || defaultFeeds.join(",")).split(",").map((url) => url.trim()).filter(Boolean);
  const results = [];
  for (const url of feeds) {
    try {
      const response = await fetch(url, { next: { revalidate: 3600 } });
      if (!response.ok) continue;
      const xml = await response.text();
      const items = xml.match(/<item[\s\S]*?<\/item>|<entry[\s\S]*?<\/entry>/gi) || [];
      for (const item of items.slice(0, 5)) {
        const title = matchTag(item, "title");
        const summary = matchTag(item, "description") || matchTag(item, "summary") || matchTag(item, "content");
        const link = matchTag(item, "link") || item.match(/<link[^>]+href="([^"]+)"/i)?.[1] || "";
        if (title) results.push({ title, source: "AI新闻RSS", keywords: ["AI", "模型", "行业动态"], rawContent: summary, sourceUrl: link });
      }
    } catch {
      continue;
    }
  }
  return results;
}
