import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { requireAuth } from "../auth";
import { videoProjectIdSchema } from "../schemas";
import { videoProjectStore } from "./project-store";

type OutputStore = Pick<typeof videoProjectStore, "get" | "privatePath">;

type OutputDependencies = {
  authenticate?: () => Promise<void>;
  store?: OutputStore;
};

export async function serveVideoOutput(
  request: Request,
  unsafeId: string,
  dependencies: OutputDependencies = {},
) {
  const authenticate = dependencies.authenticate ?? requireAuth;
  const store = dependencies.store ?? videoProjectStore;
  try {
    await authenticate();
  } catch {
    return Response.json({ error: "登录已过期" }, { status: 401 });
  }

  try {
    const id = videoProjectIdSchema.parse(unsafeId);
    const project = await store.get(id);
    const fileName = project?.finalCut?.fileName ?? project?.outputFile;
    const directory = project?.finalCut?.fileName ? "final-output" : "output";
    if (!project || !fileName) {
      return Response.json({ error: "尚无可下载的视频" }, { status: 404 });
    }
    const outputPath = store.privatePath(id, directory, fileName);
    const stat = await fs.stat(outputPath);
    const headers = new Headers({
      "content-type": "video/mp4",
      "content-disposition": `attachment; filename="${project.id}.mp4"`,
      "cache-control": "private, no-store",
      "accept-ranges": "bytes",
    });
    const range = request.headers.get("range");
    let start = 0;
    let end = stat.size - 1;
    let status = 200;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/u.exec(range.trim());
      if (!match || (!match[1] && !match[2])) {
        headers.set("content-range", `bytes */${stat.size}`);
        return new Response(null, { status: 416, headers });
      }
      if (!match[1]) {
        const suffix = Number(match[2]);
        start = Math.max(0, stat.size - suffix);
      } else {
        start = Number(match[1]);
      }
      end = match[2] && match[1] ? Number(match[2]) : stat.size - 1;
      if (start >= stat.size || start > end || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) {
        headers.set("content-range", `bytes */${stat.size}`);
        return new Response(null, { status: 416, headers });
      }
      end = Math.min(end, stat.size - 1);
      status = 206;
      headers.set("content-range", `bytes ${start}-${end}/${stat.size}`);
    }
    headers.set("content-length", String(end - start + 1));
    const stream = createReadStream(outputPath, { start, end });
    return new Response(Readable.toWeb(stream) as ReadableStream, { status, headers });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return Response.json({ error: "视频文件不存在，请重新渲染" }, { status: 404 });
    }
    console.error("读取视频文件失败", error);
    return Response.json({ error: "读取视频失败，请稍后重试" }, { status: 500 });
  }
}
