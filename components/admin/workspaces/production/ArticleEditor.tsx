"use client";

import { useEffect,useRef,useState } from "react";
import { CalendarDays,Check,Loader2,Plus } from "lucide-react";
import { reconcileArticleCalendar } from "@/components/admin/workspaces/operations";
import { jsonFetch } from "@/lib/admin/api-client";
import {
  createVersionedSaveQueue,
  persistThenApply,
  resolveEditorExit,
} from "@/lib/admin/persistence";
import { contentStatusLabels,type Article } from "@/lib/schemas";
import { platformLabels,type CalendarItem,type PlatformKey } from "./types";

function createArticleSaveQueue(originalSlug:string){
  return createVersionedSaveQueue<Article,Article>(async(current,previous)=>{
    const data=await jsonFetch<{item:Article}>("/api/admin/articles",{
      method:"POST",
      headers:{"content-type":"application/json"},
      body:JSON.stringify({article:current,originalSlug:previous?.slug||originalSlug||undefined}),
    });
    return data.item;
  });
}

export function ArticleEditor({
  article,
  onClose,
  onSaved,
  calendar,
  onCalendarChange,
}:{
  article:Article;
  onClose:()=>void;
  onSaved:(article:Article,close?:boolean)=>void;
  calendar:CalendarItem[];
  onCalendarChange:(items:CalendarItem[])=>void;
}){
  const [form,setForm]=useState(article);
  const [saving,setSaving]=useState(false);
  const [savedAt,setSavedAt]=useState("");
  const [calendarSync,setCalendarSync]=useState("");
  const [calendarSyncError,setCalendarSyncError]=useState("");
  const original=useRef(article.slug);
  const calendarLinkedSlug=useRef(article.slug);
  const calendarLinkedTitle=useRef(article.title);
  const initialized=useRef(false);
  const formRef=useRef(article);
  const formVersion=useRef(0);
  const activeSaveRequests=useRef(0);
  const saveTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const [saveQueue]=useState(()=>createArticleSaveQueue(article.slug));
  const update=(key:keyof Article,value:unknown)=>{
    formVersion.current+=1;
    setForm(current=>{
      const next={...current,[key]:value,updatedAt:new Date().toISOString()};
      formRef.current=next;
      return next;
    });
  };
  const localDate=(value?:string)=>{
    const date=value?new Date(value):new Date();
    return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
  };

  function clearSaveTimer(){
    if(saveTimer.current===null)return;
    clearTimeout(saveTimer.current);
    saveTimer.current=null;
  }

  async function save(close=true,silent=false):Promise<Article|null>{
    clearSaveTimer();
    activeSaveRequests.current+=1;
    setSaving(true);
    try{
      const result=await saveQueue.flush(()=>({
        version:formVersion.current,
        value:formRef.current,
      }));
      if(!result.ok){
        if(!silent)alert(result.error instanceof Error?result.error.message:"保存失败");
        return null;
      }
      original.current=result.value.slug;
      setSavedAt(new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}));
      onSaved(result.value,close);
      return result.value;
    }finally{
      activeSaveRequests.current-=1;
      if(activeSaveRequests.current===0)setSaving(false);
    }
  }

  async function returnToList(){
    clearSaveTimer();
    const action=resolveEditorExit(original.current,formRef.current);
    if(action==="close"){
      onClose();
      return;
    }
    if(action==="confirm-discard"){
      if(window.confirm("这篇新文章还未达到保存要求。确定放弃当前内容吗？"))onClose();
      return;
    }
    if(action==="block"){
      alert("当前文章内容未通过校验，请修正后再返回。");
      return;
    }
    const savedArticle=await save(false);
    if(savedArticle)onClose();
  }

  async function syncToCalendar(){
    setCalendarSync("");
    setCalendarSyncError("");
    const linkedSlug=calendarLinkedSlug.current;
    const linkedTitle=calendarLinkedTitle.current;
    const savedArticle=await save(false);
    if(!savedArticle)return;

    const channelEntries=Object.entries(savedArticle.channels||{}).filter(
      (entry):entry is [PlatformKey,string]=>
        entry[0] in platformLabels&&typeof entry[1]==="string"&&entry[1].trim().length>0,
    );
    const platforms=(channelEntries.length?channelEntries.map(([key])=>key):["wechat" as PlatformKey]);
    const date=localDate(savedArticle.publishedAt);
    const status=savedArticle.status==="published"
      ?"已发布"
      :savedArticle.status==="scheduled"?"待发布":"草稿";
    const next=reconcileArticleCalendar({
      items:calendar,
      article:savedArticle,
      linkedSlug,
      linkedTitle,
      platforms,
      date,
      status,
      createId:()=>crypto.randomUUID(),
    });
    try{
      await persistThenApply(
        ()=>jsonFetch("/api/admin/calendar",{
          method:"PUT",
          headers:{"content-type":"application/json"},
          body:JSON.stringify({items:next}),
        }),
        ()=>{
          onCalendarChange(next);
          calendarLinkedSlug.current=savedArticle.slug;
          calendarLinkedTitle.current=savedArticle.title;
        },
      );
      setCalendarSync(`已同步 ${platforms.map(platform=>platformLabels[platform]).join("、")} 到发布日历`);
    }catch(cause){
      setCalendarSyncError(cause instanceof Error?cause.message:"发布日历同步失败，请重试。");
    }
  }

  useEffect(()=>{
    if(!initialized.current){
      initialized.current=true;
      return;
    }
    if(!original.current||form.title.length<2||form.summary.length<10||!form.slug||!form.body)return;
    if(resolveEditorExit(original.current,form)!=="flush")return;
    saveTimer.current=setTimeout(()=>save(false,true),1500);
    return clearSaveTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[form]);

  return <div className="editor">
    <div className="editor-head">
      <button onClick={returnToList}>← 返回</button>
      <div>
        <span>{saving?"正在自动保存…":savedAt?`已自动保存 ${savedAt}`:"编辑已有内容时自动保存"}</span>
        <button className="admin-primary" onClick={()=>save(true)} disabled={saving}>
          {saving?<Loader2 className="spin" size={16}/>:<Check size={16}/>}
          保存并返回
        </button>
      </div>
    </div>
    <div className="editor-grid">
      <section>
        <input
          className="title-input"
          value={form.title}
          onChange={event=>{
            update("title",event.target.value);
            if(!original.current)update("slug",event.target.value.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""));
          }}
          placeholder="文章标题"
        />
        <textarea className="summary-input" value={form.summary} onChange={event=>update("summary",event.target.value)} placeholder="一句话摘要（至少 10 个字）"/>
        <textarea className="body-input" value={form.body} onChange={event=>update("body",event.target.value)} placeholder="使用 Markdown 开始写作…"/>
      </section>
      <aside>
        <h3>发布设置</h3>
        <label>状态
          <select value={form.status} onChange={event=>update("status",event.target.value)}>
            {Object.entries(contentStatusLabels).map(([value,label])=><option value={value} key={value}>{label}</option>)}
          </select>
        </label>
        <label>Slug<input value={form.slug} onChange={event=>update("slug",event.target.value)}/></label>
        <label>分类<input value={form.category} onChange={event=>update("category",event.target.value)}/></label>
        <label>标签<input value={form.tags.join(", ")} onChange={event=>update("tags",event.target.value.split(/[,，]/).map(value=>value.trim()).filter(Boolean))}/></label>
        <label>发布时间
          <input
            type="datetime-local"
            value={form.publishedAt?form.publishedAt.slice(0,16):""}
            onChange={event=>update("publishedAt",event.target.value?new Date(event.target.value).toISOString():"")}
          />
        </label>
        <div className="calendar-sync-card">
          <div><CalendarDays size={16}/><b>同步到发布日历</b></div>
          <p>使用当前标题、发布时间和已生成的平台稿，创建或更新对应排期。</p>
          <button onClick={syncToCalendar}><Plus size={15}/>加入 / 更新日历</button>
          {calendarSync&&<span>{calendarSync}</span>}
          {calendarSyncError&&<span role="alert">{calendarSyncError}</span>}
        </div>
        <h3>SEO</h3>
        <label>SEO 标题<input value={form.seoTitle} onChange={event=>update("seoTitle",event.target.value)}/></label>
        <label>SEO 描述<textarea value={form.seoDescription} onChange={event=>update("seoDescription",event.target.value)}/></label>
      </aside>
    </div>
  </div>;
}
