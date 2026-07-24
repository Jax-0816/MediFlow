"use client";

import { useEffect,useState } from "react";
import Link from "next/link";
import { GitBranch,Loader2,LogOut,X } from "lucide-react";
import { usePathname } from "next/navigation";
import { jsonFetch } from "@/lib/admin/api-client";
import { resolveWorkspaceIdFromPathname,saveLastWorkspace } from "@/lib/admin/workspace-memory";
import { useAdminAuth } from "./AuthGate";
import { GlobalHeader } from "./GlobalHeader";
import { WorkspaceNav } from "./WorkspaceNav";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

type GitStatus={dirty:boolean;count:number;checkedAt:string;error?:string};

export function AdminShell({children}:{children:React.ReactNode}){
  const pathname=usePathname();
  const {logout,loggingOut,logoutError}=useAdminAuth();
  const [mobileOpen,setMobileOpen]=useState(false);
  const [gitStatus,setGitStatus]=useState<GitStatus|null>(null);
  const [gitError,setGitError]=useState("");

  useEffect(()=>{
    const workspaceId=resolveWorkspaceIdFromPathname(pathname);
    if(workspaceId)saveLastWorkspace(workspaceId);
  },[pathname]);

  useEffect(()=>{
    let active=true;
    jsonFetch<GitStatus>("/api/admin/git")
      .then(status=>{if(active)setGitStatus(status)})
      .catch(cause=>{if(active)setGitError(cause instanceof Error?cause.message:"Git 状态读取失败")});
    return()=>{active=false};
  },[]);

  const closeNavigation=()=>setMobileOpen(false);

  return <div className="admin-shell">
    <aside className={mobileOpen?"open":undefined}>
      <div className="admin-brand">
        <Link className="brand" href="/"><i/>MediFlow</Link>
        <button type="button" onClick={closeNavigation} aria-label="关闭工作区导航"><X/></button>
      </div>
      <WorkspaceSwitcher pathname={pathname} onNavigate={closeNavigation}/>
      <WorkspaceNav pathname={pathname} onNavigate={closeNavigation}/>
      <div className="git-card" aria-live="polite">
        <div><GitBranch size={16}/><b>Git 同步</b></div>
        {!gitStatus&&!gitError&&<p><Loader2 className="spin" size={13}/> 正在检查</p>}
        {gitError&&<><p>{gitError}</p><span className="warn">状态未知</span></>}
        {gitStatus&&<><p>{gitStatus.dirty?`有 ${gitStatus.count} 项改动待提交`:"已同步"}</p><span className={gitStatus.dirty?"warn":"ok"}>{gitStatus.dirty?"需要同步":"已同步"}</span></>}
      </div>
      <button className="logout" type="button" onClick={logout} disabled={loggingOut}>
        {loggingOut?<Loader2 className="spin" size={16}/>:<LogOut size={16}/>}
        {loggingOut?"正在退出":"退出登录"}
      </button>
      {logoutError&&<small className="admin-logout-error" role="alert">{logoutError}</small>}
    </aside>
    <main className="admin-main">
      <GlobalHeader pathname={pathname} onOpenMenu={()=>setMobileOpen(true)}/>
      <div className="workspace">{children}</div>
    </main>
  </div>;
}
