"use client";

import { createContext,useCallback,useContext,useEffect,useMemo,useState } from "react";
import Link from "next/link";
import { ChevronRight,Loader2 } from "lucide-react";
import { jsonFetch } from "@/lib/admin/api-client";

type AuthStatus={authenticated:boolean};
type AuthContextValue={logout:()=>Promise<void>;loggingOut:boolean;logoutError:string};

const AuthContext=createContext<AuthContextValue|null>(null);

export function useAdminAuth(){
  const value=useContext(AuthContext);
  if(!value)throw new Error("useAdminAuth must be used inside AuthGate");
  return value;
}

export function AuthGate({children}:{children:React.ReactNode}){
  const [authenticated,setAuthenticated]=useState<boolean|null>(null);
  const [password,setPassword]=useState("");
  const [error,setError]=useState("");
  const [logoutError,setLogoutError]=useState("");
  const [loading,setLoading]=useState(false);
  const [loggingOut,setLoggingOut]=useState(false);

  const checkStatus=useCallback(async()=>{
    const status=await jsonFetch<AuthStatus>("/api/auth/status");
    setAuthenticated(status.authenticated);
  },[]);

  useEffect(()=>{
    // This effect hydrates the client from the authenticated local API.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    checkStatus().catch(()=>{
      setError("无法确认登录状态，请重新登录。");
      setAuthenticated(false);
    });
  },[checkStatus]);

  async function login(event:React.FormEvent){
    event.preventDefault();
    setLoading(true);
    setError("");
    try{
      await jsonFetch<{ok:boolean}>("/api/auth/login",{
        method:"POST",
        headers:{"content-type":"application/json"},
        body:JSON.stringify({password}),
      });
      await checkStatus();
    }catch(cause){
      setError(cause instanceof Error?cause.message:"登录失败");
    }finally{
      setLoading(false);
    }
  }

  const logout=useCallback(async()=>{
    setLoggingOut(true);
    setLogoutError("");
    try{
      await jsonFetch<{ok:boolean}>("/api/auth/logout",{method:"POST"});
      setPassword("");
      setError("");
      setAuthenticated(false);
    }catch(cause){
      setLogoutError(cause instanceof Error?cause.message:"退出登录失败");
    }finally{
      setLoggingOut(false);
    }
  },[]);

  const context=useMemo(()=>({logout,loggingOut,logoutError}),[logout,loggingOut,logoutError]);

  if(authenticated===null){
    return <div className="admin-loading" role="status" aria-live="polite"><Loader2 className="spin"/> 正在打开工作台</div>;
  }

  if(!authenticated){
    return <main className="login-screen">
      <div className="login-panel">
        <Link className="brand" href="/"><i/>MediFlow</Link>
        <span className="kicker">PRIVATE EDITORIAL OS</span>
        <h1>欢迎回到<br/>创作现场。</h1>
        <p>内容、Skill 与增长实验，都在一个可追溯的工作流里。</p>
        <form onSubmit={login}>
          <label htmlFor="admin-password">管理口令</label>
          <input id="admin-password" type="password" value={password} onChange={event=>setPassword(event.target.value)} placeholder="输入 .env.local 中的口令" autoFocus/>
          <button disabled={loading}>{loading?<Loader2 className="spin" size={17}/>:<ChevronRight size={17}/>}进入工作台</button>
          {error&&<small role="alert">{error}</small>}
        </form>
        <Link href="/">← 返回公开站</Link>
      </div>
      <div className="login-art" aria-hidden="true">
        <div className="orbit one"/>
        <div className="orbit two"/>
        <strong>IDEA<br/>TO<br/>IMPACT</strong>
        <span>01 — 04</span>
      </div>
    </main>;
  }

  return <AuthContext.Provider value={context}>{children}</AuthContext.Provider>;
}
