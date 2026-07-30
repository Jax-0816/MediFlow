"use client";

import { useEffect,useRef,useState,type KeyboardEvent } from "react";
import { BookOpen,FileText,Film,FolderOpen } from "lucide-react";
import { LoadErrorState,LoadingState } from "@/components/admin/shared/AsyncState";
import { getNextEnabledTabId } from "@/components/admin/workspaces/operations";
import { jsonFetch } from "@/lib/admin/api-client";
import type { Article,Skill,VideoProject } from "@/lib/schemas";
import type { CalendarItem } from "@/components/admin/workspaces/production/types";
import { ArticleLibrary } from "./ArticleLibrary";
import { MediaLibrary } from "./MediaLibrary";
import { SkillLibrary } from "./SkillLibrary";
import { VideoLibrary } from "./VideoLibrary";

type ArticleResponse={items:Article[]};
type SkillResponse={items:Skill[]};
type CalendarResponse={items:CalendarItem[]};
type VideoProjectResponse={items:VideoProject[]};
type AssetSection="articles"|"videos"|"media"|"skills";

const sections=[
  ["articles","内容资产",FileText],
  ["videos","视频项目",Film],
  ["media","素材库",FolderOpen],
  ["skills","Skill 管理",BookOpen],
] as const;

export function AssetHome(){
  const [articles,setArticles]=useState<Article[]>([]);
  const [skills,setSkills]=useState<Skill[]>([]);
  const [calendar,setCalendar]=useState<CalendarItem[]>([]);
  const [videoProjects,setVideoProjects]=useState<VideoProject[]>([]);
  const [videoState,setVideoState]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const [videoError,setVideoError]=useState("");
  const [section,setSection]=useState<AssetSection>("articles");
  const [articleEditing,setArticleEditing]=useState(false);
  const [initialState,setInitialState]=useState<"loading"|"ready"|"error">("loading");
  const [initialError,setInitialError]=useState("");
  const tabRefs=useRef<Partial<Record<AssetSection,HTMLButtonElement|null>>>({});

  async function loadWorkspace(){
    setInitialState("loading");
    setInitialError("");
    try{
      const [articleResponse,skillResponse,calendarResponse]=await Promise.all([
        jsonFetch<ArticleResponse>("/api/admin/articles"),
        jsonFetch<SkillResponse>("/api/admin/skills"),
        jsonFetch<CalendarResponse>("/api/admin/calendar"),
      ]);
      setArticles(articleResponse.items);
      setSkills(skillResponse.items);
      setCalendar(calendarResponse.items);
      setInitialState("ready");
    }catch(cause){
      setInitialError(cause instanceof Error?cause.message:"资产工作区加载失败");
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
      setVideoError(cause instanceof Error?cause.message:"视频项目加载失败");
      setVideoState("error");
    }
  }

  useEffect(()=>{
    // Calendar is loaded because the shared article editor can sync publishing tasks.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadWorkspace();
  },[]);

  if(initialState==="loading")return <LoadingState label="正在加载资产中心"/>;
  if(initialState==="error")return <LoadErrorState message={initialError} onRetry={()=>{void loadWorkspace()}}/>;

  const tabs=sections.map(([id])=>({id,disabled:articleEditing&&id!=="articles"}));

  function activateSection(next:AssetSection){
    setSection(next);
    if(next==="videos"&&videoState==="idle")void loadVideos();
  }

  function handleTabKeyDown(event:KeyboardEvent<HTMLButtonElement>,current:AssetSection){
    if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
    event.preventDefault();
    const next=getNextEnabledTabId(tabs,current,event.key);
    activateSection(next);
    tabRefs.current[next]?.focus();
  }

  return <>
    <nav className="content-controls" aria-label="资产中心栏目">
      <div role="tablist" aria-label="资产类型">
        {sections.map(([id,label,Icon])=><button
          key={id}
          ref={element=>{tabRefs.current[id]=element}}
          type="button"
          role="tab"
          id={`asset-tab-${id}`}
          aria-controls={`asset-panel-${id}`}
          aria-selected={section===id}
          tabIndex={section===id?0:-1}
          disabled={articleEditing&&id!=="articles"}
          className={section===id?"active":""}
          onClick={()=>activateSection(id)}
          onKeyDown={event=>handleTabKeyDown(event,id)}
        >
          <Icon size={15}/><span>{label}</span>
          <b>{id==="articles"?articles.length:id==="videos"?videoProjects.length:id==="skills"?skills.length:"上传"}</b>
        </button>)}
      </div>
      {articleEditing&&<p role="status">正在编辑文章。请先使用编辑器内的“返回”退出，再切换到素材库或 Skill 管理。</p>}
    </nav>
    <section
      role="tabpanel"
      id={`asset-panel-${section}`}
      aria-labelledby={`asset-tab-${section}`}
      tabIndex={0}
    >
      {section==="articles"&&<ArticleLibrary
        items={articles}
        onChange={setArticles}
        calendar={calendar}
        onCalendarChange={setCalendar}
        onEditingChange={setArticleEditing}
      />}
      {section==="videos"&&videoState==="loading"&&<LoadingState label="正在加载视频项目"/>}
      {section==="videos"&&videoState==="error"&&<LoadErrorState
        message={videoError||"视频项目加载失败"}
        onRetry={()=>{void loadVideos()}}
      />}
      {section==="videos"&&videoState==="ready"&&<VideoLibrary items={videoProjects}/>}
      {section==="media"&&<MediaLibrary/>}
      {section==="skills"&&<SkillLibrary items={skills}/>}
    </section>
  </>;
}
