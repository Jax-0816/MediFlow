import { requireAuth } from "@/lib/auth";
import { videoProjectIdSchema, videoProjectSchema } from "@/lib/schemas";
import { VideoApiError, videoApiFailure } from "@/lib/video/api";
import { deriveVideoProjectReadiness, videoProjectStore } from "@/lib/video/project-store";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireAuth();
    const id = videoProjectIdSchema.parse((await context.params).id);
    const item = await videoProjectStore.get(id);
    if (!item) throw new VideoApiError("视频项目不存在", 404);
    return Response.json({ item });
  } catch (error) {
    return videoApiFailure(error, "视频项目读取失败");
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    await requireAuth();
    const id = videoProjectIdSchema.parse((await context.params).id);
    const body = await request.json() as { project?: unknown };
    const existing = await videoProjectStore.get(id);
    if (!existing) throw new VideoApiError("视频项目不存在", 404);
    if (!body.project || typeof body.project !== "object" || Array.isArray(body.project)) {
      throw new VideoApiError("视频项目格式不正确");
    }
    const editable = body.project as Record<string, unknown>;
    const candidate = videoProjectSchema.parse({
      ...existing,
      title: editable.title,
      styleDirection: editable.styleDirection,
      scenes: editable.scenes,
    });
    const existingAssets = new Set(existing.scenes.map((scene) => scene.imageFile).filter(Boolean));
    if (candidate.scenes.some((scene) => scene.imageFile && !existingAssets.has(scene.imageFile))) {
      throw new VideoApiError("分镜图片必须通过素材上传接口添加");
    }
    const readiness = deriveVideoProjectReadiness(candidate);
    const protectedStatus = new Set(["rendering", "scheduled", "published", "archived"]);
    const status = protectedStatus.has(existing.status)
      ? existing.status
      : existing.outputFile
        ? "rendered"
        : readiness.status;
    const item = await videoProjectStore.save({
      ...existing,
      title: candidate.title,
      styleDirection: candidate.styleDirection,
      scenes: candidate.scenes,
      status,
      error: status === "ready" || status === "awaiting-assets" ? "" : existing.error,
      updatedAt: new Date().toISOString(),
    });
    return Response.json({ item });
  } catch (error) {
    return videoApiFailure(error, "视频项目保存失败");
  }
}
