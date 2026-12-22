import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { lock } from "proper-lockfile";
import { z } from "zod";
import { dailyId, issueSchema, savedEntrySchema, handoffSchema, saveInputSchema, handoffInputSchema, openInputSchema, type DailyIssue, type IssueState, type SavedEntry } from "./schema";

const librarySchema=z.object({version:z.literal(1),entries:z.array(savedEntrySchema),handoffs:z.array(handoffSchema)});
const cacheSchema=z.object({issue:issueSchema.nullable(),fetchedAt:z.string().nullable(),checkedAt:z.string().nullable(),error:z.string().nullable()});
const emptyState:IssueState={issue:null,fetchedAt:null,checkedAt:null,error:null};
export class DailyTopicError extends Error {constructor(message:string,public status=400){super(message);}}

export class DailyTopicStore {
  constructor(public readonly directory=path.join(process.cwd(),".mediflow","daily-topics")){}
  private async read(name:string){
    try{return JSON.parse(await fs.readFile(path.join(this.directory,name),"utf8"));}
    catch(error){if((error as NodeJS.ErrnoException).code==="ENOENT")return undefined;throw error;}
  }
  private async write(name:string,value:unknown){
    await fs.mkdir(this.directory,{recursive:true});
    const destination=path.join(this.directory,name);
    const temp=`${destination}.${randomUUID()}.tmp`;
    try{await fs.writeFile(temp,JSON.stringify(value,null,2)+"\n",{mode:0o600});await fs.rename(temp,destination);}
    finally{await fs.rm(temp,{force:true});}
  }
  // A filesystem lock also protects separate Next route bundles/processes.
  private async locked<T>(action:()=>Promise<T>):Promise<T>{
    await fs.mkdir(this.directory,{recursive:true});
    // Heartbeats keep live writers protected; abandoned locks expire after a crash.
    const release=await lock(this.directory,{realpath:false,lockfilePath:path.join(this.directory,".write-lock"),stale:10000,update:2000,retries:{retries:40,minTimeout:100,maxTimeout:100}})
      .catch(()=>{throw new DailyTopicError("选题库正在保存，请稍后重试",409);});
    try{return await action();}finally{await release();}
  }
  private async data(){
    try{const raw=await this.read("library.json");return librarySchema.parse(raw===undefined?{version:1,entries:[],handoffs:[]}:raw);}
    catch{throw new DailyTopicError("本地选题库读取失败，请保留 library.json 并检查备份，不能覆盖为新库",500);}
  }
  async state():Promise<IssueState>{
    try{const raw=await this.read("latest.json");return cacheSchema.parse(raw===undefined?emptyState:raw);}
    catch(error){
      if(error instanceof SyntaxError||error instanceof z.ZodError)return {...emptyState,error:"本期缓存损坏，请更新选题重新获取；收藏与稿件仍保留"};
      throw error;
    }
  }
  async library(){return (await this.data()).entries;}
  async open(raw:unknown):Promise<SavedEntry>{
    const input=openInputSchema.parse(raw);
    return this.locked(async()=>{
      const data=await this.data();
      const old=data.entries.find(entry=>entry.itemSnapshot.id===input.itemId);if(old)return old;
      const state=await this.state();
      if(state.issue?.issueId!==input.issueId)throw new DailyTopicError("当期选题已更新，请刷新列表再打开",409);
      const item=state.issue.items.find(item=>item.id===input.itemId);
      if(!item)throw new DailyTopicError("这条选题已不在当前期，请刷新列表",409);
      if(JSON.stringify(item)!==JSON.stringify(input.itemSnapshot))throw new DailyTopicError("这条选题的资料已有更新，请刷新列表后再打开",409);
      const now=new Date().toISOString();
      const entry=savedEntrySchema.parse({itemSnapshot:item,favorite:false,scriptDraft:null,revision:1,createdAt:now,updatedAt:now});
      data.entries.push(entry);await this.write("library.json",data);return entry;
    });
  }
  async refresh(load:()=>Promise<DailyIssue>):Promise<IssueState>{
    let incoming:DailyIssue|null=null,error:string|null=null;
    try{incoming=issueSchema.parse(await load());}catch(cause){error=cause instanceof Error?cause.message:"更新失败，请重试";}
    return this.locked(async()=>{
      const previous=await this.state();
      const now=new Date().toISOString();
      const newer=incoming&&(!previous.issue||Date.parse(incoming.updatedAt)>=Date.parse(previous.issue.updatedAt));
      const state={...previous,checkedAt:now,error,...(newer?{issue:incoming,fetchedAt:now}:{})};
      await this.write("latest.json",state);return state;
    });
  }
  async save(raw:unknown):Promise<SavedEntry>{
    const input=saveInputSchema.parse(raw);
    return this.locked(async()=>{
      const data=await this.data();
      const old=data.entries.find(entry=>entry.itemSnapshot.id===input.itemId);
      if((old?.revision??0)!==input.expectedRevision)throw new DailyTopicError("这条选题已在其他页面更新，请重新打开后合并修改；当前输入仍保留",409);
      const item=old?.itemSnapshot??(await this.state()).issue?.items.find(item=>item.id===input.itemId);
      if(!item)throw new DailyTopicError("选题已不在当前期，请刷新列表",404);
      const now=new Date().toISOString();
      const entry=savedEntrySchema.parse({itemSnapshot:item,favorite:input.favorite??old?.favorite??false,
        scriptDraft:input.scriptDraft!==undefined?input.scriptDraft:old?.scriptDraft??null,
        revision:(old?.revision??0)+1,createdAt:old?.createdAt??now,updatedAt:now,handoffId:old?.handoffId});
      const index=data.entries.findIndex(e=>e.itemSnapshot.id===input.itemId);
      if(index<0)data.entries.push(entry);else data.entries[index]=entry;
      await this.write("library.json",data);return entry;
    });
  }
  async handoff(raw:unknown){
    const input=handoffInputSchema.parse(raw);
    return this.locked(async()=>{
      const data=await this.data();const entry=data.entries.find(e=>e.itemSnapshot.id===input.itemId);
      if(!entry)throw new DailyTopicError("请先保存这条选题",404);
      if(entry.revision!==input.expectedRevision)throw new DailyTopicError("稿件已有新版本，请重新打开后再进入创作",409);
      const existing=data.handoffs.find(h=>h.item.id===input.itemId&&h.entryRevision===entry.revision);
      if(existing)return existing;
      const handoff=handoffSchema.parse({id:randomUUID(),item:entry.itemSnapshot,scriptDraft:entry.scriptDraft,entryRevision:entry.revision,createdAt:new Date().toISOString()});
      entry.handoffId=handoff.id;
      data.handoffs.push(handoff);await this.write("library.json",data);return handoff;
    });
  }
  async getHandoff(id:string){dailyId.parse(id);return (await this.data()).handoffs.find(h=>h.id===id)??null;}
}
export const dailyTopicStore=new DailyTopicStore();
