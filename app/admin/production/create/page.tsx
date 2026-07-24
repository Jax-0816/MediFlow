import { Suspense } from "react";
import { ProductionCreateWorkflow } from "@/components/admin/workspaces/production/AIStudio";

export default function ProductionCreatePage(){
  return <Suspense fallback={<div className="admin-empty-state" role="status" aria-live="polite">正在打开 AI 创作室</div>}>
    <ProductionCreateWorkflow/>
  </Suspense>;
}
