const sourceBaseScores = {
  "AI新闻RSS": 78,
  "GitHub Trending": 82,
  "Product Hunt": 76,
  "Tavily搜索": 72,
};

export function scoreCandidate(candidate) {
  const base = sourceBaseScores[candidate.source] || 70;
  const keywordBoost = Math.min((candidate.keywords?.length || 0) * 3, 12);
  const contentBoost = candidate.rawContent?.length > 160 ? 6 : candidate.rawContent?.length > 60 ? 3 : 0;
  return Math.max(0, Math.min(100, base + keywordBoost + contentBoost));
}
