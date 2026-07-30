import { VideoProjectEditor } from "@/components/admin/workspaces/production/VideoProduction";

export default async function VideoProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <VideoProjectEditor projectId={id} />;
}
