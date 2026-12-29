import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { requireAuth } from "@/lib/auth";
import { videoProjectIdSchema } from "@/lib/schemas";
import { VideoApiError, videoApiFailure } from "@/lib/video/api";
import { deriveVideoProjectReadiness, videoProjectStore } from "@/lib/video/project-store";

const imageTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);
const audioTypes = new Map([
  ["audio/mpeg", "mp3"],
  ["audio/wav", "wav"],
  ["audio/x-wav", "wav"],
  ["audio/mp4", "m4a"],
  ["audio/x-m4a", "m4a"],
]);
const IMAGE_LIMIT = 12 * 1024 * 1024;
const AUDIO_LIMIT = 30 * 1024 * 1024;

type AssetKind = "image" | "narration" | "bgm";
type RouteContext = { params: Promise<{ id: string }> };

function matchesSignature(bytes: Uint8Array, extension: string) {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  switch (extension) {
    case "jpg":
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "png":
      return bytes.length >= 8
        && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value);
    case "webp":
      return bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    case "mp3":
      return bytes.length >= 3 && (
        ascii(0, 3) === "ID3"
        || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
      );
    case "wav":
      return bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE";
    case "m4a":
      return bytes.length >= 12 && ascii(4, 8) === "ftyp";
    default:
      return false;
  }
}

function isStillReferenced(
  project: Awaited<ReturnType<typeof videoProjectStore.get>>,
  name: string,
) {
  return Boolean(project && (
    project.scenes.some((scene) => scene.imageFile === name)
    || project.narrationFile === name
    || project.bgmFile === name
  ));
}

export async function POST(request: Request, context: RouteContext) {
  let writtenFile = "";
  try {
    await requireAuth();
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (Number.isFinite(contentLength) && contentLength > AUDIO_LIMIT) {
      throw new VideoApiError("上传请求不能超过 30MB", 413);
    }
    const id = videoProjectIdSchema.parse((await context.params).id);
    const project = await videoProjectStore.get(id);
    if (!project) throw new VideoApiError("视频项目不存在", 404);
    const form = await request.formData();
    const file = form.get("file");
    const kind = form.get("kind");
    if (!(file instanceof File)) throw new VideoApiError("请选择素材文件");
    if (kind !== "image" && kind !== "narration" && kind !== "bgm") {
      throw new VideoApiError("素材用途不正确");
    }

    const typedKind: AssetKind = kind;
    const isImage = typedKind === "image";
    const extension = (isImage ? imageTypes : audioTypes).get(file.type.toLowerCase());
    if (!extension) throw new VideoApiError(isImage ? "仅支持 JPEG、PNG 或 WebP 图片" : "仅支持 MP3、WAV 或 M4A 音频", 415);
    if (file.size === 0) throw new VideoApiError("素材文件不能为空");
    if (file.size > (isImage ? IMAGE_LIMIT : AUDIO_LIMIT)) {
      throw new VideoApiError(isImage ? "图片不能超过 12MB" : "音频不能超过 30MB", 413);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!matchesSignature(bytes, extension)) {
      throw new VideoApiError("文件内容与声明的素材格式不一致", 415);
    }

    let stem: string;
    let sceneIndex = -1;
    if (isImage) {
      const sceneId = form.get("sceneId");
      if (typeof sceneId !== "string") throw new VideoApiError("请选择图片对应的分镜");
      sceneIndex = project.scenes.findIndex((scene) => scene.id === sceneId);
      if (sceneIndex < 0) throw new VideoApiError("分镜不存在", 404);
      stem = sceneId;
    } else {
      stem = typedKind;
    }
    const name = `${stem}-${randomUUID().slice(0, 8)}.${extension}`;
    const directory = isImage ? "images" : "audio";
    const replacedName = isImage
      ? project.scenes[sceneIndex].imageFile
      : typedKind === "narration"
        ? project.narrationFile
        : project.bgmFile;
    writtenFile = videoProjectStore.privatePath(id, directory, name);
    await fs.mkdir(videoProjectStore.privatePath(id, directory), { recursive: true });
    await fs.writeFile(writtenFile, bytes, { flag: "wx" });

    const scenes = project.scenes.map((scene, index) => (
      isImage && index === sceneIndex ? { ...scene, imageFile: name } : scene
    ));
    const changed = {
      ...project,
      scenes,
      narrationFile: typedKind === "narration" ? name : project.narrationFile,
      bgmFile: typedKind === "bgm" ? name : project.bgmFile,
      updatedAt: new Date().toISOString(),
    };
    const readiness = deriveVideoProjectReadiness(changed);
    const item = await videoProjectStore.save({
      ...changed,
      status: readiness.status,
      error: "",
    });
    writtenFile = "";
    if (replacedName && replacedName !== name && !isStillReferenced(item, replacedName)) {
      await fs.rm(videoProjectStore.privatePath(id, directory, replacedName), { force: true })
        .catch(() => undefined);
    }
    return Response.json({
      item,
      asset: { name, type: file.type, size: file.size, kind: typedKind },
    }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    if (writtenFile) await fs.rm(writtenFile, { force: true }).catch(() => undefined);
    return videoApiFailure(error, "视频素材上传失败");
  }
}
