"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Bookmark, Check, Copy, FilePenLine, Loader2, RefreshCw, Search, X } from "lucide-react";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import { LoadingState } from "@/components/admin/shared/AsyncState";
import { jsonFetch } from "@/lib/admin/api-client";
import { categories, type DailyHandoff, type DailyItem, type IssueState, type SavedEntry } from "@/lib/daily-topics/schema";
import { scriptFor } from "@/lib/daily-topics/creation";
import styles from "./daily-topics.module.css";

const api="/api/admin/daily-topics";
const empty:IssueState={issue:null,fetchedAt:null,checkedAt:null,error:null};
const dateLabel=(value:string)=>new Intl.DateTimeFormat("zh-CN",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Asia/Shanghai"}).format(new Date(value));

export function DailyTopics(){
  const [state,setState]=useState<IssueState>(empty);
  const [entries,setEntries]=useState<SavedEntry[]>([]);
  const [loading,setLoading]=useState(true);
  const [refreshing,setRefreshing]=useState(false);
  const [error,setError]=useState("");
  const [view,setView]=useState<"today"|"favorites"|"drafts">("today");
  const [category,setCategory]=useState("全部");
  const [query,setQuery]=useState("");
  const [selected,setSelected]=useState<DailyItem|null>(null);
  const [opening,setOpening]=useState(false);

  const refresh=useCallback(async()=>{
    setRefreshing(true);
    try{setState(await jsonFetch<IssueState>(`${api}/refresh`,{method:"POST"}));}
    catch(cause){setError(cause instanceof Error?cause.message:"更新失败，已有内容已保留");}
    finally{setRefreshing(false);}
  },[]);
  const load=useCallback(async(forceRefresh=false)=>{
    setLoading(true);setError("");
    try{
      const [current,library]=await Promise.allSettled([jsonFetch<IssueState>(api),jsonFetch<{entries:SavedEntry[]}>(`${api}/library`)]);
      const failures:string[]=[];
      if(current.status==="fulfilled")setState(current.value);else failures.push(current.reason instanceof Error?current.reason.message:"当期加载失败");
      if(library.status==="fulfilled")setEntries(library.value.entries);else failures.push(library.reason instanceof Error?library.reason.message:"用户资料加载失败");
      setError(failures.join("；"));
      if(forceRefresh||(current.status==="fulfilled"&&(!current.value.checkedAt||Date.now()-Date.parse(current.value.checkedAt)>3600000)))void refresh();
    }catch(cause){setError(cause instanceof Error?cause.message:"选题加载失败");}
    finally{setLoading(false);}
  },[refresh]);
  useEffect(()=>{const timer=setTimeout(()=>void load(),0);return()=>clearTimeout(timer);},[load]);
  const favorites=entries.filter(entry=>entry.favorite);
  const drafts=entries.filter(entry=>entry.scriptDraft!==null||entry.handoffId);
  const list=view==="today"?state.issue?.items??[]:(view==="favorites"?favorites:drafts).slice().reverse().map(entry=>entry.itemSnapshot);
  const filtered=list.filter(item=>(category==="全部"||item.category===category)&&`${item.title} ${item.source} ${item.category} ${item.fact}`.toLowerCase().includes(query.trim().toLowerCase()));
  async function open(item:DailyItem){
    setOpening(true);setError("");
    try{
      const {entry}=await jsonFetch<{entry:SavedEntry}>(`${api}/open`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({itemId:item.id,issueId:state.issue?.issueId??"saved",itemSnapshot:item})});
      saved(entry);setSelected(entry.itemSnapshot);
    }catch(cause){setError(cause instanceof Error?cause.message:"资料读取失败，请重试");}
    finally{setOpening(false);}
  }
  function saved(entry:SavedEntry){setEntries(previous=>[...previous.filter(e=>e.itemSnapshot.id!==entry.itemSnapshot.id),entry]);}
  function switchView(next:typeof view){setView(next);setCategory("全部");setQuery("");}

  return <div className={styles.root}>
    <PageTitle eyebrow="DAILY EDITORIAL PICKS" title="每日选题" copy="从值得关注的一件事，开始今天的创作。" action={
      <button className={styles.refresh} disabled={refreshing||loading} onClick={()=>void refresh()}><RefreshCw size={16} className={refreshing?"spin":""}/>{refreshing?"正在更新":"更新选题"}</button>
    }/>
    <div className={styles.issueLine}>
      <span><i/>{state.issue?`本期 ${state.issue.items.length} 条 · ${dateLabel(state.issue.updatedAt)} 更新（北京时间）`:"等待本期选题"}</span>
      <a href="https://jax-0816.github.io/shizhi/" target="_blank" rel="noopener noreferrer">来自拾知 <ArrowUpRight size={14}/></a>
    </div>
    {(error||state.error)&&<div className={styles.notice} role="alert"><span>{error||state.error}。{state.issue?"当前展示上次成功获取的选题。":"暂未取得选题，仍可查看已保存内容。"}</span><button onClick={()=>void load(true)} disabled={loading||refreshing}>重试</button></div>}
    {!!state.issue?.missing.length&&<p className={styles.partial}>本期部分来源暂未更新：{state.issue.missing.join("、")}。其余选题可正常使用。</p>}
    <div className={styles.toolbar}>
      <div className={styles.views} aria-label="选题视图">
        <button aria-pressed={view==="today"} onClick={()=>switchView("today")}>当日选题</button>
        <button aria-pressed={view==="favorites"} onClick={()=>switchView("favorites")}><Bookmark size={15}/>我的收藏 <span>{favorites.length}</span></button>
        <button aria-pressed={view==="drafts"} onClick={()=>switchView("drafts")}><FilePenLine size={15}/>草稿与创作 <span>{drafts.length}</span></button>
      </div>
      <label className={styles.search}><Search size={16}/><input aria-label="搜索选题" placeholder="搜索选题、来源…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
    </div>
    <div className={styles.categories} aria-label="选题分类">{["全部",...categories].map(value=><button key={value} aria-pressed={category===value} onClick={()=>setCategory(value)}>{value}</button>)}</div>
    {loading?<LoadingState label="正在读取每日选题"/>:<>
      {view==="today"&&!query&&category==="全部"&&!!state.issue&&<section aria-label="今日 TOP 3" className={styles.featured}>
        <div className={styles.sectionHeading}><h2>今日值得展开</h2><span>TOP 3 · 拾知精选</span></div>
        <div className={styles.picks}>{state.issue.items.slice(0,3).map((item,index)=><button className={styles.pick} key={item.id} disabled={opening} onClick={()=>void open(item)}>
          <div className={styles.pickMeta}><span>{item.category}</span><b>0{index+1}</b></div>
          <h3>{item.title}</h3><p>{item.why}</p><div className={styles.pickFooter}><span>{item.source}</span><ArrowUpRight size={19}/></div>
        </button>)}</div>
      </section>}
      <section aria-label="选题列表">
        <div className={styles.sectionHeading}><h2>{view==="today"?"全部选题":view==="favorites"?"我的收藏":"草稿与创作资料"}</h2><span>{opening?"正在打开资料…":`${filtered.length} 条`}</span></div>
        {filtered.length?<div className={styles.list}>{filtered.map(item=>{
          const entry=entries.find(entry=>entry.itemSnapshot.id===item.id);
          return <button className={styles.row} key={item.id} disabled={opening} onClick={()=>void open(item)}>
            <span className={styles.category}>{item.category}</span><span className={styles.rowTitle}>{item.title}<small>{item.source} · {item.date||"常青知识"}</small></span>
            <span className={styles.rowState}>{entry?.favorite&&<Bookmark size={16} aria-label="已收藏"/>}{entry?.scriptDraft!==null&&entry?.scriptDraft!==undefined&&<FilePenLine size={16} aria-label="已有草稿"/>}<ArrowUpRight size={18}/></span>
          </button>;
        })}</div>:<div className={styles.empty}><Bookmark size={26}/><h3>{query||category!=="全部"?"没有匹配的选题":view==="favorites"?"把值得继续写的题目留在这里":view==="drafts"?"从一条选题开始写口播稿":"本期选题尚未就绪"}</h3><p>{query||category!=="全部"?"换个关键词或分类试试。":view==="today"?"点击更新选题重试，已有收藏与稿件仍会保留。":"打开选题详情，收藏或保存口播草稿后即可在这里继续。"}</p></div>}
      </section>
    </>}
    {selected&&<TopicDetail key={selected.id} item={selected} entry={entries.find(entry=>entry.itemSnapshot.id===selected.id)} onSaved={saved} onClose={()=>setSelected(null)}/>}
  </div>;
}

function TopicDetail({item,entry,onSaved,onClose}:{item:DailyItem;entry?:SavedEntry;onSaved:(entry:SavedEntry)=>void;onClose:()=>void}){
  const router=useRouter();
  const dialog=useRef<HTMLDialogElement>(null);
  const [current,setCurrent]=useState(entry);
  const [draft,setDraft]=useState<string|null>(entry?.scriptDraft??null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [copied,setCopied]=useState(false);
  const dirty=draft!==(current?.scriptDraft??null);
  useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
  useEffect(()=>{
    if(!dirty)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);
  function close(){if(!busy&&(!dirty||window.confirm("口播稿尚未保存，确定放弃本次修改？")))onClose();}
  async function persist(favorite=current?.favorite??false,favoriteOnly=false){
    const {entry:next}=await jsonFetch<{entry:SavedEntry}>(`${api}/library`,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({itemId:item.id,expectedRevision:current?.revision??0,favorite,...(favoriteOnly?{}:{scriptDraft:draft})})});
    setCurrent(next);onSaved(next);return next;
  }
  async function action(kind:"save"|"favorite"|"create"){
    setBusy(true);setError("");
    try{
      const next=kind==="create"&&current&&!dirty?current:await persist(kind==="favorite"?!current?.favorite:current?.favorite??false,kind==="favorite");
      if(kind==="create"){
        const {handoff}=await jsonFetch<{handoff:DailyHandoff}>(`${api}/handoffs`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({itemId:item.id,expectedRevision:next.revision})});
        router.push(`/admin/production/create?handoffId=${encodeURIComponent(handoff.id)}`);
      }
    }catch(cause){setError(cause instanceof Error?cause.message:"保存失败，当前输入已保留");}
    finally{setBusy(false);}
  }
  async function reloadSaved(){
    if(dirty&&!window.confirm("重新载入会替换当前未保存的文字，请先复制需要保留的内容。继续吗？"))return;
    setBusy(true);
    try{const data=await jsonFetch<{entries:SavedEntry[]}>(`${api}/library`);const fresh=data.entries.find(e=>e.itemSnapshot.id===item.id);setCurrent(fresh);setDraft(fresh?.scriptDraft??null);if(fresh)onSaved(fresh);setError("");}
    catch{setError("重新载入失败，当前输入已保留");}finally{setBusy(false);}
  }
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="daily-topic-title" onCancel={event=>{event.preventDefault();close();}}>
    <header className={styles.detailHeader}><span>{item.category} · {item.kind}</span><button aria-label="关闭选题详情" disabled={busy} onClick={close}><X size={20}/></button></header>
    <div className={styles.detailBody}>
      <h2 id="daily-topic-title">{item.title}</h2>
      <a className={styles.source} href={item.url} target="_blank" rel="noopener noreferrer">{item.source} · {item.date||"常青知识"} · 查看原文 <ArrowUpRight size={15}/></a>
      {current&&<p className={styles.savedNote}>正在使用已保存的选题资料，更新当期不会覆盖这份内容。</p>}
      {!!item.fact&&<section><h3>内容摘要</h3><p>{item.fact}</p></section>}
      <section><h3>为什么值得做</h3><p>{item.why}</p></section>
      <section><h3>可以怎么拍</h3><p>{item.angle}</p></section>
      <section className={styles.draftSection}>
        <div className={styles.sectionHeading}><h3>口播草稿</h3><span>{draft===null?"还未生成":dirty?"有未保存修改":"已保存"}</span></div>
        {draft===null?<><p>根据这条选题生成一份起稿模板，修改后保存，再带入创作室。</p><button className={styles.secondary} disabled={busy} onClick={()=>setDraft(scriptFor(item))}><FilePenLine size={16}/>生成口播草稿</button></>:<>
          <label className={styles.editorLabel}>编辑口播稿<textarea aria-label="编辑口播稿" value={draft} maxLength={12000} disabled={busy} onChange={event=>{setDraft(event.target.value);setCopied(false);}}/></label>
          <div className={styles.draftActions}><small>{draft.length} / 12000 字 · 请核对来源与事实</small><button className={styles.secondary} disabled={busy} onClick={async()=>{try{await navigator.clipboard.writeText(draft);setCopied(true);}catch{setError("复制失败，请选中文字手动复制");}}}>{copied?<Check size={15}/>:<Copy size={15}/>} {copied?"已复制":"复制文案"}</button></div>
        </>}
      </section>
      {error&&<div role="alert" className={styles.notice}><span>{error}</span><button disabled={busy} onClick={()=>void reloadSaved()}>重新载入保存版本</button></div>}
    </div>
    <footer className={styles.detailFooter}>
      <button className={styles.secondary} aria-pressed={current?.favorite??false} disabled={busy} onClick={()=>void action("favorite")}><Bookmark size={16}/>{current?.favorite?"已收藏":"收藏选题"}</button>
      <div><button className={styles.secondary} disabled={busy||!dirty} onClick={()=>void action("save")}>保存口播稿</button><button className={styles.primary} disabled={busy} onClick={()=>void action("create")}>{busy?<Loader2 size={16} className="spin"/>:<ArrowUpRight size={16}/>}用此选题创作</button></div>
    </footer>
  </dialog>;
}
