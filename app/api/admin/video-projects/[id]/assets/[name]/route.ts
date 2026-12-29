import fs from "node:fs/promises";
import path from "node:path";
import { requireAuth } from "@/lib/auth";
import { videoAssetFilenameSchema, videoProjectIdSchema } from "@/lib/schemas";
import { VideoApiError, videoApiFailure } from "@/lib/video/api";
import { videoProjectStore } from "@/lib/video/project-store";

const contentTypes: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
};

type RouteContext = { params: Promise<{ id: string; name: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireAuth();
    const params = await context.params;
    const id = videoProjectIdSchema.parse(params.id);
    const name = videoAssetFilenameSchema.parse(params.name);
    if (!name) throw new VideoApiError("素材文件名不能为空");
    const project = await videoProjectStore.get(id);
    if (!project) throw new VideoApiError("视频项目不存在", 404);
    const imageNames = new Set(project.scenes.map((scene) => scene.imageFile).filter(Boolean));
    const audioNames = new Set([project.narrationFile, project.bgmFile].filter(Boolean));
    const directory = imageNames.has(name) ? "images" : audioNames.has(name) ? "audio" : "";
    if (!directory) throw new VideoApiError("素材不存在", 404);
    const type = contentTypes[path.extname(name).toLowerCase()];
    if (!type) throw new VideoApiError("素材格式不受支持", 415);

    let bytes: Buffer;
    try {
      bytes = await fs.readFile(videoProjectStore.privatePath(id, directory, name));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new VideoApiError("素材不存在", 404);
      throw error;
    }
    return new Response(new Uint8Array(bytes), {
      headers: {
        "content-type": type,
        "content-length": String(bytes.byteLength),
        "content-disposition": `inline; filename="${name}"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    return videoApiFailure(error, "视频素材读取失败");
  }
}
