import { Suspense } from "react";
import { ProductionHome } from "@/components/admin/workspaces/production/ProductionHome";

export default function ProductionPage(){
  return <Suspense fallback={<div>正在读取内容生产…</div>}><ProductionHome/></Suspense>;
}
