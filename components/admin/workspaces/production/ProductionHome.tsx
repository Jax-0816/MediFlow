"use client";

import { useEffect,useRef,useState } from "react";
import Link from "next/link";
import { useRouter,useSearchParams } from "next/navigation";
import { ChevronRight,Clapperboard,FileText,Plus,Search } from "lucide-react";
import { ArticleEditor } from "@/components/admin/workspaces/production/ArticleEditor";
import { LoadErrorState,LoadingState } from "@/components/admin/shared/AsyncState";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import { reconcileSavedArticle } from "@/components/admin/workspaces/operations";
import { jsonFetch } from "@/lib/admin/api-client";
import { contentStatusLabels,type Article,type VideoProject } from "@/lib/schemas";
import { createVideoProjectLauncher } from "./video-operations";
import type { CalendarItem } from "./types";

type ArticleResponse={items:Article[]};
type CalendarResponse={items:CalendarItem[]};
type VideoProjectResponse={item:VideoProject};
type QueueFilter="active"|"draft"|"review"|"scheduled";

const activeStatuses=new Set<Article["status"]>(["draft","review","scheduled"]);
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

export function ProductionHome(){
  const router=useRouter();
  const searchParams=useSearchParams();
  const routeArticleId=searchParams.get("articleId")||searchParams.get("articleSlug");
  const [routeError,setRouteError]=useState("");
  const [editorEpoch,setEditorEpoch]=useState(0);
  const videoLauncher=useRef(createVideoProjectLauncher(
    (url,options)=>jsonFetch<VideoProjectResponse>(url,options),
  )).current;
  const [articles,setArticles]=useState<Article[]>([]);
  const [calendar,setCalendar]=useState<CalendarItem[]>([]);
  const [initialState,setInitialState]=useState<"loading"|"ready"|"error">("loading");
  const [initialError,setInitialError]=useState("");
  const [editing,setEditing]=useState<Article|null>(null);
  const [filter,setFilter]=useState<QueueFilter>("active");
  const [query,setQuery]=useState("");
  const [creatingVideo,setCreatingVideo]=useState("");
  const [videoError,setVideoError]=useState("");

  async function loadWorkspace(){
    setInitialState("loading");
    setInitialError("");
    try{
      const [articleResponse,calendarResponse]=await Promise.all([
        jsonFetch<ArticleResponse>("/api/admin/articles"),
        jsonFetch<CalendarResponse>("/api/admin/calendar"),
      ]);
      setArticles(articleResponse.items);
      setCalendar(calendarResponse.items);
      setInitialState("ready");
    }catch(cause){
      setInitialError(cause instanceof Error?cause.message:"内容生产工作区加载失败");
      setInitialState("error");
    }
  }

  useEffect(()=>{
    // This effect hydrates only the data owned by the production workspace.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadWorkspace();
  },[]);

  useEffect(()=>{
    if(initialState!=="ready"||!routeArticleId)return;
    const selected=articles.find(item=>item.articleId===routeArticleId||item.slug===routeArticleId);
    // Route selection synchronizes the loaded server list into the explicitly requested editor.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if(selected){setEditing(selected);setRouteError("");}else setRouteError("这篇文章已删除或改名，当前队列仍可使用。");
    // Resolve only when the route changes; ongoing editor saves own their state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[routeArticleId,initialState]);

  if(initialState==="loading")return <LoadingState label="正在加载内容生产工作区"/>;
  if(initialState==="error")return <LoadErrorState message={initialError} onRetry={()=>{void loadWorkspace()}}/>;

  function applySavedArticle(article:Article,close=true){
    const originalEditingSlug=editing?.slug||"";
    setArticles(items=>reconcileSavedArticle(items,article,originalEditingSlug));
    setEditing(close?null:article);
    if(close&&routeArticleId)router.replace("/admin/production");
  }

  async function createVideo(article:Article){
    if(creatingVideo)return;
    setCreatingVideo(article.slug);
    setVideoError("");
    try{
      const result=await videoLauncher(article.slug);
      if(result.status==="created")router.push(result.href);
    }catch(cause){
      setVideoError(cause instanceof Error?cause.message:"视频项目创建失败");
      setCreatingVideo("");
    }
  }

  if(editing){
    return <ArticleEditor
      key={editorEpoch}
      article={editing}
      onClose={()=>{setEditorEpoch(value=>value+1);setEditing(null);if(routeArticleId)router.replace("/admin/production");}}
      onSaved={applySavedArticle}
      calendar={calendar}
      onCalendarChange={setCalendar}
    />;
  }

  const sorted=[...articles].sort((left,right)=>
    new Date(right.updatedAt||right.createdAt).getTime()-new Date(left.updatedAt||left.createdAt).getTime(),
  );
  const queue=sorted.filter(article=>filter==="active"?activeStatuses.has(article.status):article.status===filter);
  const normalized=query.trim().toLowerCase();
  const shown=normalized
    ?queue.filter(article=>[
      article.title,
      article.summary,
      article.category,
      article.slug,
      article.tags.join(" "),
      article.body.slice(0,500),
    ].join(" ").toLowerCase().includes(normalized))
    :queue;
  const overview=[
    ["当前生产",articles.filter(article=>activeStatuses.has(article.status)).length,"草稿、审核与待发布内容"],
    ["草稿",articles.filter(article=>article.status==="draft").length,"继续补充正文与平台版本"],
    ["审核中",articles.filter(article=>article.status==="review").length,"需要人工核对事实与表达"],
    ["待发布",articles.filter(article=>article.status==="scheduled").length,"已经进入发布排期"],
  ] as const;
  const filters=[
    ["active","进行中"],
    ["draft",contentStatusLabels.draft],
    ["review",contentStatusLabels.review],
    ["scheduled",contentStatusLabels.scheduled],
  ] as const;

  return <>
    <PageTitle
      eyebrow="PRODUCTION"
      title="内容生产"
      copy="把草稿推进到人工审核和待发布，继续编辑正文、平台稿与发布信息。"
      action={<div className="production-title-actions">
        <Link href="/admin/production/video"><Clapperboard size={17}/>视频生产</Link>
        <Link className="admin-primary" href="/admin/production/create"><Plus size={17}/>AI 创作</Link>
      </div>}
    />
    {routeError&&<p role="alert">{routeError}</p>}
    <section className="content-overview" aria-label="内容生产概览">
      {overview.map(([label,value,copy])=><article key={label}>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{copy}</small>
      </article>)}
    </section>
    <section className="content-controls" aria-label="生产队列筛选">
      <div>
        {filters.map(([value,label])=>{
          const count=value==="active"
            ?articles.filter(article=>activeStatuses.has(article.status)).length
            :articles.filter(article=>article.status===value).length;
          return <button className={filter===value?"active":""} key={value} onClick={()=>setFilter(value)}>
            <span>{label}</span><b>{count}</b>
          </button>;
        })}
      </div>
      <label><Search size={15}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="搜索标题、摘要、标签或正文"/></label>
    </section>
    <section className="content-library">
      <header>
        <div><span>生产队列</span><b>{shown.length} 篇内容</b></div>
        <button className="admin-primary" type="button" onClick={()=>setEditing(blankArticle())}><Plus size={16}/>空白文章</button>
      </header>
      {videoError&&<p className="video-create-error" role="alert">{videoError}</p>}
      <div className="content-list">
        {shown.map(article=><article className="content-article-row" key={article.slug}>
          <button className="content-article-open" type="button" onClick={()=>setEditing(article)}>
            <div className="doc-icon"><FileText/></div>
            <div>
              <b>{article.title}</b>
              <span>{article.summary}</span>
              <small>{article.category} · {article.tags.length?article.tags.join(" / "):"无标签"} · 更新于 {new Date(article.updatedAt||article.createdAt).toLocaleDateString("zh-CN")}</small>
            </div>
            <em className={`status ${article.status}`}>{contentStatusLabels[article.status]}</em>
            <ChevronRight/>
          </button>
          <button
            className="content-video-create"
            type="button"
            disabled={Boolean(creatingVideo)}
            onClick={()=>{void createVideo(article)}}
          >
            <Clapperboard size={15}/>
            {creatingVideo===article.slug?"正在创建…":"创建视频"}
          </button>
        </article>)}
        {!shown.length&&<div className="content-empty">
          <FileText/>
          <b>{queue.length?"没有匹配的内容":"当前队列为空"}</b>
          <span>{queue.length?"换一个搜索词。":"新建空白文章，或从 AI 创作流程保存草稿。"}</span>
          <button onClick={()=>queue.length?setQuery(""):setEditing(blankArticle())}>{queue.length?"清空搜索":"新建空白文章"}</button>
        </div>}
      </div>
    </section>
  </>;
}
