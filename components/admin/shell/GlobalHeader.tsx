import Link from "next/link";
import { Home,Menu,Settings } from "lucide-react";
import { ADMIN_WORKSPACES } from "@/lib/admin/workspace-registry";

function currentLabel(pathname:string){
  if(pathname==="/admin/settings")return "系统设置";
  if(pathname.startsWith("/admin/production/create"))return "新建内容";
  return ADMIN_WORKSPACES.find(workspace=>pathname===workspace.route||pathname.startsWith(`${workspace.route}/`))?.label??"创作工作台";
}

export function GlobalHeader({pathname,onOpenMenu}:{pathname:string;onOpenMenu:()=>void}){
  return <header>
    <button className="menu" type="button" onClick={onOpenMenu} aria-label="打开工作区导航"><Menu/></button>
    <div><span>编辑工作台 /</span><b>{currentLabel(pathname)}</b></div>
    <nav className="admin-global-links" aria-label="全局导航">
      <Link href="/admin/settings" aria-current={pathname==="/admin/settings"?"page":undefined}><Settings size={16}/>设置</Link>
      <Link href="/" target="_blank"><Home size={16}/>查看公开站</Link>
    </nav>
  </header>;
}
