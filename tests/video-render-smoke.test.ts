import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import type { VideoProject } from "@/lib/schemas";
import { resolveBrowserExecutable } from "@/lib/video/render-project";

const runSmoke = process.env.MEDIFLOW_RENDER_SMOKE === "1";

it.skipIf(!runSmoke)("bundles the real composition and renders a short low-resolution MP4", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mediflow-remotion-smoke-"));
  const images = path.join(root, "images");
  const output = path.join(root, "smoke.mp4");
  await fs.mkdir(images, { recursive: true });
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nYQAAAAASUVORK5CYII=",
    "base64",
  );
  await Promise.all(Array.from({ length: 6 }, (_, index) => (
    fs.writeFile(path.join(images, `scene-${index + 1}.png`), png)
  )));
  const now = "2026-07-30T08:00:00.000Z";
  const project: VideoProject = {
    id: "smoke-video",
    articleSlug: "smoke-article",
    articleTitle: "渲染测试文章",
    title: "渲染测试视频",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    fps: 30,
    status: "ready",
    styleDirection: "克制的电影感",
    scenes: Array.from({ length: 6 }, (_, index) => ({
      id: `scene-${index + 1}`,
      order: index + 1,
      caption: `第 ${index + 1} 幕`,
      narration: "",
      imagePrompt: `竖屏画面 ${index + 1}`,
      imageFile: `scene-${index + 1}.png`,
      durationFrames: 150,
      shotRecipe: "slow-push-in",
      motion: "push-in",
    })),
    narrationFile: "",
    bgmFile: "",
    outputFile: "",
    error: "",
    createdAt: now,
    updatedAt: now,
  };

  try {
    const [{ bundle }, { RenderInternals, renderMedia, selectComposition }] = await Promise.all([
      import("@remotion/bundler"),
      import("@remotion/renderer"),
    ]);
    const serveUrl = await bundle({
      entryPoint: path.join(process.cwd(), "video", "remotion", "index.ts"),
      publicDir: root,
    });
    const inputProps = { project };
    const browserExecutable = resolveBrowserExecutable() ?? undefined;
    const chromeMode = browserExecutable?.includes("chrome-headless-shell")
      ? "headless-shell" as const
      : browserExecutable
        ? "chrome-for-testing" as const
        : "headless-shell" as const;
    const server = await RenderInternals.prepareServer({
      webpackConfigOrServeUrl: serveUrl,
      port: 38_951,
      remotionRoot: process.cwd(),
      offthreadVideoThreads: 2,
      logLevel: "error",
      indent: false,
      offthreadVideoCacheSizeInBytes: null,
      binariesDirectory: null,
      forceIPv4: true,
      sampleRate: 48_000,
    });
    try {
      const localServeUrl = server.serveUrl.replace("://localhost:", "://127.0.0.1:");
      expect((await fetch(`${localServeUrl}/index.html`)).status).toBe(200);
      const chromiumOptions = {
        disableWebSecurity: true,
        enableMultiProcessOnLinux: false,
      };
      const composition = await selectComposition({
        serveUrl: localServeUrl,
        id: "MediFlowVideo",
        inputProps,
        browserExecutable,
        chromeMode,
        chromiumOptions,
      });
      await renderMedia({
        serveUrl: localServeUrl,
        composition: {
          ...composition,
          width: 180,
          height: 320,
          durationInFrames: 30,
        },
        codec: "h264",
        outputLocation: output,
        inputProps,
        browserExecutable,
        chromeMode,
        chromiumOptions,
      });
    } finally {
      await server.closeServer(true);
    }
    expect((await fs.stat(output)).size).toBeGreaterThan(0);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}, 120_000);
