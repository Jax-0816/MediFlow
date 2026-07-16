import { requireAuth } from "@/lib/auth";
import { readJson, writeJson } from "@/lib/content";
import { runTrendCollection } from "@/services/trend-engine/index.js";

export async function POST(req: Request) {
  try {
    await requireAuth();
    const body = await req.json().catch(() => ({}));
    const sources = Array.isArray(body.sources) ? body.sources : undefined;
    const existingTrends = await readJson("trends.json", []);
    const existingTopics = await readJson("topics.json", []);
    const history = await readJson("trend-collections.json", []);
    const result = await runTrendCollection(existingTrends, sources);
    const nextTrends = [...result.trends, ...existingTrends];
    const nextTopics = [...result.topics, ...existingTopics];
    const collection = {
      id: `collection-${Date.now()}`,
      collectedAt: result.collectedAt,
      collectedCount: result.collectedCount,
      addedCount: result.addedCount,
      topicCount: result.topics.length,
      sources: result.sources,
      analysisErrors: result.analysisErrors,
    };
    await writeJson("trends.json", nextTrends);
    await writeJson("topics.json", nextTopics);
    await writeJson("trend-collections.json", [collection, ...history].slice(0, 30));
    return Response.json({ ...collection, trends: nextTrends, topics: nextTopics });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "热点采集失败" }, { status: 400 });
  }
}
