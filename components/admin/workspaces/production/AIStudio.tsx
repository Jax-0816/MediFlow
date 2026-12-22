"use client";

import { useEffect,useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check,ChevronRight,Loader2,Sparkles } from "lucide-react";
import { LoadingState } from "@/components/admin/shared/AsyncState";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import { jsonFetch } from "@/lib/admin/api-client";
import { resolveProductionTopic } from "@/lib/admin/handoff";
import { creationSource } from "@/lib/daily-topics/creation";
import type { DailyHandoff } from "@/lib/daily-topics/schema";
import type { RecommendedTopic } from "@/lib/admin/trend-types";
import {
  getWorkflowMaxStep,
  parseAiAngles,
  reconcileDraftIdentityForLineage,
  reconcileSelectedAngle,
  resolveDraftIdentity,
  type DraftIdentity,
} from "@/lib/ai-workflow";
import type { Article } from "@/lib/schemas";
import { platformLabels,type PlatformKey } from "./types";

type AiResult={
  title:string;
  body:string;
  summary:string;
  tags:string[];
  seoTitle?:string;
  seoDescription?:string;
};

const workflowSteps=["输入选题","扩展角度","选择角度","生成提纲","生成正文","平台版本","保存草稿"];
const workflowHelp=["把一个真实问题、商品或用户需求说清楚。","检查并编辑 AI 给出的候选方向。","确定本次内容只解决哪一个问题。","确认文章结构和事实核查位置。","生成初稿后进行人工修改与事实核对。","按平台语气改写，可生成一个或多个版本。","补全发布信息，保存为草稿后再审核发布。"];
const emptyPlatformDrafts=()=>({wechat:"",xiaohongshu:"",zhihu:""});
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

export function ProductionCreateWorkflow(){
  const searchParams=useSearchParams();
  const topicId=searchParams.get("topicId");
  const handoffId=searchParams.get("handoffId");
  const [sourceContext,setSourceContext]=useState<DailyHandoff|null>(null);
  const [initialTopic,setInitialTopic]=useState("");
  const [warning,setWarning]=useState("");
  const [resolving,setResolving]=useState(Boolean(topicId||handoffId));

  useEffect(()=>{
    let active=true;
    async function resolveTopic(){
      setSourceContext(null);
      if(handoffId){
        setResolving(true);
        try{
          const {handoff}=await jsonFetch<{handoff:DailyHandoff}>(`/api/admin/daily-topics/handoffs/${encodeURIComponent(handoffId)}`);
          if(!active)return;
          setSourceContext(handoff);setInitialTopic(handoff.item.title);setWarning("");
        }catch(cause){
          if(!active)return;
          setInitialTopic("");setWarning(cause instanceof Error?cause.message:"选题资料加载失败");
        }finally{if(active)setResolving(false);}
        return;
      }
      if(!topicId){
        setInitialTopic("");
        setWarning("");
        setResolving(false);
        return;
      }
      setResolving(true);
      try{
        const response=await jsonFetch<unknown>("/api/admin/topics");
        const topics=typeof response==="object"&&response!==null&&"items" in response&&Array.isArray(response.items)
          ?response.items as RecommendedTopic[]
          :[];
        const resolved=resolveProductionTopic(topicId,topics);
        if(!active)return;
        setInitialTopic(resolved.initialTopic);
        setWarning(resolved.warning);
      }catch(cause){
        if(!active)return;
        setInitialTopic("");
        setWarning(cause instanceof Error
          ?`选题加载失败：${cause.message}。你仍然可以手动输入选题开始创作。`
          :"选题加载失败。你仍然可以手动输入选题开始创作。");
      }finally{
        if(active)setResolving(false);
      }
    }
    void resolveTopic();
    return()=>{active=false};
  },[topicId,handoffId]);

  if(resolving)return <LoadingState label="正在读取推荐选题"/>;

  return <>
    {warning&&<div className="workflow-error" role="alert">
      <span>{warning}</span>
      <button type="button" onClick={()=>setWarning("")}>关闭</button>
    </div>}
    <AIStudio key={handoffId||topicId||"blank"} initialSourceContext={handoffId?sourceContext:null} initialTopic={handoffId||topicId?initialTopic:""} onSaved={()=>{}}/>
  </>;
}

export function AIStudio({initialTopic,initialSourceContext=null,onSaved}:{initialTopic?:string;initialSourceContext?:DailyHandoff|null;onSaved:(article:Article)=>void}){
  const [sourceContext,setSourceContext]=useState(initialSourceContext);
  const [step,setStep]=useState(0);
  const [topic,setTopic]=useState(initialTopic||"");
  const [angles,setAngles]=useState<string[]>([]);
  const [selectedAngle,setSelectedAngle]=useState("");
  const [outline,setOutline]=useState("");
  const [article,setArticle]=useState<AiResult|null>(null);
  const [platform,setPlatform]=useState<PlatformKey>("wechat");
  const [platformDrafts,setPlatformDrafts]=useState<Record<PlatformKey,string>>(emptyPlatformDrafts);
  const [platformSources,setPlatformSources]=useState<Record<PlatformKey,string>>(emptyPlatformDrafts);
  const [platformReviewed,setPlatformReviewed]=useState(false);
  const [meta,setMeta]=useState<AiResult|null>(null);
  const [metaSource,setMetaSource]=useState("");
  const [coverPrompt,setCoverPrompt]=useState("");
  const [loading,setLoading]=useState("");
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [savedTitle,setSavedTitle]=useState("");
  const [savedDraftIdentity,setSavedDraftIdentity]=useState<DraftIdentity|null>(null);
  const body=article?.body||"";
  const maxStep=getWorkflowMaxStep({topic,angles,selectedAngle,outline,body,platformReviewed});
  const anyPlatformDraft=Object.values(platformDrafts).some(value=>value.trim());
  const currentPlatformStale=!!platformDrafts[platform]&&platformSources[platform]!==body;
  const metadataStale=!!meta&&metaSource!==body;
  const progressPercent=Math.round((step/6)*100);
  const wordCount=body.trim().length;
  const platformCount=Object.values(platformDrafts).filter(Boolean).length;
  const studioStats=[["当前选题",topic.trim()?topic.trim().slice(0,36):"尚未输入"],["正文长度",`${wordCount} 字`],["平台版本",`${platformCount} / 3`],["草稿状态",savedTitle?"已保存":"编辑中"]];

  function resetDraftLineage(change:"topic"|"angle"){
    setSavedDraftIdentity(identity=>reconcileDraftIdentityForLineage(identity,change));
    setSavedTitle("");
  }

  function clearAfterAngles(){
    setSelectedAngle("");
    setOutline("");
    setArticle(null);
    setPlatformDrafts(emptyPlatformDrafts());
    setPlatformSources(emptyPlatformDrafts());
    setPlatformReviewed(false);
    setMeta(null);
    setMetaSource("");
    setCoverPrompt("");
    resetDraftLineage("angle");
  }

  function clearAfterAngle(){
    setOutline("");
    setArticle(null);
    setPlatformDrafts(emptyPlatformDrafts());
    setPlatformSources(emptyPlatformDrafts());
    setPlatformReviewed(false);
    setMeta(null);
    setMetaSource("");
    setCoverPrompt("");
    resetDraftLineage("angle");
  }

  function clearAfterOutline(){
    setArticle(null);
    setPlatformDrafts(emptyPlatformDrafts());
    setPlatformSources(emptyPlatformDrafts());
    setPlatformReviewed(false);
    setMeta(null);
    setMetaSource("");
    setCoverPrompt("");
    setSavedTitle("");
  }

  async function generate(task:"ideas"|"outline"|"article"|"metadata"|"rewrite"|"cover",source:string,platformValue?:PlatformKey){
    if(source.trim().length<2)return null;
    setLoading(task);
    setError("");
    setSavedTitle("");
    try{
      const data:{result:AiResult}=await jsonFetch("/api/ai/generate",{
        method:"POST",
        headers:{"content-type":"application/json"},
        body:JSON.stringify({
          task,
          source:creationSource(task,source,sourceContext),
          editorialDomain:sourceContext?"general-knowledge":"ai-commerce",
          platform:platformValue,
          instructions:"事实准确、具体、避免夸张表达；不要虚构数据；输出可继续人工编辑的中文内容。",
        }),
      });
      return data.result;
    }catch(cause){
      setError(cause instanceof Error?cause.message:"生成失败，当前内容已保留");
      return null;
    }finally{
      setLoading("");
    }
  }

  async function expandAngles(){
    if((angles.length||outline||body)&&!window.confirm("重新扩展会清空已选择的角度、提纲和正文，确定继续吗？"))return;
    const result=await generate("ideas",topic);
    if(!result)return;
    const next=parseAiAngles(result.body,result.title);
    if(!next.length){
      setError("AI 没有返回可识别的角度，请补充选题后重试。");
      return;
    }
    clearAfterAngles();
    setAngles(next);
    setStep(1);
  }

  function chooseAngle(angle:string){
    if(angle===selectedAngle)return;
    if((outline||body)&&!window.confirm("更换角度会清空现有提纲、正文和平台版本，确定继续吗？"))return;
    clearAfterAngle();
    setSelectedAngle(angle);
  }

  function updateAngle(index:number,value:string){
    const next=angles.map((item,itemIndex)=>itemIndex===index?value:item);
    const reconciled=reconcileSelectedAngle(selectedAngle,next);
    if(reconciled.invalidated)clearAfterAngles();
    setSelectedAngle(reconciled.selectedAngle);
    setAngles(next);
  }

  async function createOutline(){
    if(outline&&body&&!window.confirm("重新生成提纲会清空现有正文和平台版本，确定继续吗？"))return;
    const result=await generate("outline",`原始选题：${topic}\n确认角度：${selectedAngle}`);
    if(!result)return;
    clearAfterOutline();
    setOutline(result.body);
    setStep(3);
  }

  async function createArticle(){
    if(body&&!window.confirm("重新生成正文会替换现有正文，并使平台版本和发布信息失效，确定继续吗？"))return;
    const result=await generate("article",`原始选题：${topic}\n确认角度：${selectedAngle}\n\n确认提纲：\n${outline}`);
    if(!result)return;
    setArticle(result);
    setPlatformDrafts(emptyPlatformDrafts());
    setPlatformSources(emptyPlatformDrafts());
    setPlatformReviewed(false);
    setMeta({...result,body:""});
    setMetaSource(result.body);
    setCoverPrompt("");
    setStep(4);
  }

  async function createPlatformDraft(){
    if(platformDrafts[platform]&&!window.confirm(`重新生成会替换现有${platformLabels[platform]}版本，确定继续吗？`))return;
    const result=await generate("rewrite",`选题：${selectedAngle}\n\n已确认正文：\n${body}`,platform);
    if(!result)return;
    setPlatformDrafts(drafts=>({...drafts,[platform]:result.body}));
    setPlatformSources(sources=>({...sources,[platform]:body}));
    setPlatformReviewed(false);
  }

  async function createMetadata(){
    const result=await generate("metadata",body);
    if(!result)return;
    setMeta(result);
    setMetaSource(body);
  }

  async function createCoverPrompt(){
    const result=await generate("cover",body);
    if(result)setCoverPrompt(result.body);
  }

  function updateArticleBody(value:string){
    setArticle(current=>({
      title:current?.title||selectedAngle||topic,
      summary:current?.summary||"",
      tags:current?.tags||[],
      seoTitle:current?.seoTitle||"",
      seoDescription:current?.seoDescription||"",
      body:value,
    }));
    setPlatformReviewed(false);
    setSavedTitle("");
  }

  async function saveDraft(){
    const title=(meta?.title||article?.title||selectedAngle||topic).trim();
    const rawSummary=(meta?.summary||article?.summary||`${title}：${body.slice(0,100)}`).trim();
    const summary=(rawSummary.length>=10?rawSummary:`${rawSummary}，内容草稿待继续审核。`).slice(0,320);
    if(title.length<2||body.trim().length<50){
      setError("标题至少 2 个字，正文至少 50 个字后才能保存。");
      return;
    }
    setSaving(true);
    setError("");
    try{
      const now=new Date().toISOString();
      const identity=resolveDraftIdentity(title,savedDraftIdentity,now);
      const data:{item:Article}=await jsonFetch("/api/admin/articles",{
        method:"POST",
        headers:{"content-type":"application/json"},
        body:JSON.stringify({
          article:{
            ...blankArticle(),
            title,
            category:sourceContext?.item.category||"AI 电商",
            slug:identity.slug,
            summary,
            tags:meta?.tags?.filter(Boolean).slice(0,12).length
              ?meta.tags.filter(Boolean).slice(0,12)
              :[sourceContext?.item.category||"AI 电商","内容创作"],
            seoTitle:(meta?.seoTitle||title).slice(0,70),
            seoDescription:(meta?.seoDescription||summary).slice(0,180),
            body,
            channels:platformDrafts,
            createdAt:identity.createdAt,
            updatedAt:now,
          },
          originalSlug:identity.originalSlug,
        }),
      });
      onSaved(data.item);
      setSavedDraftIdentity({slug:data.item.slug,createdAt:data.item.createdAt});
      setSavedTitle(data.item.title);
    }catch(cause){
      setError(cause instanceof Error?cause.message:"保存失败，当前内容已保留");
    }finally{
      setSaving(false);
    }
  }

  const stepContent=[
    <div className="workflow-stage" key="topic">
      <label>你想创作什么内容？
        <textarea
          value={topic}
          onChange={event=>{setTopic(event.target.value);resetDraftLineage("topic")}}
          placeholder="例如：教 AI 电商卖家从商品评论中提炼内容钩子。最好补充目标读者和希望解决的问题。"
          autoFocus
        />
      </label>
      <p className="stage-tip">输入越具体，后续角度越稳定。不要在这里直接粘贴 API Key 或客户隐私数据。</p>
      <button className="generate" disabled={!!loading||topic.trim().length<2} onClick={expandAngles}>
        {loading==="ideas"?<Loader2 className="spin"/>:<Sparkles/>}
        扩展选题角度
      </button>
    </div>,
    <div className="workflow-stage" key="angles">
      <p className="stage-tip">逐条检查候选角度，可以直接修改。这里只保留你愿意继续写的方向。</p>
      <div className="angle-editor">
        {angles.map((angle,index)=><label key={index}>角度 {index+1}
          <input value={angle} onChange={event=>updateAngle(index,event.target.value)}/>
        </label>)}
      </div>
      <div className="stage-actions">
        <button onClick={()=>setStep(0)}>返回修改选题</button>
        <button className="admin-primary" disabled={!angles.some(angle=>angle.trim().length>=2)} onClick={()=>setStep(2)}>
          确认候选角度<ChevronRight size={16}/>
        </button>
      </div>
    </div>,
    <div className="workflow-stage" key="select">
      <div className="angle-list" role="radiogroup" aria-label="候选内容角度">
        {angles.filter(Boolean).map(angle=><button
          role="radio"
          aria-checked={selectedAngle===angle}
          key={angle}
          className={selectedAngle===angle?"active":""}
          onClick={()=>chooseAngle(angle)}
        >
          <span>{selectedAngle===angle?<Check size={15}/>:null}</span>{angle}
        </button>)}
      </div>
      <div className="stage-actions">
        <button onClick={()=>setStep(1)}>返回编辑角度</button>
        <button className="admin-primary" disabled={!selectedAngle} onClick={()=>setStep(3)}>
          使用这个角度<ChevronRight size={16}/>
        </button>
      </div>
    </div>,
    <div className="workflow-stage" key="outline">
      <div className="stage-source"><span>已选角度</span><b>{selectedAngle}</b></div>
      <button className="generate" disabled={!!loading} onClick={createOutline}>
        {loading==="outline"?<Loader2 className="spin"/>:<Sparkles/>}
        {outline?"重新生成提纲":"生成文章提纲"}
      </button>
      <label>可编辑提纲
        <textarea
          className="outline-area"
          value={outline}
          onChange={event=>{setOutline(event.target.value);setSavedTitle("")}}
          placeholder="生成后请检查结构、重复段落和需要补充事实的位置。"
        />
      </label>
      {body&&<p className="stale-note">正文不会随提纲自动变化。若修改了提纲，请重新生成正文。</p>}
      <div className="stage-actions">
        <button onClick={()=>setStep(2)}>返回选择角度</button>
        <button className="admin-primary" disabled={outline.trim().length<10} onClick={()=>setStep(4)}>
          确认提纲<ChevronRight size={16}/>
        </button>
      </div>
    </div>,
    <div className="workflow-stage" key="article">
      <div className="stage-source"><span>内容依据</span><b>{selectedAngle}</b></div>
      <button className="generate" disabled={!!loading||outline.trim().length<10} onClick={createArticle}>
        {loading==="article"?<Loader2 className="spin"/>:<Sparkles/>}
        {body?"重新生成正文":"生成正文初稿"}
      </button>
      <label>标题
        <input value={article?.title||""} onChange={event=>setArticle(current=>({...current!,title:event.target.value}))} placeholder="文章标题"/>
      </label>
      <label>正文
        <textarea
          className="article-area"
          value={body}
          onChange={event=>updateArticleBody(event.target.value)}
          placeholder="AI 初稿会出现在这里。请人工核对数据、案例、价格、日期和效果承诺。"
        />
      </label>
      {Object.values(platformDrafts).some(Boolean)&&Object.values(platformSources).some(source=>source!==body)
        &&<p className="stale-note">正文已发生变化，已有平台版本可能过期，请到下一步重新生成。</p>}
      <div className="stage-actions">
        <button onClick={()=>setStep(3)}>返回提纲</button>
        <button className="admin-primary" disabled={body.trim().length<50} onClick={()=>setStep(5)}>
          正文已核对<ChevronRight size={16}/>
        </button>
      </div>
    </div>,
    <div className="workflow-stage" key="platform">
      <div className="platform-tabs">
        {(Object.keys(platformLabels) as PlatformKey[]).map(key=><button
          key={key}
          className={platform===key?"active":""}
          onClick={()=>setPlatform(key)}
        >
          {platformLabels[key]}{platformDrafts[key]?<Check size={13}/>:null}
        </button>)}
      </div>
      <button className="generate" disabled={!!loading||body.trim().length<50} onClick={createPlatformDraft}>
        {loading==="rewrite"?<Loader2 className="spin"/>:<Sparkles/>}
        生成{platformLabels[platform]}版本
      </button>
      {currentPlatformStale&&<p className="stale-note">这个平台稿基于旧正文，请重新生成或人工同步修改。</p>}
      <label>{platformLabels[platform]}版本
        <textarea
          className="platform-area"
          value={platformDrafts[platform]}
          onChange={event=>{
            setPlatformDrafts(drafts=>({...drafts,[platform]:event.target.value}));
            setPlatformSources(sources=>({...sources,[platform]:body}));
            setPlatformReviewed(false);
          }}
          placeholder={`生成适合${platformLabels[platform]}发布的版本，也可以直接手写。`}
        />
      </label>
      <div className="stage-actions">
        <button onClick={()=>setStep(4)}>返回正文</button>
        <button className="admin-primary" onClick={()=>{setPlatformReviewed(true);setStep(6)}}>
          {anyPlatformDraft?"确认平台版本并继续":"暂不生成，直接保存草稿"}<ChevronRight size={16}/>
        </button>
      </div>
    </div>,
    <div className="workflow-stage" key="save">
      <div className="save-tools">
        <button disabled={!!loading} onClick={createMetadata}>
          {loading==="metadata"?<Loader2 className="spin" size={16}/>:<Sparkles size={16}/>}
          生成标题、摘要与 SEO
        </button>
        <button disabled={!!loading} onClick={createCoverPrompt}>
          {loading==="cover"?<Loader2 className="spin" size={16}/>:<Sparkles size={16}/>}
          生成封面提示词
        </button>
      </div>
      {metadataStale&&<p className="stale-note">发布信息基于旧正文，建议重新生成后再保存。</p>}
      <div className="meta-grid">
        <label>标题<input value={meta?.title||article?.title||""} onChange={event=>setMeta(current=>({...current!,title:event.target.value}))}/></label>
        <label>标签<input value={(meta?.tags||[]).join("，")} onChange={event=>setMeta(current=>({...current!,tags:event.target.value.split(/[,，]/).map(tag=>tag.trim()).filter(Boolean)}))}/></label>
        <label className="full">摘要
          <textarea value={meta?.summary||article?.summary||""} onChange={event=>setMeta(current=>({...current!,summary:event.target.value}))} placeholder="建议 60–150 字，说明读者能获得什么。"/>
        </label>
        <label>SEO 标题<input value={meta?.seoTitle||""} onChange={event=>setMeta(current=>({...current!,seoTitle:event.target.value}))}/></label>
        <label>SEO 描述<input value={meta?.seoDescription||""} onChange={event=>setMeta(current=>({...current!,seoDescription:event.target.value}))}/></label>
        {coverPrompt&&<label className="full">封面提示词（用于复制到绘图工具，不作为图片路径保存）
          <textarea value={coverPrompt} onChange={event=>setCoverPrompt(event.target.value)}/>
          <button className="copy-link" onClick={()=>navigator.clipboard.writeText(coverPrompt)}>复制封面提示词</button>
        </label>}
      </div>
      <div className="save-summary">
        <div>
          <b>将保存为“草稿”</b>
          <span>正文 {body.trim().length} 字 · 平台版本 {Object.values(platformDrafts).filter(Boolean).length} 个</span>
        </div>
        <button className="admin-primary" disabled={saving||body.trim().length<50} onClick={saveDraft}>
          {saving?<Loader2 className="spin" size={16}/>:<Check size={16}/>}
          保存到内容流水线
        </button>
      </div>
      {savedTitle&&<div className="workflow-success">
        <Check size={18}/>
        <div><b>已保存：{savedTitle}</b><span>请到“内容生产”继续审核、设置发布时间或发布。</span></div>
      </div>}
    </div>,
  ];

  return <>
    <PageTitle
      eyebrow="AI CREATIVE STUDIO"
      title="AI 创作室"
      copy="从选题、结构、正文到平台稿，按步骤把 AI 输出变成可审核的内容草稿。"
    />
    {sourceContext&&<section className="admin-card" style={{marginBottom:20}} aria-label="当前参考资料">
      <div className="card-heading"><h2>来自每日选题 · {sourceContext.item.category}</h2>
        <button type="button" disabled={!!loading} onClick={()=>{
          if(window.confirm("移除参考资料会清空当前角度、提纲和生成内容，是否继续？")){clearAfterAngles();setAngles([]);setSourceContext(null);setStep(0);}
        }}>移除参考资料</button>
      </div>
      <p>{sourceContext.item.title} · <a href={sourceContext.item.url} target="_blank" rel="noopener noreferrer">{sourceContext.item.source} · 查看原文</a></p>
      <details><summary>查看带入的资料与口播稿</summary>
        <p>{sourceContext.item.fact}</p><p>推荐理由：{sourceContext.item.why}</p><p>拍摄思路：{sourceContext.item.angle}</p>
        <p style={{whiteSpace:"pre-wrap"}}>{sourceContext.scriptDraft??"尚未编辑口播稿"}</p>
      </details>
      <p className="stage-tip">这些资料将用于角度、大纲与正文生成。修改题目不会自动更换参考资料；如换了主题，请先移除。</p>
    </section>}
    <section className="studio-brief" aria-label="创作室状态">
      {studioStats.map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}
      <div className="studio-meter">
        <span>完成度</span>
        <strong>{progressPercent}%</strong>
        <i style={{"--progress":`${progressPercent}%`} as React.CSSProperties}/>
      </div>
    </section>
    <div className="workflow-layout">
      <div className="workflow-progress" aria-label="创作进度">
        {workflowSteps.map((label,index)=><button
          key={label}
          disabled={index>maxStep}
          className={step===index?"active":index<maxStep?"done":""}
          onClick={()=>index<=maxStep&&setStep(index)}
        >
          <span>{index<maxStep?<Check size={13}/>:index+1}</span>
          <b>{label}</b>
          <small>{workflowHelp[index]}</small>
        </button>)}
      </div>
      <div className="workflow-shell">
        <header>
          <div><span>第 {step+1} 步 / 共 7 步</span><h2>{workflowSteps[step]}</h2><p>{workflowHelp[step]}</p></div>
          <em>{progressPercent}%</em>
        </header>
        {error&&<div className="workflow-error" role="alert">{error}<button onClick={()=>setError("")}>关闭</button></div>}
        <section>{stepContent[step]}</section>
      </div>
    </div>
  </>;
}
