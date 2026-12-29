"use client";

import { useEffect,useState } from "react";
import { CalendarDays,FileText,Film } from "lucide-react";
import { LoadErrorState,LoadingState } from "@/components/admin/shared/AsyncState";
import { jsonFetch } from "@/lib/admin/api-client";
import type { Article,VideoProject } from "@/lib/schemas";
import type { CalendarItem } from "@/components/admin/workspaces/production/types";
import { summarizePublishing } from "@/components/admin/workspaces/operations";
import { PublishingCalendar } from "./PublishingCalendar";

type CalendarResponse={items:CalendarItem[]};
type ArticleResponse={items:Article[]};
type VideoProjectResponse={items:VideoProject[]};
type VideoScheduleResponse={item:VideoProject;calendarItem:CalendarItem;calendar:CalendarItem[]};
type ScheduleDraft={channel:string;date:string};

const videoStatusLabels:Partial<Record<VideoProject["status"],string>>={
  rendered:"已渲染",
  scheduled:"已排期",
  published:"已发布",
};

export function PublishingHome(){
  const [calendar,setCalendar]=useState<CalendarItem[]>([]);
  const [articles,setArticles]=useState<Article[]>([]);
  const [videoProjects,setVideoProjects]=useState<VideoProject[]>([]);
  const [videoState,setVideoState]=useState<"loading"|"ready"|"error">("loading");
  const [videoError,setVideoError]=useState("");
  const [scheduleDrafts,setScheduleDrafts]=useState<Record<string,ScheduleDraft>>({});
  const [schedulingId,setSchedulingId]=useState("");
  const [scheduleError,setScheduleError]=useState("");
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

  async function loadVideos(){
    setVideoState("loading");
    setVideoError("");
    try{
      const response=await jsonFetch<VideoProjectResponse>("/api/admin/video-projects");
      setVideoProjects(response.items);
      setVideoState("ready");
    }catch(cause){
      setVideoError(cause instanceof Error?cause.message:"视频队列加载失败");
      setVideoState("error");
    }
  }

  useEffect(()=>{
    // This effect hydrates only data already owned by publishing operations.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadWorkspace();
    void loadVideos();
  },[]);

  if(initialState==="loading")return <LoadingState label="正在加载发布运营工作区"/>;
  if(initialState==="error")return <LoadErrorState message={initialError} onRetry={()=>{void loadWorkspace()}}/>;

  const summary=summarizePublishing(articles,calendar);
  const publishableVideos=videoProjects.filter(project=>
    ["rendered","scheduled","published"].includes(project.status),
  );

  function scheduleDraft(projectId:string):ScheduleDraft{
    return scheduleDrafts[projectId]??{
      channel:"视频号",
      date:new Date().toISOString().slice(0,10),
    };
  }

  function updateScheduleDraft(projectId:string,patch:Partial<ScheduleDraft>){
    setScheduleDrafts(current=>{
      const existing=current[projectId]??{
        channel:"视频号",
        date:new Date().toISOString().slice(0,10),
      };
      return {...current,[projectId]:{...existing,...patch}};
    });
  }

  async function scheduleVideo(project:VideoProject){
    setSchedulingId(project.id);
    setScheduleError("");
    try{
      const response=await jsonFetch<VideoScheduleResponse>(
        `/api/admin/video-projects/${project.id}/schedule`,
        {
          method:"POST",
          headers:{"content-type":"application/json"},
          body:JSON.stringify(scheduleDraft(project.id)),
        },
      );
      setVideoProjects(current=>current.map(item=>item.id===project.id?response.item:item));
      setCalendar(response.calendar);
    }catch(cause){
      setScheduleError(cause instanceof Error?cause.message:"视频排期失败");
    }finally{
      setSchedulingId("");
    }
  }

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
      <section className="admin-card pipeline" aria-label="视频发布队列">
        <div className="card-heading"><h2>视频发布队列</h2><span>{publishableVideos.length} 个可运营项目</span></div>
        {videoState==="loading"&&<LoadingState label="正在加载视频发布队列"/>}
        {videoState==="error"&&<LoadErrorState
          message={videoError||"视频队列加载失败"}
          onRetry={()=>{void loadVideos()}}
        />}
        {scheduleError&&<p className="calendar-save-error" role="alert">{scheduleError}</p>}
        {videoState==="ready"&&publishableVideos.map(project=>{
          const draft=scheduleDraft(project.id);
          return <div className="pipeline-row" key={project.id}>
            <Film size={16}/>
            <div>
              <b>{project.title}</b>
              <span>{project.articleTitle} · {videoStatusLabels[project.status]??project.status}</span>
            </div>
            {project.status==="published"
              ?<em className="video-status published">已人工确认发布</em>
              :<div>
                <input
                  type="date"
                  aria-label={`${project.title} 发布日期`}
                  value={draft.date}
                  onChange={event=>updateScheduleDraft(project.id,{date:event.target.value})}
                />
                <select
                  aria-label={`${project.title} 发布平台`}
                  value={draft.channel}
                  onChange={event=>updateScheduleDraft(project.id,{channel:event.target.value})}
                >
                  <option>视频号</option><option>抖音</option><option>小红书</option>
                </select>
                <button
                  type="button"
                  className="admin-primary"
                  disabled={schedulingId===project.id}
                  onClick={()=>{void scheduleVideo(project)}}
                >
                  {project.status==="scheduled"?"更新人工排期":"加入人工发布排期"}
                </button>
              </div>}
          </div>;
        })}
        {videoState==="ready"&&!publishableVideos.length&&<div className="content-empty">
          <Film/><b>暂无可发布视频</b><span>视频在内容生产工作台完成渲染后会出现在这里。</span>
        </div>}
      </section>
    </section>
    <PublishingCalendar items={calendar} onChange={setCalendar}/>
  </>;
}
