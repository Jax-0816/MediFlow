"use client";

import { useRef,useState } from "react";
import { CalendarDays,Clock3,Plus,Trash2 } from "lucide-react";
import { PageTitle } from "@/components/admin/shared/PageTitle";
import { jsonFetch } from "@/lib/admin/api-client";
import { createSerializedRevisionQueue } from "@/lib/admin/persistence";
import type { CalendarItem } from "@/components/admin/workspaces/production/types";

type CalendarResponse={items:CalendarItem[]};

export function PublishingCalendar({
  items,
  onChange,
}:{
  items:CalendarItem[];
  onChange:(items:CalendarItem[])=>void;
}){
  const [saveError,setSaveError]=useState("");
  const onChangeRef=useRef(onChange);
  onChangeRef.current=onChange;
  const [saveQueue]=useState(()=>createSerializedRevisionQueue<CalendarItem[]>({
    persist:async next=>{
      await jsonFetch("/api/admin/calendar",{
        method:"PUT",
        headers:{"content-type":"application/json"},
        body:JSON.stringify({items:next}),
      });
    },
    onLatestFailure:async(cause,revision)=>{
      revision.commit(()=>setSaveError(
        `${cause instanceof Error?cause.message:"发布日历保存失败"}，正在从服务器恢复最新数据。`,
      ));
      try{
        const response=await jsonFetch<CalendarResponse>("/api/admin/calendar");
        revision.commit(()=>{
          onChangeRef.current(response.items);
          setSaveError("发布日历保存失败，已恢复服务器中的最新数据，请重试刚才的修改。");
        });
      }catch(recoveryCause){
        revision.commit(()=>setSaveError(
          `${cause instanceof Error?cause.message:"发布日历保存失败"}；${
            recoveryCause instanceof Error?recoveryCause.message:"重新加载服务器数据也失败"
          }。请刷新页面后重试。`,
        ));
      }
    },
  }));
  const sorted=[...items].sort((left,right)=>left.date.localeCompare(right.date));
  const channels=["公众号","小红书","知乎","视频号","抖音"];
  const upcoming=sorted.filter(item=>item.status!=="已发布");
  const nextItem=upcoming[0];
  const channelCounts=channels.map(channel=>({
    channel,
    count:items.filter(item=>item.channel===channel).length,
  }));
  const statusCounts=["草稿","待发布","已发布"].map(status=>({
    status,
    count:items.filter(item=>item.status===status).length,
  }));

  function save(next:CalendarItem[]){
    onChange(next);
    setSaveError("");
    void saveQueue.enqueue(next);
  }

  function addTask(){
    void save([...items,{
      id:crypto.randomUUID(),
      title:"新发布任务",
      date:new Date().toISOString().slice(0,10),
      channel:"公众号",
      status:"草稿",
    }]);
  }

  function update(id:string,patch:Partial<CalendarItem>,persist=true){
    const next=items.map(item=>item.id===id?{...item,...patch}:item);
    if(persist)void save(next);
    else onChange(next);
  }

  function remove(id:string){
    void save(items.filter(item=>item.id!==id));
  }

  return <>
    <PageTitle
      eyebrow="PUBLISHING RHYTHM"
      title="发布日历"
      copy="用一张排期板看清平台节奏、待发任务和内容缺口。"
      action={<button className="admin-primary" onClick={addTask}><Plus size={17}/>添加任务</button>}
    />
    {saveError&&<p className="calendar-save-error" role="alert">{saveError}</p>}
    <section className="calendar-overview" aria-label="发布日历概览">
      <article>
        <span>下一条待发布</span>
        <b>{nextItem?.title||"暂无待发布任务"}</b>
        <small>{nextItem?`${nextItem.date} · ${nextItem.channel} · ${nextItem.status}`:"添加任务后会显示最近排期"}</small>
      </article>
      <article><span>待发布</span><strong>{items.filter(item=>item.status==="待发布").length}</strong><small>需要最终检查的平台稿</small></article>
      <article><span>草稿</span><strong>{items.filter(item=>item.status==="草稿").length}</strong><small>仍在准备的内容</small></article>
      <article><span>已发布</span><strong>{items.filter(item=>item.status==="已发布").length}</strong><small>本表已完成记录</small></article>
    </section>
    <div className="calendar-layout">
      <section className="calendar-lanes" aria-label="平台发布节奏">
        {channels.map(channel=><article key={channel}>
          <header>
            <div><span>{channel}</span><b>{channelCounts.find(item=>item.channel===channel)?.count||0} 个任务</b></div>
            <CalendarDays size={18}/>
          </header>
          <div>
            {sorted.filter(item=>item.channel===channel).slice(0,4).map(item=><div className="lane-task" key={item.id}>
              <time dateTime={item.date}><b>{item.date.slice(8)}</b><span>{item.date.slice(5,7)}月</span></time>
              <div>
                <b>{item.title}</b>
                <span className={`calendar-status ${item.status==="已发布"?"done":item.status==="待发布"?"ready":"draft"}`}>{item.status}</span>
              </div>
            </div>)}
            {!items.some(item=>item.channel===channel)&&<p>这个平台还没有排期。</p>}
          </div>
        </article>)}
      </section>
      <aside className="calendar-status-panel">
        <h2>状态分布</h2>
        {statusCounts.map(item=><div key={item.status}>
          <span>{item.status}</span>
          <i style={{"--value":`${items.length?Math.max(8,(item.count/items.length)*100):0}%`} as React.CSSProperties}/>
          <b>{item.count}</b>
        </div>)}
        <p><Clock3 size={15}/>建议每条任务在发布前至少保留一次人工复核。</p>
      </aside>
    </div>
    <section className="calendar-board" aria-label="发布任务编辑表">
      <header><span>日期</span><span>内容任务</span><span>平台</span><span>状态</span><span>操作</span></header>
      {sorted.map(item=><div key={item.id}>
        <input type="date" value={item.date} onChange={event=>update(item.id,{date:event.target.value})}/>
        <input value={item.title} onChange={event=>update(item.id,{title:event.target.value},false)} onBlur={()=>save(items)} placeholder="输入发布主题"/>
        <select value={item.channel} onChange={event=>update(item.id,{channel:event.target.value})}>
          <option>公众号</option><option>小红书</option><option>知乎</option><option>视频号</option><option>抖音</option>
        </select>
        <select value={item.status} onChange={event=>update(item.id,{status:event.target.value})}>
          <option>草稿</option><option>待发布</option><option>已发布</option>
        </select>
        <button className="calendar-delete" onClick={()=>remove(item.id)} aria-label={`删除 ${item.title}`}><Trash2 size={15}/></button>
      </div>)}
      {!items.length&&<div className="calendar-empty">
        <CalendarDays/>
        <b>还没有发布任务</b>
        <span>添加第一条任务，开始规划图文与视频平台的发布节奏。</span>
        <button onClick={addTask}><Plus size={16}/>添加任务</button>
      </div>}
    </section>
  </>;
}
