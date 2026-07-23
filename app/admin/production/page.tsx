import Link from "next/link";
import { Plus } from "lucide-react";
import { EmptyState } from "@/components/admin/shared/EmptyState";
import { PageTitle } from "@/components/admin/shared/PageTitle";

export default function ProductionPage(){
  return <>
    <PageTitle
      eyebrow="PRODUCTION"
      title="内容生产"
      copy="把选题推进为可审核、可发布的内容资产。"
      action={<Link className="admin-primary" href="/admin/production/create"><Plus size={17}/>新建内容</Link>}
    />
    <EmptyState title="生产工作区正在迁移" copy="当前路由与共享工作台外壳已经就绪，内容流水线和创作模块将在后续任务中接入。"/>
  </>;
}
