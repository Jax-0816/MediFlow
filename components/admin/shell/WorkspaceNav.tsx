"use client";

import Link from "next/link";
import { Clapperboard, FilePlus2, LayoutDashboard, Scissors, Newspaper } from "lucide-react";
import { ADMIN_WORKSPACES,type WorkspaceId } from "@/lib/admin/workspace-registry";

type NavItem={href:string;label:string;icon:React.ElementType};

const workspaceNavigation:Record<WorkspaceId,readonly NavItem[]>={
  intelligence:[{href:"/admin/intelligence",label:"情报中心",icon:LayoutDashboard},{href:"/admin/intelligence/daily-topics",label:"每日选题",icon:Newspaper}],
  production:[
    {href:"/admin/production",label:"内容生产",icon:LayoutDashboard},
    {href:"/admin/production/create",label:"新建内容",icon:FilePlus2},
    {href:"/admin/production/video",label:"视频生产",icon:Clapperboard},
    {href:"/admin/production/cut",label:"剪辑台",icon:Scissors},
  ],
  publishing:[{href:"/admin/publishing",label:"发布运营",icon:LayoutDashboard}],
  assets:[{href:"/admin/assets",label:"资产中心",icon:LayoutDashboard}],
};

export function WorkspaceNav({pathname,onNavigate}:{pathname:string;onNavigate?:()=>void}){
  const workspace=ADMIN_WORKSPACES.find(item=>pathname===item.route||pathname.startsWith(`${item.route}/`));
  if(!workspace)return null;

  return <div className="workspace-nav">
    <span>{workspace.eyebrow}</span>
    <nav aria-label={`${workspace.label}导航`}>
      {workspaceNavigation[workspace.id].map(item=>{
        const Icon=item.icon;
        const active=pathname===item.href||(item.href!==workspace.route&&pathname.startsWith(`${item.href}/`));
        return <Link key={item.href} href={item.href} className={active?"active":undefined} aria-current={active?"page":undefined} onClick={onNavigate}>
          <Icon size={16}/>{item.label}
        </Link>;
      })}
    </nav>
  </div>;
}
