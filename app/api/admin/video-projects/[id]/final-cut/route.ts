import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { requireAuth } from "@/lib/auth";
import { videoProjectIdSchema } from "@/lib/schemas";
import { VideoApiError, videoApiFailure } from "@/lib/video/api";
import { videoProjectStore } from "@/lib/video/project-store";

const FINAL_CUT_LIMIT = 500 * 1024 * 1024;
type RouteContext = { params: Promise<{ id: string }> };

function isMp4(bytes: Uint8Array) {
  return bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === "ftyp";
}

export async function POST(request: Request, context: RouteContext) {
  let writtenFile = "";
  try {
    await requireAuth();
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (Number.isFinite(contentLength) && contentLength > FINAL_CUT_LIMIT) {
      throw new VideoApiError("成片不能超过 500MB", 413);
    }
    const id = videoProjectIdSchema.parse((await context.params).id);
    const project = await videoProjectStore.get(id);
    if (!project) throw new VideoApiError("视频项目不存在", 404);
    if (project.status === "published" || project.status === "archived") {
      throw new VideoApiError("已发布或归档的视频不能替换成片");
    }
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw new VideoApiError("请选择 MP4 成片文件");
    if (file.type.toLowerCase() !== "video/mp4") throw new VideoApiError("只支持 MP4 成片", 415);
    if (file.size === 0) throw new VideoApiError("成片文件不能为空");
    if (file.size > FINAL_CUT_LIMIT) throw new VideoApiError("成片不能超过 500MB", 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isMp4(bytes)) throw new VideoApiError("文件内容不是有效的 MP4", 415);

    const name = `final-${randomUUID().slice(0, 8)}.mp4`;
    writtenFile = videoProjectStore.privatePath(id, "final-output", name);
    await fs.mkdir(videoProjectStore.privatePath(id, "final-output"), { recursive: true });
    await fs.writeFile(writtenFile, bytes, { flag: "wx" });
    const uploadedAt = new Date().toISOString();
    const item = await videoProjectStore.save({
      ...project,
      status: project.status === "scheduled" ? "scheduled" : "rendered",
      cutStatus: "finalized",
      finalCut: { fileName: name, uploadedAt, size: file.size, contentType: "video/mp4" },
      updatedAt: uploadedAt,
      error: "",
    });
    writtenFile = "";
    if (project.finalCut?.fileName && project.finalCut.fileName !== name) {
      await fs.rm(videoProjectStore.privatePath(id, "final-output", project.finalCut.fileName), { force: true })
        .catch(() => undefined);
    }
    return Response.json({ item, asset: { name, size: file.size, contentType: file.type } }, {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) {
    if (writtenFile) await fs.rm(writtenFile, { force: true }).catch(() => undefined);
    return videoApiFailure(error, "成片回收失败");
  }
}
