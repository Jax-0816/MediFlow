import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import {
  videoProjectIdSchema,
  videoProjectSchema,
  type VideoProject,
} from "../schemas";
import {
  deriveVideoProjectReadiness,
  videoProjectStore,
} from "./project-store";

export const VIDEO_COMPOSITION_ID = "MediFlowVideo";

type RenderStore = Pick<
  typeof videoProjectStore,
  "get" | "save" | "privatePath"
>;

export type VideoRenderManifest = {
  composition: {
    id: typeof VIDEO_COMPOSITION_ID;
    width: 1080;
    height: 1920;
    fps: 30;
    durationInFrames: number;
  };
  inputProps: {
    project: VideoProject;
  };
};

export type VideoRenderEngine = (input: {
  manifest: VideoRenderManifest;
  projectDirectory: string;
  outputPath: string;
}) => Promise<void>;

type RenderVideoProjectOptions = {
  store?: RenderStore;
  engine?: VideoRenderEngine;
  now?: () => string;
  nowMs?: () => number;
  staleLockMs?: number;
};

export class VideoRenderError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "VideoRenderError";
  }
}

type BrowserResolutionOptions = {
  configuredPath?: string;
  platform?: NodeJS.Platform;
  arch?: string;
  cwd?: string;
  env?: Record<string, string | undefined>;
  exists?: (candidate: string) => boolean;
};

function joinBrowserPath(platform: NodeJS.Platform, ...parts: string[]) {
  return platform === "win32" ? path.win32.join(...parts) : path.join(...parts);
}

export function browserExecutableCandidates(options: BrowserResolutionOptions = {}) {
  const platform = options.platform ?? process.platform;
  const arch = options.arch ?? process.arch;
  const cwd = options.cwd ?? process.cwd();
  const env = options.env ?? process.env;
  const browserPlatform = platform === "darwin"
    ? (arch === "arm64" ? "mac-arm64" : "mac-x64")
    : platform === "win32"
      ? "win64"
      : "linux64";
  const executableDirectory = `chrome-headless-shell-${browserPlatform}`;
  const executableName = platform === "win32"
    ? "chrome-headless-shell.exe"
    : "chrome-headless-shell";
  const candidates = [joinBrowserPath(
    platform,
    cwd,
    "node_modules",
    ".remotion",
    "chrome-headless-shell",
    browserPlatform,
    executableDirectory,
    executableName,
  )];

  if (platform === "win32") {
    for (const base of [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA]) {
      if (!base) continue;
      candidates.push(
        joinBrowserPath(platform, base, "Google", "Chrome", "Application", "chrome.exe"),
        joinBrowserPath(platform, base, "Microsoft", "Edge", "Application", "msedge.exe"),
      );
    }
  }

  return [...new Set(candidates)];
}

export function resolveBrowserExecutable(options: BrowserResolutionOptions = {}) {
  const env = options.env ?? process.env;
  const configuredPath = options.configuredPath
    ?? env.MEDIFLOW_BROWSER_EXECUTABLE?.trim();
  const exists = options.exists ?? existsSync;
  if (configuredPath) {
    if (!exists(configuredPath)) {
      throw new VideoRenderError(
        `MEDIFLOW_BROWSER_EXECUTABLE 指向不存在的文件：${configuredPath}`,
      );
    }
    return configuredPath;
  }

  return browserExecutableCandidates(options).find(exists) ?? null;
}

export function createVideoRenderManifest(input: unknown): VideoRenderManifest {
  const project = videoProjectSchema.parse(input);
  const scenes = [...project.scenes].sort((a, b) => a.order - b.order);
  const durationInFrames = scenes.reduce((sum, scene) => sum + scene.durationFrames, 0);
  return {
    composition: {
      id: VIDEO_COMPOSITION_ID,
      width: project.width,
      height: project.height,
      fps: project.fps,
      durationInFrames,
    },
    inputProps: {
      project: {
        ...project,
        scenes,
      },
    },
  };
}

async function assertFile(pathname: string, label: string) {
  try {
    const stat = await fs.stat(pathname);
    if (!stat.isFile() || stat.size === 0) throw new Error("empty");
  } catch {
    throw new VideoRenderError(`${label}不存在或为空`);
  }
}

async function assertProjectAssets(project: VideoProject, store: RenderStore) {
  const readiness = deriveVideoProjectReadiness(project);
  if (!readiness.ready) {
    throw new VideoRenderError(`缺少分镜图片：${readiness.missingSceneIds.join("、")}`);
  }
  for (const scene of project.scenes) {
    await assertFile(
      store.privatePath(project.id, "images", scene.imageFile),
      `分镜 ${scene.id} 的图片`,
    );
  }
  if (project.narrationFile) {
    await assertFile(
      store.privatePath(project.id, "audio", project.narrationFile),
      "旁白音频",
    );
  }
  if (project.bgmFile) {
    await assertFile(
      store.privatePath(project.id, "audio", project.bgmFile),
      "背景音乐",
    );
  }
}

export const renderWithRemotion: VideoRenderEngine = async ({
  manifest,
  projectDirectory,
  outputPath,
}) => {
  const [{ bundle }, { RenderInternals, renderMedia, selectComposition }] = await Promise.all([
    import("@remotion/bundler"),
    import("@remotion/renderer"),
  ]);
  const entryPoint = path.join(process.cwd(), "video", "remotion", "index.ts");
  const browserExecutable = resolveBrowserExecutable();
  const chromeMode = browserExecutable?.includes("chrome-headless-shell")
    ? "headless-shell" as const
    : browserExecutable
      ? "chrome-for-testing" as const
      : "headless-shell" as const;
  const bundlePath = await bundle({
    entryPoint,
    publicDir: projectDirectory,
  });
  const server = await RenderInternals.prepareServer({
    webpackConfigOrServeUrl: bundlePath,
    port: null,
    remotionRoot: process.cwd(),
    offthreadVideoThreads: 2,
    logLevel: "error",
    indent: false,
    offthreadVideoCacheSizeInBytes: null,
    binariesDirectory: null,
    forceIPv4: true,
    sampleRate: 48_000,
  });
  const chromiumOptions = {
    disableWebSecurity: true,
    enableMultiProcessOnLinux: false,
  };
  const localServeUrl = server.serveUrl.replace("://localhost:", "://127.0.0.1:");
  try {
    const composition = await selectComposition({
      serveUrl: localServeUrl,
      id: manifest.composition.id,
      inputProps: manifest.inputProps,
      browserExecutable,
      chromeMode,
      chromiumOptions,
    });
    await renderMedia({
      serveUrl: localServeUrl,
      composition,
      codec: "h264",
      outputLocation: outputPath,
      inputProps: manifest.inputProps,
      browserExecutable,
      chromeMode,
      chromiumOptions,
    });
  } finally {
    await server.closeServer(true);
  }
};

const activeRenders = new Set<string>();
const DEFAULT_STALE_LOCK_MS = 30 * 60 * 1000;
const SAFE_RENDER_FAILURE = "视频渲染失败，请检查 Chrome、素材格式和本地磁盘空间后重试";

async function acquireFileLock(
  store: RenderStore,
  id: string,
  nowMs: () => number,
  staleLockMs: number,
) {
  const projectDirectory = store.privatePath(id);
  const lockPath = store.privatePath(id, "render.lock");
  await fs.mkdir(projectDirectory, { recursive: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const handle = await fs.open(lockPath, "wx");
      await handle.writeFile(JSON.stringify({ startedAt: nowMs(), pid: process.pid }));
      await handle.close();
      return async () => {
        await fs.rm(lockPath, { force: true });
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      let startedAt = Number.NaN;
      try {
        const metadata = JSON.parse(await fs.readFile(lockPath, "utf8")) as { startedAt?: unknown };
        startedAt = Number(metadata.startedAt);
      } catch {
        startedAt = (await fs.stat(lockPath)).mtimeMs;
      }
      if (attempt === 0 && Number.isFinite(startedAt) && nowMs() - startedAt > staleLockMs) {
        await fs.rm(lockPath, { force: true });
        continue;
      }
      throw new VideoRenderError("视频项目正在渲染，请稍后再试", 409);
    }
  }
  throw new VideoRenderError("视频项目正在渲染，请稍后再试", 409);
}

export async function renderVideoProject(
  unsafeId: string,
  options: RenderVideoProjectOptions = {},
) {
  const id = videoProjectIdSchema.parse(unsafeId);
  const store = options.store ?? videoProjectStore;
  const engine = options.engine ?? renderWithRemotion;
  const now = options.now ?? (() => new Date().toISOString());
  const nowMs = options.nowMs ?? Date.now;
  if (activeRenders.has(id)) {
    throw new VideoRenderError("视频项目正在渲染，请稍后再试", 409);
  }
  activeRenders.add(id);

  let releaseFileLock: (() => Promise<void>) | undefined;
  let temporaryOutput: string | undefined;
  try {
    releaseFileLock = await acquireFileLock(
      store,
      id,
      nowMs,
      options.staleLockMs ?? DEFAULT_STALE_LOCK_MS,
    );
    const project = await store.get(id);
    if (!project) throw new VideoRenderError("视频项目不存在", 404);
    await assertProjectAssets(project, store);
    const manifest = createVideoRenderManifest(project);
    const previousOutputFile = project.outputFile;
    const previousStatus = project.status;
    const outputDirectory = store.privatePath(id, "output");
    temporaryOutput = store.privatePath(id, "output", `render-${randomUUID()}.mp4`);
    const newOutputFile = `final-${randomUUID()}.mp4`;
    const finalOutput = store.privatePath(id, "output", newOutputFile);
    await fs.mkdir(outputDirectory, { recursive: true });
    await store.save({
      ...project,
      status: "rendering",
      outputFile: previousOutputFile,
      error: "",
      updatedAt: now(),
    });

    try {
      await engine({
        manifest,
        projectDirectory: store.privatePath(id),
        outputPath: temporaryOutput,
      });
      await assertFile(temporaryOutput, "渲染输出");
      await fs.rename(temporaryOutput, finalOutput);
      let saved: VideoProject;
      try {
        saved = await store.save({
          ...project,
          status: "rendered",
          outputFile: newOutputFile,
          error: "",
          updatedAt: now(),
        });
      } catch (error) {
        await fs.rm(finalOutput, { force: true }).catch(() => undefined);
        throw error;
      }
      if (previousOutputFile && previousOutputFile !== newOutputFile) {
        await fs.rm(store.privatePath(id, "output", previousOutputFile), { force: true })
          .catch((error) => console.error("清理旧视频文件失败", error));
      }
      return saved;
    } catch (error) {
      const known = error instanceof VideoRenderError;
      const message = known ? error.message : SAFE_RENDER_FAILURE;
      if (!known) console.error("视频渲染器异常", error);
      await store.save({
        ...project,
        status: previousOutputFile
          ? (previousStatus === "rendering" ? "rendered" : previousStatus)
          : "failed",
        outputFile: previousOutputFile,
        error: message,
        updatedAt: now(),
      });
      throw known ? error : new VideoRenderError(message, 500);
    }
  } finally {
    activeRenders.delete(id);
    if (temporaryOutput) {
      await fs.rm(temporaryOutput, { force: true }).catch(() => undefined);
    }
    if (releaseFileLock) {
      await releaseFileLock().catch((error) => console.error("释放视频渲染锁失败", error));
    }
  }
}
