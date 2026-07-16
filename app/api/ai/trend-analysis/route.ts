import { requireAuth } from "@/lib/auth";
import { trendAnalysisSchema } from "@/lib/schemas";
import { analyzeTrend, buildTopicsFromAnalysis } from "@/services/trend-analysis/analyzer.js";

export async function POST(req: Request) {
  try {
    await requireAuth();
    const { trend } = await req.json();
    if (!trend?.id || !trend?.title) throw new Error("热点数据不完整");
    const analysis = trendAnalysisSchema.parse(await analyzeTrend(trend));
    return Response.json({ analysis, topics: buildTopicsFromAnalysis(trend, analysis) });
  } catch (e) {
    const message = e instanceof Error && e.name === "AbortError"
      ? "AI 请求超时，热点数据已保留"
      : e instanceof Error ? e.message : "趋势分析失败";
    return Response.json({ error: message }, { status: message === "UNAUTHORIZED" ? 401 : 400 });
  }
}
