export type WorkflowProgress = {
  topic: string;
  angles: string[];
  selectedAngle: string;
  outline: string;
  body: string;
  platformReviewed: boolean;
};

export function parseAiAngles(body: string, title = "") {
  const candidates = body
    .split("\n")
    .map((line) =>
      line
        .trim()
        .replace(/^(?:[-*•]|\d+[.、)])\s*/, "")
        .replace(/\*\*/g, ""),
    )
    .filter((line) => line.length >= 6 && !/^(以下|这里|选题角度)/.test(line));

  return Array.from(new Set(candidates.length ? candidates : [title].filter(Boolean))).slice(0, 6);
}

export function getWorkflowMaxStep(progress: WorkflowProgress) {
  if (progress.topic.trim().length < 2) return 0;
  if (progress.angles.filter((angle) => angle.trim().length >= 2).length < 1) return 0;
  if (!progress.selectedAngle.trim()) return 2;
  if (progress.outline.trim().length < 10) return 3;
  if (progress.body.trim().length < 50) return 4;
  if (!progress.platformReviewed) return 5;
  return 6;
}

export function makeDraftSlug(title: string, timestamp = Date.now()) {
  const readable = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 55);
  return `${readable || "ai-commerce"}-${timestamp.toString(36)}`;
}

export type DraftIdentity={
  slug:string;
  createdAt:string;
};

export type DraftLineageChange="topic"|"angle"|"downstream";

export function reconcileDraftIdentityForLineage(
  identity:DraftIdentity|null,
  change:DraftLineageChange,
){
  return change==="downstream"?identity:null;
}

export function resolveDraftIdentity(
  title:string,
  previous:DraftIdentity|null,
  now:string,
  timestamp=Date.now(),
){
  if(previous){
    return {
      slug:previous.slug,
      createdAt:previous.createdAt,
      originalSlug:previous.slug,
    };
  }
  return {
    slug:makeDraftSlug(title,timestamp),
    createdAt:now,
    originalSlug:undefined,
  };
}

export function reconcileSelectedAngle(selectedAngle:string,angles:string[]){
  if(!selectedAngle||angles.includes(selectedAngle)){
    return {selectedAngle,invalidated:false};
  }
  return {selectedAngle:"",invalidated:true};
}
