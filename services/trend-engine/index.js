import { cleanCandidates } from "./cleaners/index.js";
import { collectTrendCandidates } from "./collectors/index.js";
import { analyzeCollectedTrends } from "./analyzers/index.js";

export async function runTrendCollection(existingTrends = [], sources) {
  const collected = await collectTrendCandidates(sources);
  const cleaned = cleanCandidates(collected.candidates, existingTrends);
  const analyzed = await analyzeCollectedTrends(cleaned);
  return {
    sources: collected.sources,
    collectedCount: collected.candidates.length,
    addedCount: cleaned.length,
    trends: analyzed.analyzed,
    topics: analyzed.topics,
    analysisErrors: analyzed.errors,
    collectedAt: new Date().toISOString(),
  };
}
