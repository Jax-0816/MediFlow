import { serveVideoOutput } from "@/lib/video/output-response";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return serveVideoOutput(request, id);
}
