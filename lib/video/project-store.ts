import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  videoProjectIdSchema,
  videoProjectSchema,
  type VideoProject,
} from "../schemas";

export type VideoProjectStoreOptions = {
  dataRoot?: string;
  privateRoot?: string;
  opencutRoot?: string;
};

function assertSafePathSegment(value: string) {
  if (!value || value === "." || value === ".." || value.includes("/") || value.includes("\\") || path.isAbsolute(value)) {
    throw new Error("不安全的视频项目路径");
  }
  return value;
}

export function resolvePrivateProjectPath(root: string, projectId: string, ...segments: string[]) {
  const safeId = videoProjectIdSchema.parse(projectId);
  const target = path.resolve(root, safeId, ...segments.map(assertSafePathSegment));
  const projectRoot = path.resolve(root, safeId);
  if (target !== projectRoot && !target.startsWith(`${projectRoot}${path.sep}`)) {
    throw new Error("视频项目路径越界");
  }
  return target;
}

export function deriveVideoProjectReadiness(project: VideoProject) {
  const validated = videoProjectSchema.parse(project);
  const missingSceneIds = [...validated.scenes]
    .sort((a, b) => a.order - b.order)
    .filter((scene) => !scene.imageFile.trim())
    .map((scene) => scene.id);
  return {
    ready: missingSceneIds.length === 0,
    missingSceneIds,
    status: missingSceneIds.length === 0 ? "ready" as const : "awaiting-assets" as const,
  };
}

export function createVideoProjectStore(options: VideoProjectStoreOptions = {}) {
  const dataRoot = options.dataRoot ?? path.join(process.cwd(), "data", "video-projects");
  const privateRoot = options.privateRoot ?? path.join(process.cwd(), ".mediflow", "video-projects");
  const opencutRoot = options.opencutRoot ?? path.join(process.cwd(), ".mediflow", "opencut-projects");

  function metadataPath(id: string) {
    return path.join(dataRoot, `${videoProjectIdSchema.parse(id)}.json`);
  }

  async function save(input: unknown) {
    const project = videoProjectSchema.parse(input);
    await fs.mkdir(dataRoot, { recursive: true });
    const destination = metadataPath(project.id);
    const temporary = `${destination}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporary, `${JSON.stringify(project, null, 2)}\n`, "utf8");
      await fs.rename(temporary, destination);
      return project;
    } finally {
      await fs.rm(temporary, { force: true }).catch(() => undefined);
    }
  }

  async function get(id: string) {
    const file = metadataPath(id);
    try {
      return videoProjectSchema.parse(JSON.parse(await fs.readFile(file, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async function list() {
    await fs.mkdir(dataRoot, { recursive: true });
    const files = (await fs.readdir(dataRoot)).filter((file) => file.endsWith(".json"));
    const projects = await Promise.all(files.map(async (file) => (
      videoProjectSchema.parse(JSON.parse(await fs.readFile(path.join(dataRoot, file), "utf8")))
    )));
    return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  return {
    dataRoot,
    privateRoot,
    opencutRoot,
    get,
    list,
    save,
    privatePath: (projectId: string, ...segments: string[]) => (
      resolvePrivateProjectPath(privateRoot, projectId, ...segments)
    ),
    opencutPath: (projectId: string, ...segments: string[]) => (
      resolvePrivateProjectPath(opencutRoot, projectId, ...segments)
    ),
  };
}

export const videoProjectStore = createVideoProjectStore();
