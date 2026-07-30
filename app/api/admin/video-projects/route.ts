import { listArticles } from "@/lib/content";
import { requireAuth } from "@/lib/auth";
import { buildInitialVideoProject, VideoApiError, videoApiFailure } from "@/lib/video/api";
import { videoProjectStore } from "@/lib/video/project-store";

export async function GET() {
  try {
    await requireAuth();
    return Response.json({ items: await videoProjectStore.list() });
  } catch (error) {
    return videoApiFailure(error, "视频项目读取失败");
  }
}

export async function POST(request: Request) {
  try {
    await requireAuth();
    const body = await request.json() as { articleSlug?: unknown; title?: unknown };
    if (typeof body.articleSlug !== "string") throw new VideoApiError("请选择源文章");
    const article = (await listArticles(true)).find((item) => item.slug === body.articleSlug);
    if (!article) throw new VideoApiError("源文章不存在或已删除", 404);
    const item = await videoProjectStore.save(buildInitialVideoProject(article, body.title));
    return Response.json({ item }, { status: 201 });
  } catch (error) {
    return videoApiFailure(error, "视频项目创建失败");
  }
}
