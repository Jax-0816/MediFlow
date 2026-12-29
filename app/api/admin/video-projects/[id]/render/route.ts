import { handleVideoRenderRequest } from "@/lib/video/render-response";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleVideoRenderRequest(id);
}
