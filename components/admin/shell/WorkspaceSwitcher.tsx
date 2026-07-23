"use client";

import Link from "next/link";
import { FolderOpen,PenTool,RadioTower,Send } from "lucide-react";
import { ADMIN_WORKSPACES,type WorkspaceId } from "@/lib/admin/workspace-registry";
import { saveLastWorkspace } from "@/lib/admin/workspace-memory";

const workspaceIcons:Record<WorkspaceId,React.ElementType>={
  intelligence:RadioTower,
  production:PenTool,
  publishing:Send,
  assets:FolderOpen,
};

export function WorkspaceSwitcher({pathname,onNavigate}:{pathname:string;onNavigate?:()=>void}){
  return <div className="workspace-switcher">
    <span>工作区</span>
    <nav aria-label="工作区">
      {ADMIN_WORKSPACES.map(workspace=>{
        const Icon=workspaceIcons[workspace.id];
        const active=pathname===workspace.route||pathname.startsWith(`${workspace.route}/`);
        return <Link
          key={workspace.id}
          href={workspace.route}
          aria-current={active?"page":undefined}
          className={active?"active":undefined}
          onClick={()=>{
            saveLastWorkspace(workspace.id);
            onNavigate?.();
          }}
        >
          <Icon size={17}/>
          <span>{workspace.label}</span>
        </Link>;
      })}
    </nav>
  </div>;
}
