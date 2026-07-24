import type { RecommendedTopic } from "@/lib/admin/trend-types";

export const PRODUCTION_CREATE_PATH="/admin/production/create";

function requireTopicId(topicId:unknown):string{
  if(typeof topicId!=="string"||!topicId.trim())throw new Error("A topic id is required for the production create handoff.");
  return topicId;
}

export function buildProductionCreateHandoff(topicId:string):string{
  return `${PRODUCTION_CREATE_PATH}?topicId=${encodeURIComponent(requireTopicId(topicId))}`;
}

export function parseProductionCreateHandoff(handoff:string):string{
  const url=new URL(handoff,"http://localhost");
  if(url.pathname!==PRODUCTION_CREATE_PATH)throw new Error("Invalid production create handoff path.");
  return requireTopicId(url.searchParams.get("topicId"));
}

export function resolveProductionTopic(topicId:string|null,topics:RecommendedTopic[]){
  if(!topicId)return {initialTopic:"",warning:""};
  const topic=topics.find(item=>item.id===topicId);
  if(topic)return {initialTopic:topic.title,warning:""};
  return {
    initialTopic:"",
    warning:"这个选题可能已被删除或不存在。你仍然可以手动输入选题开始创作。",
  };
}
