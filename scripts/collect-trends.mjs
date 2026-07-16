import fs from "node:fs/promises";
import path from "node:path";
import { runTrendCollection } from "../services/trend-engine/index.js";

const dataDir = path.join(process.cwd(), "data");

async function readJson(name, fallback) {
  try {
    return JSON.parse(await fs.readFile(path.join(dataDir, name), "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJson(name, value) {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(path.join(dataDir, name), `${JSON.stringify(value, null, 2)}\n`);
}

const existingTrends = await readJson("trends.json", []);
const existingTopics = await readJson("topics.json", []);
const history = await readJson("trend-collections.json", []);
const sources = (process.env.TREND_SOURCES || "AI新闻RSS,GitHub Trending")
  .split(",")
  .map((source) => source.trim())
  .filter(Boolean);
const result = await runTrendCollection(existingTrends, sources);
const collection = {
  id: `collection-${Date.now()}`,
  collectedAt: result.collectedAt,
  collectedCount: result.collectedCount,
  addedCount: result.addedCount,
  topicCount: result.topics.length,
  sources: result.sources,
  analysisErrors: result.analysisErrors,
};

await writeJson("trends.json", [...result.trends, ...existingTrends]);
await writeJson("topics.json", [...result.topics, ...existingTopics]);
await writeJson("trend-collections.json", [collection, ...history].slice(0, 30));

console.log(JSON.stringify(collection, null, 2));
