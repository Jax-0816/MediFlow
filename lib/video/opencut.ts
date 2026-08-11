import AdmZip from "adm-zip";
import fs from "node:fs/promises";
import path from "node:path";
import {
  videoProjectIdSchema,
  videoProjectSchema,
  type VideoProject,
} from "../schemas";
import { videoProjectStore } from "./project-store";

type OpenCutStore = Pick<typeof videoProjectStore, "get" | "save" | "privatePath" | "opencutPath">;

type OpenCutPackageOptions = {
  store?: OpenCutStore;
  now?: () => string;
};

export type OpenCutManifest = {
  schemaVersion: 1;
  editor: "OpenCut";
  project: {
    id: string;
    title: string;
    width: 1080;
    height: 1920;
    fps: 30;
    aspectRatio: "9:16";
  };
  source: {
    articleSlug: string;
    articleTitle: string;
    styleDirection: string;
  };
  assets: {
    scenes: Array<{
      id: string;
      order: number;
      file: string;
      caption: string;
      narration: string;
      durationFrames: number;
      motion: string;
    }>;
    narration?: { file: string };
    bgm?: { file: string };
    draft?: { file: string };
  };
};

async function copyIfPresent(
  zip: AdmZip,
  project: VideoProject,
  sourceName: string,
  directory: "images" | "audio" | "output",
  packageName: string,
  store: OpenCutStore,
) {
  if (!sourceName) return false;
  const sourcePath = store.privatePath(project.id, directory, sourceName);
  try {
    const bytes = await fs.readFile(sourcePath);
    zip.addFile(packageName, bytes);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

function buildManifest(project: VideoProject, included: Set<string>): OpenCutManifest {
  return {
    schemaVersion: 1,
    editor: "OpenCut",
    project: {
      id: project.id,
      title: project.title,
      width: project.width,
      height: project.height,
      fps: project.fps,
      aspectRatio: project.aspectRatio,
    },
    source: {
      articleSlug: project.articleSlug,
      articleTitle: project.articleTitle,
      styleDirection: project.styleDirection,
    },
    assets: {
      scenes: project.scenes
        .slice()
        .sort((left, right) => left.order - right.order)
        .filter((scene) => scene.imageFile && included.has(`images/${scene.imageFile}`))
        .map((scene) => ({
          id: scene.id,
          order: scene.order,
          file: `assets/images/${scene.imageFile}`,
          caption: scene.caption,
          narration: scene.narration,
          durationFrames: scene.durationFrames,
          motion: scene.motion,
        })),
      ...(project.narrationFile && included.has(`audio/${project.narrationFile}`)
        ? { narration: { file: `assets/audio/${project.narrationFile}` } }
        : {}),
      ...(project.bgmFile && included.has(`audio/${project.bgmFile}`)
        ? { bgm: { file: `assets/audio/${project.bgmFile}` } }
        : {}),
      ...(project.outputFile && included.has(`output/${project.outputFile}`)
        ? { draft: { file: `assets/draft.${project.outputFile.split(".").pop()}` } }
        : {}),
    },
  };
}

export async function createOpenCutPackage(
  unsafeId: string,
  options: OpenCutPackageOptions = {},
) {
  const store = options.store ?? videoProjectStore;
  const now = options.now ?? (() => new Date().toISOString());
  const id = videoProjectIdSchema.parse(unsafeId);
  const existing = await store.get(id);
  if (!existing) throw new Error("视频项目不存在");
  const project = videoProjectSchema.parse(existing);
  const packageFileName = `${project.id}-opencut.zip`;
  const packagePath = store.opencutPath(project.id, packageFileName);
  const zip = new AdmZip();
  const included = new Set<string>();

  for (const scene of project.scenes) {
    if (scene.imageFile && await copyIfPresent(
      zip,
      project,
      scene.imageFile,
      "images",
      `assets/images/${scene.imageFile}`,
      store,
    )) included.add(`images/${scene.imageFile}`);
  }
  if (project.narrationFile && await copyIfPresent(
    zip,
    project,
    project.narrationFile,
    "audio",
    `assets/audio/${project.narrationFile}`,
    store,
  )) included.add(`audio/${project.narrationFile}`);
  if (project.bgmFile && await copyIfPresent(
    zip,
    project,
    project.bgmFile,
    "audio",
    `assets/audio/${project.bgmFile}`,
    store,
  )) included.add(`audio/${project.bgmFile}`);
  if (project.outputFile && await copyIfPresent(
    zip,
    project,
    project.outputFile,
    "output",
    `assets/draft.${project.outputFile.split(".").pop()}`,
    store,
  )) included.add(`output/${project.outputFile}`);

  const manifest = buildManifest(project, included);
  zip.addFile("manifest.json", Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, "utf8"));
  await fs.mkdir(path.dirname(packagePath), { recursive: true });
  zip.writeZip(packagePath);

  const createdAt = now();
  const item = await store.save({
    ...project,
    cutStatus: project.cutStatus === "finalized" ? "finalized" : "exported",
    opencutPackage: {
      fileName: packageFileName,
      manifestPath: "manifest.json",
      createdAt,
    },
    updatedAt: createdAt,
  });
  return { item, packagePath, manifest };
}

export function openCutPackagePath(
  unsafeId: string,
  fileName: string,
  store: Pick<typeof videoProjectStore, "opencutPath"> = videoProjectStore,
) {
  const id = videoProjectIdSchema.parse(unsafeId);
  if (fileName !== `${id}-opencut.zip`) throw new Error("OpenCut 项目包不存在");
  return store.opencutPath(id, fileName);
}
