import { EmptyState } from "@/components/admin/shared/EmptyState";
import { PageTitle } from "@/components/admin/shared/PageTitle";

export default function IntelligencePage(){
  return <>
    <PageTitle eyebrow="INTELLIGENCE" title="智能情报" copy="收集趋势信号，筛选值得进入生产的选题。"/>
    <EmptyState title="情报工作区正在迁移" copy="当前路由与共享工作台外壳已经就绪，趋势情报模块将在后续任务中接入。"/>
  </>;
}
