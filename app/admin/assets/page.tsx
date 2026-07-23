import { EmptyState } from "@/components/admin/shared/EmptyState";
import { PageTitle } from "@/components/admin/shared/PageTitle";

export default function AssetsPage(){
  return <>
    <PageTitle eyebrow="ASSETS" title="资产中心" copy="管理素材与 Skill 等可复用的仓库资产。"/>
    <EmptyState title="资产工作区正在迁移" copy="当前路由与共享工作台外壳已经就绪，素材和 Skill 管理将在后续任务中接入。"/>
  </>;
}
