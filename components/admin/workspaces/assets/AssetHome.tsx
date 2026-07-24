"use client";

import { useEffect,useState } from "react";
import { BookOpen,FileText,FolderOpen } from "lucide-react";
import { LoadErrorState,LoadingState } from "@/components/admin/shared/AsyncState";
import { jsonFetch } from "@/lib/admin/api-client";
import type { Article,Skill } from "@/lib/schemas";
import type { CalendarItem } from "@/components/admin/workspaces/production/types";
import { ArticleLibrary } from "./ArticleLibrary";
import { MediaLibrary } from "./MediaLibrary";
import { SkillLibrary } from "./SkillLibrary";

type ArticleResponse={items:Article[]};
type SkillResponse={items:Skill[]};
type CalendarResponse={items:CalendarItem[]};
type AssetSection="articles"|"media"|"skills";

const sections=[
  ["articles","内容资产",FileText],
  ["media","素材库",FolderOpen],
  ["skills","Skill 管理",BookOpen],
] as const;

export function AssetHome(){
  const [articles,setArticles]=useState<Article[]>([]);
  const [skills,setSkills]=useState<Skill[]>([]);
  const [calendar,setCalendar]=useState<CalendarItem[]>([]);
  const [section,setSection]=useState<AssetSection>("articles");
  const [initialState,setInitialState]=useState<"loading"|"ready"|"error">("loading");
  const [initialError,setInitialError]=useState("");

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

  useEffect(()=>{
    // Calendar is loaded because the shared article editor can sync publishing tasks.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadWorkspace();
  },[]);

  if(initialState==="loading")return <LoadingState label="正在加载资产中心"/>;
  if(initialState==="error")return <LoadErrorState message={initialError} onRetry={()=>{void loadWorkspace()}}/>;

  return <>
    <nav className="content-controls" aria-label="资产中心栏目">
      <div role="tablist" aria-label="资产类型">
        {sections.map(([id,label,Icon])=><button
          key={id}
          type="button"
          role="tab"
          aria-selected={section===id}
          className={section===id?"active":""}
          onClick={()=>setSection(id)}
        >
          <Icon size={15}/><span>{label}</span>
          <b>{id==="articles"?articles.length:id==="skills"?skills.length:"上传"}</b>
        </button>)}
      </div>
    </nav>
    <section role="tabpanel">
      {section==="articles"&&<ArticleLibrary
        items={articles}
        onChange={setArticles}
        calendar={calendar}
        onCalendarChange={setCalendar}
      />}
      {section==="media"&&<MediaLibrary/>}
      {section==="skills"&&<SkillLibrary items={skills}/>}
    </section>
  </>;
}
