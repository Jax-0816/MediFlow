"use client";

import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown,ChevronRight,Lightbulb,Loader2,Plus,RadioTower,Rss,Sparkles,TrendingUp } from "lucide-react";
import { LoadErrorState,LoadingState } from "@/components/admin/shared/AsyncState";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import { jsonFetch } from "@/lib/admin/api-client";
import { buildProductionCreateHandoff } from "@/lib/admin/handoff";
import { persistThenApply } from "@/lib/admin/persistence";
import type { CollectionResult,RecommendedTopic,Trend,TrendAnalysisResponse } from "@/lib/admin/trend-types";

const RADAR_STORAGE_KEY="mediflow:trend-radar-expanded-v2";

const sourceCards=[
  ["AI新闻RSS","OpenAI、Anthropic、Google AI 等新闻源","基础采集"],
  ["GitHub Trending","每日热门开源项目","基础采集"],
  ["Product Hunt","可选热门产品源，未配置也不影响采集","高级采集"],
  ["Tavily搜索","搜索最新 AI 热点，需要 TAVILY_API_KEY","高级采集"],
] as const;

function readItems<T>(response:unknown):T[]{
  if(typeof response!=="object"||response===null||!("items" in response))return [];
  return Array.isArray(response.items)?response.items as T[]:[];
}

export function TrendIntelligenceWorkspace(){
  const router=useRouter();
  const [trends,setTrends]=useState<Trend[]>([]);
  const [topics,setTopics]=useState<RecommendedTopic[]>([]);
  const [initialState,setInitialState]=useState<"loading"|"ready"|"error">("loading");
  const [initialError,setInitialError]=useState("");
  const [selectedId,setSelectedId]=useState("");
  const [form,setForm]=useState({title:"",source:"AI新闻",keywords:"",rawContent:"",heatScore:80,trendDirection:"上涨"});
  const [loading,setLoading]=useState("");
  const [error,setError]=useState("");
  const [collection,setCollection]=useState<CollectionResult|null>(null);
  const [selectedSources,setSelectedSources]=useState<string[]>(["AI新闻RSS","GitHub Trending"]);
  const [radarExpanded,setRadarExpanded]=useState(()=>{
    if(typeof window==="undefined")return false;
    const saved=window.localStorage.getItem(RADAR_STORAGE_KEY);
    return saved===null?false:saved==="true";
  });

  async function loadWorkspace(){
    setInitialState("loading");
    setInitialError("");
    try{
      const [trendResponse,topicResponse]=await Promise.all([
        jsonFetch<unknown>("/api/admin/trends"),
        jsonFetch<unknown>("/api/admin/topics"),
      ]);
      setTrends(readItems<Trend>(trendResponse));
      setTopics(readItems<RecommendedTopic>(topicResponse));
      setInitialState("ready");
    }catch(cause){
      setInitialError(cause instanceof Error?cause.message:"趋势情报加载失败");
      setInitialState("error");
    }
  }

  useEffect(()=>{
    // This effect hydrates the authenticated workspace from its local APIs.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadWorkspace();
  },[]);

  const selected=trends.find(trend=>trend.id===selectedId)||trends[0];
  const analysis=selected?.analysisResult;

  function toggleRadar(){
    setRadarExpanded(current=>{
      const next=!current;
      window.localStorage.setItem(RADAR_STORAGE_KEY,String(next));
      return next;
    });
  }

  async function saveTrends(next:Trend[]){
    await persistThenApply(
      ()=>jsonFetch("/api/admin/trends",{
        method:"PUT",
        headers:{"content-type":"application/json"},
        body:JSON.stringify({items:next}),
      }),
      ()=>setTrends(next),
    );
  }

  async function saveTopics(next:RecommendedTopic[]){
    await persistThenApply(
      ()=>jsonFetch("/api/admin/topics",{
        method:"PUT",
        headers:{"content-type":"application/json"},
        body:JSON.stringify({items:next}),
      }),
      ()=>setTopics(next),
    );
  }

  async function addTrend(event:React.FormEvent){
    event.preventDefault();
    if(!form.title.trim())return;
    setError("");
    try{
      const now=new Date().toISOString();
      const item:Trend={
        id:crypto.randomUUID(),
        title:form.title.trim(),
        source:form.source.trim()||"手动输入",
        keywords:form.keywords.split(/[,，/]/).map(value=>value.trim()).filter(Boolean),
        rawContent:form.rawContent.trim(),
        heatScore:Number(form.heatScore)||0,
        trendDirection:form.trendDirection,
        analysisResult:null,
        status:"待分析",
        createdAt:now,
        updatedAt:now,
      };
      await saveTrends([item,...trends]);
      setSelectedId(item.id);
      setForm({title:"",source:"AI新闻",keywords:"",rawContent:"",heatScore:80,trendDirection:"上涨"});
    }catch(cause){
      setError(cause instanceof Error?cause.message:"添加热点失败");
    }
  }

  async function collect(){
    setLoading("collect");
    setError("");
    try{
      const data=await jsonFetch<CollectionResult>("/api/admin/trend-sources/collect",{
        method:"POST",
        headers:{"content-type":"application/json"},
        body:JSON.stringify({sources:selectedSources}),
      });
      setCollection(data);
      setTrends(data.trends);
      setTopics(data.topics);
      if(data.trends[0])setSelectedId(data.trends[0].id);
    }catch(cause){
      setError(cause instanceof Error?cause.message:"采集失败");
    }finally{
      setLoading("");
    }
  }

  async function analyze(){
    if(!selected)return;
    setLoading(selected.id);
    setError("");
    try{
      const data=await jsonFetch<TrendAnalysisResponse>("/api/ai/trend-analysis",{
        method:"POST",
        headers:{"content-type":"application/json"},
        body:JSON.stringify({trend:selected}),
      });
      const updated:Trend={
        ...selected,
        analysisResult:data.analysis,
        status:"已分析",
        updatedAt:new Date().toISOString(),
      };
      await saveTrends(trends.map(trend=>trend.id===selected.id?updated:trend));
      await saveTopics([...data.topics,...topics.filter(topic=>topic.trendId!==selected.id)]);
    }catch(cause){
      setError(cause instanceof Error?cause.message:"分析失败");
    }finally{
      setLoading("");
    }
  }

  async function updateTopicStatus(id:string,status:string):Promise<boolean>{
    setError("");
    try{
      await saveTopics(topics.map(topic=>topic.id===id?{...topic,status}:topic));
      return true;
    }catch(cause){
      setError(cause instanceof Error?cause.message:"更新选题状态失败");
      return false;
    }
  }

  async function deleteTopic(topic:RecommendedTopic){
    if(!window.confirm(`确定删除这个推荐选题吗？\n\n${topic.title}`))return;
    setError("");
    try{
      await saveTopics(topics.filter(item=>item.id!==topic.id));
    }catch(cause){
      setError(cause instanceof Error?cause.message:"删除选题失败");
    }
  }

  async function enterProduction(topic:RecommendedTopic){
    const saved=await updateTopicStatus(topic.id,"已选择");
    if(saved)router.push(buildProductionCreateHandoff(topic.id));
  }

  if(initialState==="loading")return <LoadingState label="正在加载趋势情报"/>;
  if(initialState==="error")return <LoadErrorState message={initialError} onRetry={()=>{void loadWorkspace()}}/>;

  return <>
    <PageTitle eyebrow="AI TREND INTELLIGENCE" title="AI趋势情报中心" copy="把热点信号整理成趋势判断，再转成可进入生产的内容选题。"/>
    <section className="admin-card trend-sources">
      <div className="card-heading">
        <h2>热点数据源</h2>
        <button onClick={collect} disabled={!!loading||!selectedSources.length}>
          {loading==="collect"?<Loader2 className="spin" size={14}/>:<Rss size={14}/>}
          开始采集
        </button>
      </div>
      <div>
        {["基础采集","高级采集"].map(group=>
          <section className="source-group" key={group}>
            <h3>{group}</h3>
            <div>
              {sourceCards.filter(([, ,itemGroup])=>itemGroup===group).map(([name,description])=>{
                const item=collection?.sources.find(source=>source.name===name);
                return <article key={name}>
                  <label className="source-toggle">
                    <input
                      type="checkbox"
                      checked={selectedSources.includes(name)}
                      onChange={event=>setSelectedSources(current=>event.target.checked?[...new Set([...current,name])]:current.filter(source=>source!==name))}
                    />
                    <Rss size={16}/>
                    <b>{name}</b>
                  </label>
                  <p>{description}</p>
                  <span>{item?`${item.status==="ok"?"已采集":item.status==="skipped"?"未启用":item.status==="disabled"?"未选择":"失败"} · ${item.count} 条`:"等待采集"}</span>
                </article>;
              })}
            </div>
          </section>
        )}
      </div>
      {collection&&<p className="source-summary">
        本次抓取 {collection.collectedCount} 条，新增 {collection.addedCount} 条，生成 {collection.topicCount} 个推荐选题。
        {collection.analysisErrors.length?" 部分热点待后续 AI 分析。":""}
      </p>}
    </section>

    <form className="trend-add" onSubmit={addTrend}>
      <div>
        <label>热点标题<input value={form.title} onChange={event=>setForm(value=>({...value,title:event.target.value}))} placeholder="例如：OpenAI发布新模型"/></label>
        <label>来源<input value={form.source} onChange={event=>setForm(value=>({...value,source:event.target.value}))}/></label>
        <label>关键词<input value={form.keywords} onChange={event=>setForm(value=>({...value,keywords:event.target.value}))} placeholder="OpenAI / GPT / AI模型"/></label>
      </div>
      <label>热点内容<textarea value={form.rawContent} onChange={event=>setForm(value=>({...value,rawContent:event.target.value}))} placeholder="记录热点背景、用户讨论、值得关注的现象。"/></label>
      <div>
        <label>热度评分<input type="number" min="0" max="100" value={form.heatScore} onChange={event=>setForm(value=>({...value,heatScore:Number(event.target.value)}))}/></label>
        <label>趋势方向<select value={form.trendDirection} onChange={event=>setForm(value=>({...value,trendDirection:event.target.value}))}><option>上涨</option><option>平稳</option><option>下降</option></select></label>
        <button className="admin-primary"><Plus size={16}/>添加AI热点</button>
      </div>
    </form>

    <div className="trend-grid">
      <section className={`admin-card trend-radar ${radarExpanded?"":"collapsed"}`}>
        <div className="card-heading">
          <h2>趋势雷达</h2>
          <div className="trend-radar-actions">
            <span>{trends.length} 条热点</span>
            <button type="button" onClick={toggleRadar} aria-expanded={radarExpanded}>
              {radarExpanded?<ChevronDown size={14}/>:<ChevronRight size={14}/>}
              <span>{radarExpanded?"收起雷达":"展开雷达"}</span>
            </button>
          </div>
        </div>
        {radarExpanded
          ?trends.map(trend=>
            <button key={trend.id} className={selected?.id===trend.id?"active":""} onClick={()=>setSelectedId(trend.id)}>
              <div>
                <b>{trend.title}</b>
                <small>{trend.source} · {new Date(trend.updatedAt||trend.createdAt).toLocaleDateString("zh-CN")}</small>
              </div>
              <span>{trend.heatScore}</span>
              <em className={trend.trendDirection==="上涨"?"up":""}><TrendingUp size={13}/>{trend.trendDirection}</em>
              <i>{trend.status}</i>
              <p>{trend.keywords.join(" / ")}</p>
            </button>
          )
          :selected
            ?<div className="trend-radar-summary">
              <div>
                <span>当前热点</span>
                <b>{selected.title}</b>
                <small>{selected.source} · {new Date(selected.updatedAt||selected.createdAt).toLocaleDateString("zh-CN")}</small>
              </div>
              <strong>{selected.heatScore}</strong>
              <em className={selected.trendDirection==="上涨"?"up":""}><TrendingUp size={13}/>{selected.trendDirection}</em>
              <i>{selected.status}</i>
            </div>
            :<div className="trend-radar-summary empty"><RadioTower size={18}/><span>暂无热点</span></div>
        }
      </section>

      <section className="admin-card trend-analysis-panel">
        <div className="card-heading">
          <h2>AI趋势分析</h2>
          {selected&&<button onClick={analyze} disabled={!!loading}>
            {loading===selected.id?<Loader2 className="spin" size={14}/>:<Sparkles size={14}/>}
            分析热点
          </button>}
        </div>
        {error&&<p className="trend-error">{error}</p>}
        {selected
          ?<>
            <div className="trend-source">
              <span>当前热点</span>
              <b>{selected.title}</b>
              <p>{selected.rawContent||"暂无原始内容"}</p>
            </div>
            {analysis
              ?<div className="analysis-result">
                <dl>
                  <dt>热点总结</dt><dd>{analysis.summary}</dd>
                  <dt>为什么爆发</dt><dd>{analysis.reason}</dd>
                  <dt>趋势判断</dt><dd>{analysis.trend}</dd>
                  <dt>目标用户</dt><dd>{analysis.audience}</dd>
                </dl>
                <div><span>AI推荐指数</span><strong>{analysis.score}</strong></div>
                <h3>内容机会</h3>
                <ul>{analysis.contentAngles.map(angle=><li key={angle}>{angle}</li>)}</ul>
              </div>
              :<div className="empty-output"><Lightbulb/><span>选择热点后点击分析，生成趋势判断和内容方向。</span></div>
            }
          </>
          :<div className="empty-output"><RadioTower/><span>先添加一个 AI 热点。</span></div>
        }
      </section>
    </div>

    <section className="admin-card topic-pool">
      <div className="card-heading"><h2>推荐选题池</h2><span>{topics.length} 个推荐选题</span></div>
      <div className="topic-head"><span>选题标题</span><span>关联热点</span><span>内容方向</span><span>AI评分</span><span>状态</span><span>动作</span></div>
      {topics.map(topic=>
        <div className="topic-row" key={topic.id}>
          <b>{topic.title}</b>
          <span>{trends.find(trend=>trend.id===topic.trendId)?.title||"未知热点"}</span>
          <span>{topic.contentAngle}</span>
          <strong>{topic.aiScore}</strong>
          <select value={topic.status} onChange={event=>updateTopicStatus(topic.id,event.target.value)}>
            <option>待审核</option>
            <option>已选择</option>
            <option>制作中</option>
            <option>已完成</option>
          </select>
          <div className="topic-actions">
            <button onClick={()=>enterProduction(topic)}>进入生产</button>
            <button className="topic-delete" onClick={()=>deleteTopic(topic)}>删除</button>
          </div>
        </div>
      )}
    </section>
  </>;
}
