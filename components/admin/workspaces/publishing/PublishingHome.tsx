"use client";

import { useEffect,useState } from "react";
import { CalendarDays,FileText } from "lucide-react";
import { LoadErrorState,LoadingState } from "@/components/admin/shared/AsyncState";
import { jsonFetch } from "@/lib/admin/api-client";
import type { Article } from "@/lib/schemas";
import type { CalendarItem } from "@/components/admin/workspaces/production/types";
import { summarizePublishing } from "@/components/admin/workspaces/operations";
import { PublishingCalendar } from "./PublishingCalendar";

type CalendarResponse={items:CalendarItem[]};
type ArticleResponse={items:Article[]};

export function PublishingHome(){
  const [calendar,setCalendar]=useState<CalendarItem[]>([]);
  const [articles,setArticles]=useState<Article[]>([]);
  const [initialState,setInitialState]=useState<"loading"|"ready"|"error">("loading");
  const [initialError,setInitialError]=useState("");

  async function loadWorkspace(){
    setInitialState("loading");
    setInitialError("");
    try{
      const [calendarResponse,articleResponse]=await Promise.all([
        jsonFetch<CalendarResponse>("/api/admin/calendar"),
        jsonFetch<ArticleResponse>("/api/admin/articles"),
      ]);
      setCalendar(calendarResponse.items);
      setArticles(articleResponse.items);
      setInitialState("ready");
    }catch(cause){
      setInitialError(cause instanceof Error?cause.message:"发布运营工作区加载失败");
      setInitialState("error");
    }
  }

  useEffect(()=>{
    // This effect hydrates only data already owned by publishing operations.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadWorkspace();
  },[]);

  if(initialState==="loading")return <LoadingState label="正在加载发布运营工作区"/>;
  if(initialState==="error")return <LoadErrorState message={initialError} onRetry={()=>{void loadWorkspace()}}/>;

  const summary=summarizePublishing(articles,calendar);

  return <>
    <section aria-label="发布运营概览">
      <div className="content-overview">
        <article><span>内容资产</span><strong>{summary.articleCount}</strong><small>{summary.publishedArticleCount} 篇文章已发布</small></article>
        <article><span>文章待发布</span><strong>{summary.scheduledArticleCount}</strong><small>已经进入人工发布准备</small></article>
        <article><span>日历任务</span><strong>{summary.calendarCount}</strong><small>公众号、小红书与知乎排期</small></article>
        <article><span>排期待完成</span><strong>{summary.pendingCount}</strong><small>不自动发布，完成后手动更新状态</small></article>
      </div>
      <section className="admin-card pipeline" aria-label="待发布队列">
        <div className="card-heading"><h2>待发布队列</h2><span>{summary.pendingCount} 个待办</span></div>
        {summary.pendingQueue.slice(0,4).map(item=><div className="pipeline-row" key={item.id}>
          <CalendarDays size={16}/>
          <div><b>{item.title}</b><span>{item.date} · {item.channel}</span></div>
          <em className={`calendar-status ${item.status==="待发布"?"ready":"draft"}`}>{item.status}</em>
        </div>)}
        {!summary.pendingQueue.length&&<div className="content-empty">
          <FileText/><b>暂无待发布任务</b><span>可以在下方日历添加一条人工发布任务。</span>
        </div>}
      </section>
    </section>
    <PublishingCalendar items={calendar} onChange={setCalendar}/>
  </>;
}
