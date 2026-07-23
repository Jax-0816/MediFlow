import { EmptyState } from "@/components/admin/shared/EmptyState";
import { PageTitle } from "@/components/admin/shared/PageTitle";

export default function SettingsPage(){
  return <>
    <PageTitle eyebrow="SYSTEM HEALTH" title="系统设置" copy="本机配置、安全同步、跨设备接力一屏确认。"/>
    <EmptyState title="设置模块正在迁移" copy="全局设置入口已经就绪，现有系统状态面板将在后续任务中接入。"/>
  </>;
}
