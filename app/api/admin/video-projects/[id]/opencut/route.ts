import { requireAuth } from "@/lib/auth";
import { VideoApiError, videoApiFailure } from "@/lib/video/api";
import { createOpenCutPackage } from "@/lib/video/opencut";
import { serveOpenCutPackage } from "@/lib/video/opencut-response";

export const runtime = "nodejs";
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    await requireAuth();
    const { id } = await context.params;
    const result = await createOpenCutPackage(id);
    return Response.json({
      item: result.item,
      package: {
        fileName: result.item.opencutPackage?.fileName,
        downloadUrl: `/api/admin/video-projects/${result.item.id}/opencut`,
      },
    }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "视频项目不存在") {
      return videoApiFailure(new VideoApiError(error.message, 404), "OpenCut 项目包导出失败");
    }
    return videoApiFailure(error, "OpenCut 项目包导出失败");
  }
}

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return serveOpenCutPackage(id, request);
}
