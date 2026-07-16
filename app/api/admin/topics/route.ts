import { requireAuth } from "@/lib/auth";
import { readJson, writeJson } from "@/lib/content";

export async function GET() {
  try {
    await requireAuth();
    return Response.json({ items: await readJson("topics.json", []) });
  } catch {
    return Response.json({ error: "登录已过期" }, { status: 401 });
  }
}

export async function PUT(req: Request) {
  try {
    await requireAuth();
    const { items } = await req.json();
    if (!Array.isArray(items)) throw new Error("推荐选题数据格式错误");
    await writeJson("topics.json", items);
    return Response.json({ items });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "保存失败" }, { status: 400 });
  }
}
