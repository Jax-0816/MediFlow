import type { VideoProject, VideoProjectStatus, VideoScene } from "@/lib/schemas";

export type SceneMoveDirection = "up" | "down";
export type VideoAssetKind = "image" | "narration" | "bgm";
type VideoProjectRequester = (
  url: string,
  options: RequestInit,
) => Promise<{ item: VideoProject }>;

export const videoStatusLabels: Record<VideoProjectStatus, string> = {
  storyboard: "待生成分镜",
  "awaiting-assets": "待补充素材",
  ready: "可渲染",
  rendering: "渲染中",
  rendered: "已生成",
  failed: "渲染失败",
  scheduled: "已排期",
  published: "已发布",
  archived: "已归档",
};

export function moveVideoScene(
  scenes: VideoScene[],
  sceneId: string,
  direction: SceneMoveDirection,
) {
  const current = scenes.findIndex((scene) => scene.id === sceneId);
  const target = direction === "up" ? current - 1 : current + 1;
  if (current < 0 || target < 0 || target >= scenes.length) return scenes;

  const reordered = [...scenes];
  [reordered[current], reordered[target]] = [reordered[target], reordered[current]];
  return reordered.map((scene, index) => ({ ...scene, order: index + 1 }));
}

export function summarizeVideoReadiness(project: VideoProject) {
  const missingCount = project.scenes.filter((scene) => !scene.imageFile).length;
  const totalSeconds = Math.round(
    project.scenes.reduce((total, scene) => total + scene.durationFrames, 0) / project.fps,
  );
  return {
    ready: missingCount === 0,
    missingCount,
    totalSeconds,
    message: missingCount
      ? `还需上传 ${missingCount} 张分镜图片`
      : "素材齐全，可以开始渲染",
  };
}

export function compileImagePrompts(project: VideoProject) {
  const promptSections = project.scenes.flatMap((scene) => [
    "",
    `[${String(scene.order).padStart(2, "0")}｜${scene.caption}]`,
    scene.imagePrompt,
  ]);
  return [
    `《${project.title}》统一视觉：${project.styleDirection}`,
    ...promptSections,
  ].join("\n");
}

export async function createVideoProjectNavigation(
  articleSlug: string,
  request: VideoProjectRequester,
) {
  const response = await request("/api/admin/video-projects", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ articleSlug }),
  });
  return `/admin/production/video/${response.item.id}`;
}
