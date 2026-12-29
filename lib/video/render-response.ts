import { requireAuth } from "../auth";
import {
  renderVideoProject,
  VideoRenderError,
} from "./render-project";

type RenderResponseDependencies = {
  authenticate?: () => Promise<void>;
  render?: typeof renderVideoProject;
};

export async function handleVideoRenderRequest(
  id: string,
  dependencies: RenderResponseDependencies = {},
) {
  try {
    await (dependencies.authenticate ?? requireAuth)();
  } catch {
    return Response.json({ error: "登录已过期" }, { status: 401 });
  }

  try {
    const render = dependencies.render ?? renderVideoProject;
    return Response.json({ item: await render(id) });
  } catch (error) {
    if (error instanceof VideoRenderError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("视频渲染请求失败", error);
    return Response.json({
      error: "视频渲染失败，请检查本地渲染环境后重试",
    }, { status: 500 });
  }
}
