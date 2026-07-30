import type { VideoProject } from "@/lib/schemas";
import { createVideoProjectNavigation, type VideoAssetKind } from "./video-model";

export type VideoProjectResponse = { item: VideoProject };
export type VideoProjectRequest = (
  url: string,
  options?: RequestInit,
) => Promise<VideoProjectResponse>;

function projectSaveRequest(project: VideoProject) {
  return {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ project }),
  } satisfies RequestInit;
}

export async function persistThenUploadVideoAsset({
  project,
  kind,
  file,
  sceneId,
  request,
}: {
  project: VideoProject;
  kind: VideoAssetKind;
  file: File;
  sceneId?: string;
  request: VideoProjectRequest;
}) {
  await request(`/api/admin/video-projects/${project.id}`, projectSaveRequest(project));

  const form = new FormData();
  form.set("kind", kind);
  form.set("file", file);
  if (sceneId) form.set("sceneId", sceneId);
  return request(`/api/admin/video-projects/${project.id}/assets`, {
    method: "POST",
    body: form,
  });
}

export async function persistThenRenderVideoProject(
  project: VideoProject,
  request: VideoProjectRequest,
) {
  await request(`/api/admin/video-projects/${project.id}`, projectSaveRequest(project));
  return request(`/api/admin/video-projects/${project.id}/render`, { method: "POST" });
}

export async function requestStoryboardRegeneration({
  projectId,
  dirty,
  hasDestructiveAssets,
  confirmDiscard,
  request,
}: {
  projectId: string;
  dirty: boolean;
  hasDestructiveAssets: boolean;
  confirmDiscard: (message: string) => boolean;
  request: VideoProjectRequest;
}) {
  if (
    (dirty || hasDestructiveAssets)
    && !confirmDiscard("重新生成分镜会丢弃未保存修改，并删除已上传的分镜图片或现有视频。确定继续吗？")
  ) {
    return { cancelled: true } as const;
  }
  return {
    cancelled: false,
    response: await request(`/api/admin/video-projects/${projectId}/storyboard`, {
      method: "POST",
    }),
  } as const;
}

export function createDraftRevisionTracker() {
  let revision = 0;
  let dirty = false;

  return {
    capture() {
      return revision;
    },
    markEdited() {
      revision += 1;
      dirty = true;
      return revision;
    },
    applyIfCurrent(
      operationRevision: number,
      apply: () => void,
      options: { clean?: boolean } = {},
    ) {
      if (operationRevision !== revision) return false;
      apply();
      if (options.clean ?? true) dirty = false;
      return true;
    },
    replaceFromServer(apply: () => void) {
      revision += 1;
      dirty = false;
      apply();
      return revision;
    },
    isDirty() {
      return dirty;
    },
  };
}

export function createVideoProjectLauncher(request: VideoProjectRequest) {
  let creating = false;

  return async (articleSlug: string) => {
    if (creating) return { status: "busy" } as const;
    creating = true;
    try {
      const href = await createVideoProjectNavigation(articleSlug, request);
      return { status: "created", href } as const;
    } finally {
      creating = false;
    }
  };
}
