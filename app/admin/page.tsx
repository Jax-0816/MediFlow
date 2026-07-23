"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { getWorkspace } from "@/lib/admin/workspace-registry";
import { readLastWorkspace } from "@/lib/admin/workspace-memory";

export default function AdminEntry(){
  const router=useRouter();

  useEffect(()=>{
    const workspaceId=readLastWorkspace();
    router.replace(getWorkspace(workspaceId).route);
  },[router]);

  return <div className="admin-route-loading" role="status" aria-live="polite">
    <Loader2 className="spin"/>
    <span>正在打开上次使用的工作区</span>
  </div>;
}
