import { EmptyState } from "@/components/admin/shared/EmptyState";
import { PageTitle } from "@/components/admin/shared/PageTitle";

export default function PublishingPage(){
  return <>
    <PageTitle eyebrow="PUBLISHING" title="发布运营" copy="安排发布节奏，跟进各平台的内容状态。"/>
    <EmptyState title="发布工作区正在迁移" copy="当前路由与共享工作台外壳已经就绪，发布日历将在后续任务中接入。"/>
  </>;
}
