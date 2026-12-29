"use client";

import { useEffect,useState } from "react";
import {
  Check,
  ChevronRight,
  Clock3,
  GitBranch,
  Loader2,
  Settings,
  Sparkles,
  Terminal,
} from "lucide-react";
import { LoadErrorState,LoadingState } from "@/components/admin/shared/AsyncState";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import { jsonFetch } from "@/lib/admin/api-client";

type GitStatus={dirty:boolean;count:number;syncableCount?:number;generatedCount?:number;totalCount?:number;checkedAt:string;error?:string};
type SystemStatus={
  adminPasswordConfigured:boolean;
  sessionSecretConfigured:boolean;
  aiKeyConfigured:boolean;
  aiBaseUrlConfigured:boolean;
  aiModel:string;
  adminEnabled:boolean;
  siteUrlConfigured:boolean;
  trendSourcesConfigured:boolean;
  optionalSearchConfigured:boolean;
};

function healthText(ok:boolean){
  return ok?"已配置":"未配置";
}

function statusTime(value:string){
  return value?new Date(value).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}):"刚刚";
}

function ConfigBadge({ok}:{ok:boolean}){
  return <span className={`config-badge ${ok?"ready":"warn"}`}>{healthText(ok)}</span>;
}

function StatusBanner({gitStatus}:{gitStatus:GitStatus}){
  const [opening,setOpening]=useState(false);
  const [message,setMessage]=useState("");
  const generatedCount=gitStatus.generatedCount ?? 0;
  const hasGeneratedOnly=!gitStatus.dirty&&generatedCount>0;

  async function openDesktop(){
    setOpening(true);
    setMessage("");
    try{
      await jsonFetch("/api/admin/github-desktop",{method:"POST"});
      setMessage("已发送打开请求，请在 GitHub Desktop 中确认改动。");
    }catch(cause){
      setMessage(cause instanceof Error?cause.message:"无法打开 GitHub Desktop");
    }finally{
      setOpening(false);
    }
  }

  return <section className={`settings-banner ${gitStatus.error||gitStatus.dirty?"warn":"ready"}`}>
    <div>
      <GitBranch/>
      <span>同步状态</span>
      <h2>{gitStatus.error?"无法确认 Git 状态":gitStatus.dirty?`有 ${gitStatus.count} 项本地改动，换电脑前需要提交并 push`:hasGeneratedOnly?`本地代码无改动，另有 ${generatedCount} 项本地生成内容`:"本地工作区无待提交改动"}</h2>
      <p>{gitStatus.error?"ZIP 下载不包含 Git 记录，或本机 Git 不可用。仍可正常创作；如需 Git 同步，请使用克隆方式。":gitStatus.dirty?"先在 GitHub Desktop 查看差异并提交，再 push 到私有仓库。":hasGeneratedOnly?"这些是趋势、草稿、视频项目或图谱输出，可按需保留在本机；换电脑前只提交需要同步的内容。":"新电脑开始前请先 pull 最新仓库；换电脑前也建议确认本机没有待 push 内容。"}</p>
      {message&&<small role="status">{message}</small>}
    </div>
    <button onClick={openDesktop} disabled={opening||!!gitStatus.error}>
      {opening?<Loader2 className="spin" size={15}/>:<GitBranch size={15}/>}
      {opening?"正在打开…":gitStatus.dirty?"打开 GitHub Desktop 提交":"查看 GitHub Desktop"}
    </button>
  </section>;
}

function ConfigHealthGrid({systemStatus}:{systemStatus:SystemStatus}){
  const localItems=[
    ["ADMIN_PASSWORD",systemStatus.adminPasswordConfigured,"管理后台口令"],
    ["SESSION_SECRET",systemStatus.sessionSecretConfigured,"登录会话保护"],
    ["AI_API_KEY",systemStatus.aiKeyConfigured,"AI 调用密钥"],
  ] as const;
  const aiItems=[
    ["AI_API_BASE_URL",systemStatus.aiBaseUrlConfigured,"OpenAI 兼容接口"],
    ["AI_MODEL",Boolean(systemStatus.aiModel),systemStatus.aiModel||"未选择模型"],
    ["TREND_SOURCES",systemStatus.trendSourcesConfigured,"热点基础采集"],
    ["TAVILY / PRODUCT_HUNT",systemStatus.optionalSearchConfigured,"可选增强采集"],
  ] as const;

  return <div className="settings-grid">
    <section className="admin-card config-card">
      <div className="settings-card-head"><div><Settings size={17}/><h2>本机密钥</h2></div><span>只读状态</span></div>
      <div className="config-list">
        {localItems.map(([name,ok,copy])=><div key={name}>
          <div><b>{name}</b><small>{copy}</small></div><ConfigBadge ok={ok}/>
        </div>)}
      </div>
      <p>密钥只保存在本机环境变量中，页面不读取也不展示任何原文。</p>
    </section>
    <section className="admin-card config-card">
      <div className="settings-card-head">
        <div><Sparkles size={17}/><h2>AI 服务</h2></div>
        <span>{systemStatus.adminEnabled?"后台已启用":"后台未启用"}</span>
      </div>
      <div className="config-list">
        {aiItems.map(([name,ok,copy])=><div key={name}>
          <div><b>{name}</b><small>{copy}</small></div><ConfigBadge ok={ok}/>
        </div>)}
      </div>
      <p>{systemStatus.siteUrlConfigured?"公开站点地址已配置，可用于 RSS、分享与跨设备访问。":"建议配置 NEXT_PUBLIC_SITE_URL，避免公开站链接回落到 localhost。"}</p>
    </section>
  </div>;
}

function SyncChecklist({gitStatus}:{gitStatus:GitStatus}){
  if(gitStatus.error)return <p className="stage-tip">创作进度保留在本机。Git 状态不可用时，请勿依据此页判断内容是否已上传。</p>;
  const generatedCount=gitStatus.generatedCount ?? 0;
  const steps=[
    ["保存并确认内容","所有文章、Skill、素材先在工作台内确认。","done",Check],
    ["在 GitHub Desktop 查看并提交改动",gitStatus.dirty?`当前有 ${gitStatus.count} 项功能改动等待提交。`:generatedCount>0?`暂无功能改动需要提交，另有 ${generatedCount} 项本地生成内容。`:"暂无本地改动需要提交。",gitStatus.dirty?"current":"done",GitBranch],
    ["换电脑前 push 到私有 GitHub 仓库","把本机内容资产 push 到远端仓库。","next",ChevronRight],
    ["新电脑开始前 pull 后运行 npm install","换设备时先 pull 最新仓库，再安装依赖。","next",Terminal],
  ] as const;

  return <section className="admin-card sync-card">
    <div className="settings-card-head">
      <div><Clock3 size={17}/><h2>跨设备清单</h2></div>
      <span>最后检查 {statusTime(gitStatus.checkedAt)}</span>
    </div>
    <ol>
      {steps.map(([title,copy,state,Icon])=><li className={state} key={title}>
        <Icon size={16}/><div><b>{title}</b><small>{copy}</small></div>
      </li>)}
    </ol>
  </section>;
}

export function SettingsWorkspace(){
  const [gitStatus,setGitStatus]=useState<GitStatus|null>(null);
  const [systemStatus,setSystemStatus]=useState<SystemStatus|null>(null);
  const [initialState,setInitialState]=useState<"loading"|"ready"|"error">("loading");
  const [initialError,setInitialError]=useState("");

  async function loadWorkspace(){
    setInitialState("loading");
    setInitialError("");
    try{
      const [gitResponse,systemResponse]=await Promise.all([
        jsonFetch<GitStatus>("/api/admin/git"),
        jsonFetch<SystemStatus>("/api/admin/system"),
      ]);
      setGitStatus(gitResponse);
      setSystemStatus(systemResponse);
      setInitialState("ready");
    }catch(cause){
      setInitialError(cause instanceof Error?cause.message:"系统设置加载失败");
      setInitialState("error");
    }
  }

  useEffect(()=>{
    // This effect reads status only; secrets are never returned to the client.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadWorkspace();
  },[]);

  if(initialState==="loading")return <LoadingState label="正在读取系统状态"/>;
  if(initialState==="error")return <LoadErrorState message={initialError} onRetry={()=>{void loadWorkspace()}}/>;
  if(!gitStatus||!systemStatus)return null;

  return <>
    <PageTitle eyebrow="SYSTEM HEALTH" title="系统状态" copy="本机配置、安全同步、跨设备接力一屏确认。"/>
    <StatusBanner gitStatus={gitStatus}/>
    <ConfigHealthGrid systemStatus={systemStatus}/>
    <SyncChecklist gitStatus={gitStatus}/>
  </>;
}
