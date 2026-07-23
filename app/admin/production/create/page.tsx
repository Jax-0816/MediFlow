import { EmptyState } from "@/components/admin/shared/EmptyState";
import { PageTitle } from "@/components/admin/shared/PageTitle";

export default function ProductionCreatePage(){
  return <>
    <PageTitle eyebrow="PRODUCTION / CREATE" title="新建内容" copy="从选题或空白内容开始新的生产流程。"/>
    <EmptyState title="内容创建流程正在迁移" copy="这个可直接访问的入口已经就绪，AI 创作流程将在后续任务中接入。"/>
  </>;
}
