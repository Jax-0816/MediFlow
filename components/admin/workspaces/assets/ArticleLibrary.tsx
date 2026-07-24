"use client";

import { useState } from "react";
import { ChevronRight,FileText,Plus,Search } from "lucide-react";
import { ArticleEditor } from "@/components/admin/workspaces/production/ArticleEditor";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import {
  filterArticleLibrary,
  reconcileSavedArticle,
  type ArticleLibraryFilter,
} from "@/components/admin/workspaces/operations";
import { contentStatusLabels,type Article } from "@/lib/schemas";
import type { CalendarItem } from "@/components/admin/workspaces/production/types";

const statusKeys=["idea","draft","review","scheduled","published","archived"] as const;

const blankArticle=():Article=>({
  title:"",
  slug:"",
  summary:"",
  cover:"",
  category:"AI 电商",
  tags:[],
  status:"draft",
  createdAt:new Date().toISOString(),
  updatedAt:new Date().toISOString(),
  publishedAt:"",
  seoTitle:"",
  seoDescription:"",
  body:"",
  channels:{wechat:"",xiaohongshu:"",zhihu:""},
});

export function ArticleLibrary({
  items,
  onChange,
  calendar,
  onCalendarChange,
  onEditingChange,
}:{
  items:Article[];
  onChange:(items:Article[])=>void;
  calendar:CalendarItem[];
  onCalendarChange:(items:CalendarItem[])=>void;
  onEditingChange:(editing:boolean)=>void;
}){
  const [editing,setEditing]=useState<Article|null>(null);
  const [filter,setFilter]=useState<ArticleLibraryFilter>("all");
  const [query,setQuery]=useState("");
  const sorted=[...items].sort((left,right)=>
    new Date(right.updatedAt||right.createdAt).getTime()-new Date(left.updatedAt||left.createdAt).getTime(),
  );
  const shown=filterArticleLibrary(items,filter,query);
  const latest=sorted[0];
  const overview=[
    ["内容资产",String(items.length),latest?`最近更新：${new Date(latest.updatedAt||latest.createdAt).toLocaleDateString("zh-CN")}`:"还没有内容"],
    ["草稿",String(items.filter(item=>item.status==="draft").length),"从 AI 创作室保存后先进入这里"],
    ["审核中",String(items.filter(item=>item.status==="review").length),"需要人工核对事实与表达"],
    ["已发布",String(items.filter(item=>item.status==="published").length),"公开站可展示的内容"],
  ] as const;

  function applySavedArticle(article:Article,close=true){
    const originalEditingSlug=editing?.slug||"";
    onChange(reconcileSavedArticle(items,article,originalEditingSlug));
    setEditing(close?null:article);
    if(close)onEditingChange(false);
  }

  function beginEditing(article:Article){
    setEditing(article);
    onEditingChange(true);
  }

  function closeEditor(){
    setEditing(null);
    onEditingChange(false);
  }

  if(editing){
    return <ArticleEditor
      article={editing}
      onClose={closeEditor}
      onSaved={applySavedArticle}
      calendar={calendar}
      onCalendarChange={onCalendarChange}
    />;
  }

  return <>
    <PageTitle
      eyebrow="CONTENT LIBRARY"
      title="内容资产"
      copy="管理全部已保存文章，快速查找、继续编辑、审核、发布或归档。"
      action={<button className="admin-primary" onClick={()=>beginEditing(blankArticle())}><Plus size={17}/>新建文章</button>}
    />
    <section className="content-overview" aria-label="内容资产概览">
      {overview.map(([label,value,copy])=><article key={label}>
        <span>{label}</span><strong>{value}</strong><small>{copy}</small>
      </article>)}
    </section>
    <section className="content-controls" aria-label="内容筛选">
      <div>
        {(["all",...statusKeys] as const).map(status=>{
          const count=status==="all"?items.length:items.filter(item=>item.status===status).length;
          return <button className={filter===status?"active":""} key={status} onClick={()=>setFilter(status)}>
            <span>{status==="all"?"全部":contentStatusLabels[status]}</span><b>{count}</b>
          </button>;
        })}
      </div>
      <label><Search size={15}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="搜索标题、摘要、标签或正文"/></label>
    </section>
    <section className="content-library">
      <header>
        <div><span>当前视图</span><b>{shown.length} 篇内容</b></div>
        <small>{filter==="all"?"全部状态":contentStatusLabels[filter]}{query.trim()?` · 搜索“${query.trim()}”`:""}</small>
      </header>
      <div className="content-list">
        {shown.map(article=><button key={article.slug} onClick={()=>beginEditing(article)}>
          <div className="doc-icon"><FileText/></div>
          <div>
            <b>{article.title}</b>
            <span>{article.summary}</span>
            <small>{article.category} · {article.tags.length?article.tags.join(" / "):"无标签"} · 更新于 {new Date(article.updatedAt||article.createdAt).toLocaleDateString("zh-CN")}</small>
          </div>
          <em className={`status ${article.status}`}>{contentStatusLabels[article.status]}</em>
          <ChevronRight/>
        </button>)}
        {!shown.length&&<div className="content-empty">
          <FileText/>
          <b>{items.length?"没有匹配的内容":"还没有文章草稿"}</b>
          <span>{items.length?"换一个搜索词或状态筛选。":"从 AI 创作室保存草稿，或手动新建一篇文章。"}</span>
          <button onClick={()=>items.length?(setQuery(""),setFilter("all")):beginEditing(blankArticle())}>{items.length?"清空筛选":"新建文章"}</button>
        </div>}
      </div>
    </section>
  </>;
}
