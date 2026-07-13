import path from "node:path";

export function safeJoin(root: string, ...segments: string[]) {
  const resolvedRoot = path.resolve(root);
  const target = path.resolve(root, ...segments);
  if (target !== resolvedRoot && !target.startsWith(`${resolvedRoot}${path.sep}`)) throw new Error("非法文件路径");
  return target;
}

export function slugify(input: string) {
  return input.trim().toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

export function isPublished(status: string, publishedAt?: string, now = new Date()) {
  return status === "published" && !!publishedAt && new Date(publishedAt).getTime() <= now.getTime();
}
