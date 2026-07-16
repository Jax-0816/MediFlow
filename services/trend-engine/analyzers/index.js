import { analyzeTrend, buildTopicsFromAnalysis } from "../../trend-analysis/analyzer.js";

export async function analyzeCollectedTrends(trends) {
  const analyzed = [];
  const topics = [];
  const errors = [];
  for (const trend of trends) {
    try {
      const analysisResult = await analyzeTrend(trend);
      const next = { ...trend, analysisResult, status: "已分析", updatedAt: new Date().toISOString() };
      analyzed.push(next);
      topics.push(...buildTopicsFromAnalysis(next, analysisResult));
    } catch (error) {
      analyzed.push(trend);
      errors.push({ trendId: trend.id, title: trend.title, error: error instanceof Error ? error.message : "AI分析失败" });
    }
  }
  return { analyzed, topics, errors };
}
