import { requireAuth } from "@/lib/auth";
import { videoCutStatuses, videoProjectIdSchema, videoProjectSchema } from "@/lib/schemas";
import { VideoApiError, videoApiFailure } from "@/lib/video/api";
import { videoProjectStore } from "@/lib/video/project-store";

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: RouteContext) {
  try {
    await requireAuth();
    const id = videoProjectIdSchema.parse((await context.params).id);
    const project = await videoProjectStore.get(id);
    if (!project) throw new VideoApiError("视频项目不存在", 404);
    const body = await request.json() as { status?: unknown };
    if (body.status !== "editing") {
      throw new VideoApiError(`剪辑状态只能更新为 ${videoCutStatuses[2]}`);
    }
    if (!project.opencutPackage) throw new VideoApiError("请先导出 OpenCut 项目包");
    const item = await videoProjectStore.save(videoProjectSchema.parse({
      ...project,
      cutStatus: "editing",
      updatedAt: new Date().toISOString(),
    }));
    return Response.json({ item }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    return videoApiFailure(error, "剪辑状态更新失败");
  }
}
