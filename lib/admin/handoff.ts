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
