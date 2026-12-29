import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { requireAuth } from "../auth";
import { videoProjectIdSchema } from "../schemas";
import { openCutPackagePath } from "./opencut";
import { videoProjectStore } from "./project-store";

type OpenCutStore = Pick<typeof videoProjectStore, "get" | "opencutPath">;

export async function serveOpenCutPackage(
  unsafeId: string,
  request: Request,
  dependencies: { authenticate?: () => Promise<void>; store?: OpenCutStore } = {},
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
    if (!project?.opencutPackage) {
      return Response.json({ error: "尚未导出 OpenCut 项目包" }, { status: 404 });
    }
    const packagePath = openCutPackagePath(id, project.opencutPackage.fileName, store);
    const stat = await fs.stat(packagePath);
    const headers = new Headers({
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${project.opencutPackage.fileName}"`,
      "content-length": String(stat.size),
      "cache-control": "private, no-store",
    });
    const stream = createReadStream(packagePath);
    return new Response(Readable.toWeb(stream) as ReadableStream, { status: 200, headers });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return Response.json({ error: "OpenCut 项目包不存在，请重新导出" }, { status: 404 });
    }
    console.error("读取 OpenCut 项目包失败", error);
    return Response.json({ error: "读取 OpenCut 项目包失败，请稍后重试" }, { status: 500 });
  }
}
