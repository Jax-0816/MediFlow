"use client";
import { useEffect,useRef,useState } from "react";
import { jsonFetch } from "../admin/api-client";
import type { Creation,CreationWorkflow } from "./schema";

export function useCreationPersistence(initial:Creation,workflow:CreationWorkflow){
  const session=useRef(initial);
  const current=useRef(workflow);current.current=workflow;
  const persisted=useRef(JSON.stringify(initial.workflow));
  const alive=useRef(true);
  const running=useRef<Promise<Creation>|null>(null);
  const [status,setStatus]=useState<"saved"|"saving"|"error">("saved");
  const [error,setError]=useState("");
  const serialized=JSON.stringify(workflow);
  function accept(value:Creation){session.current=value;persisted.current=JSON.stringify(value.workflow);if(alive.current){setStatus("saved");setError("");}}
  async function flush():Promise<Creation>{
    if(running.current){await running.current;return flush();}
    if(persisted.current===JSON.stringify(current.current))return session.current;
    if(alive.current){setStatus("saving");setError("");}
    const snapshot=current.current;
    const promise=jsonFetch<{creation:Creation}>(`/api/admin/creations/${initial.id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({expectedRevision:session.current.revision,workflow:snapshot})}).then(({creation})=>{accept(creation);return creation;});
    running.current=promise;
    try{await promise;}catch(cause){if(alive.current){setStatus("error");setError(cause instanceof Error?cause.message:"保存失败，当前内容已保留");}throw cause;}finally{running.current=null;}
    return persisted.current===JSON.stringify(current.current)?session.current:flush();
  }
  const flushRef=useRef(flush);flushRef.current=flush;
  useEffect(()=>{
    if(serialized===persisted.current||status==="error")return;
    const timer=setTimeout(()=>{void flushRef.current().catch(()=>{});},700);
    return()=>clearTimeout(timer);
  },[serialized,status]);
  useEffect(()=>{
    alive.current=true;
    const dirty=()=>persisted.current!==JSON.stringify(current.current)||Boolean(running.current);
    const unload=(event:BeforeUnloadEvent)=>{if(dirty()){event.preventDefault();event.returnValue="";}};
    const click=(event:MouseEvent)=>{
      const link=(event.target as Element).closest?.("a[href]");
      if(link&&dirty()&&!window.confirm("创作尚未保存完成。确定离开吗？留在此页可重试保存。")){event.preventDefault();event.stopPropagation();}
    };
    window.addEventListener("beforeunload",unload);document.addEventListener("click",click,true);
    return()=>{alive.current=false;window.removeEventListener("beforeunload",unload);document.removeEventListener("click",click,true);void flushRef.current().catch(()=>{});};
  },[]);
  function reconcilePending(value:Creation){session.current={...session.current,pendingSave:value.pendingSave};}
  return {session,flush,accept,reconcilePending,status:serialized!==persisted.current&&status==="saved"?"saving":status,error};
}
