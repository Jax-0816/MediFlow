import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { lock } from "proper-lockfile";
import { ArticleStore,atomicFile } from "../article-store";
import { articleSchema } from "../schemas";
import { creationSchema,creationIdSchema,sourceSchema,workflowSchema,emptyWorkflow,type Creation,type CreationSource,type CreationSummary } from "./schema";

export class CreationError extends Error {constructor(message:string,public status=400){super(message);}}
export class CreationStore {
  constructor(readonly directory=path.join(process.cwd(),".mediflow/creations"),readonly articles=new ArticleStore()){}
  private file(id:string){return path.join(this.directory,`${creationIdSchema.parse(id)}.json`);}
  async get(id:string):Promise<Creation>{
    const file=this.file(id);
    try{const value=creationSchema.parse(JSON.parse(await fs.readFile(file,"utf8")));if(value.id!==id)throw new Error("identity mismatch");return value;}
    catch(error){if((error as NodeJS.ErrnoException).code==="ENOENT")throw new CreationError("创作记录不存在，请返回列表或新建草稿",404);throw new CreationError("创作记录损坏，请保留文件并检查备份；不会覆盖原记录",500);}
  }
  // Public for injectable crash/failure testing; every caller holds the creation directory lock.
  async write(value:Creation){await atomicFile(this.file(value.id),JSON.stringify(creationSchema.parse(value),null,2)+"\n");}
  private async locked<T>(action:()=>Promise<T>){
    await fs.mkdir(this.directory,{recursive:true});
    const release=await lock(this.directory,{realpath:false,lockfilePath:path.join(this.directory,".write-lock"),stale:10000,update:2000,retries:{retries:40,minTimeout:100,maxTimeout:100}});
    try{return await action();}finally{await release();}
  }
  async list():Promise<CreationSummary[]>{
    await fs.mkdir(this.directory,{recursive:true});
    const entries=await Promise.all((await fs.readdir(this.directory)).filter(name=>name.endsWith(".json")).map(name=>this.get(name.slice(0,-5))));
    return entries.sort((a,b)=>b.lastOpenedAt.localeCompare(a.lastOpenedAt)||b.id.localeCompare(a.id)).map(({id,revision,createdAt,updatedAt,lastOpenedAt,article,source,workflow})=>({id,revision,createdAt,updatedAt,lastOpenedAt,article,title:workflow.topic||"未命名创作",step:workflow.step,sourceKey:source.key,sourceKind:source.kind}));
  }
  async open(source:CreationSource|null=null,newDraft=false,id?:string){
    return this.locked(async()=>{
      const summaries=await this.list();
      const selected=id??(!newDraft?summaries.find(item=>!source||(item.sourceKind===source.kind&&item.sourceKey===source.key))?.id:undefined);
      if(selected){const item=await this.get(selected);item.lastOpenedAt=new Date(Math.max(Date.now(),...summaries.map(s=>Date.parse(s.lastOpenedAt)+1))).toISOString();await this.write(item);return item;}
      const fixed=sourceSchema.parse(source??{kind:"manual",key:"manual"});const now=new Date(Math.max(Date.now(),...summaries.map(s=>Date.parse(s.lastOpenedAt)+1))).toISOString();
      const topic=fixed.kind==="daily"?fixed.snapshot.item.title:fixed.kind==="topic"?fixed.snapshot.title:"";
      const item=creationSchema.parse({version:1,id:randomUUID(),revision:1,source:fixed,workflow:emptyWorkflow(topic),createdAt:now,updatedAt:now,lastOpenedAt:now,article:null,pendingSave:null,lastSave:null});
      await this.write(item);return item;
    });
  }
  async update(id:string,expectedRevision:number,raw:unknown){
    const workflow=workflowSchema.parse(raw);
    return this.locked(async()=>{const item=await this.get(id);if(item.revision===expectedRevision+1&&JSON.stringify(item.workflow)===JSON.stringify(workflow))return item;this.check(item,expectedRevision);
      if(item.pendingSave)throw new CreationError("文章保存尚未完成，请先重试保存文章；当前输入仍保留",409);
      item.workflow=workflow;item.revision++;item.updatedAt=new Date().toISOString();await this.write(item);return item;
    });
  }
  private check(item:Creation,revision:number){if(item.revision!==revision)throw new CreationError("创作已在其他页面更新；当前输入已保留，请打开最新记录或另存为新草稿",409);}
  async saveArticle(id:string,expectedRevision:number,requestId:string,raw:unknown,saveAsNew=false){
    creationIdSchema.parse(requestId);
    return this.locked(async()=>{
      const item=await this.get(id);
      if(item.lastSave?.requestId===requestId){const article=await this.articles.find(item.article!.articleId);if(!article)throw new CreationError("文章已删除，请另存为新文章",409);return {creation:item,item:article};}
      this.check(item,expectedRevision);
      if(item.pendingSave&&item.pendingSave.requestId!==requestId)throw new CreationError("上一次文章保存尚未完成，请重试原保存请求",409);
      if(!item.pendingSave){
        const draft=articleSchema.parse(raw);
        const link=saveAsNew?null:item.article;
        const articleId=link?.articleId??randomUUID();
        // Server owns identity and draft-only status. Source snapshots never enter Markdown.
        const article=articleSchema.parse({...draft,slug:link?.slug??`creation-${articleId}`,articleId,creationId:item.id,saveOperation:requestId,status:"draft",publishedAt:"",createdAt:link?.createdAt??draft.createdAt});
        item.pendingSave={requestId,expectedRevision,article,originalSlug:link?.slug,expectedArticleRevision:link?.revision};
        await this.write(item); // Durable intent exists before the article mutation.
      }
      const pending=item.pendingSave;
      let saved;
      try{saved=await this.articles.save(pending.article,pending.originalSlug,pending.expectedArticleRevision,pending.requestId);}
      catch(error){
        // A known conflict made no changes; permit an explicit save-as-new on the next request.
        if(error instanceof Error&&"status" in error&&error.status===409){item.pendingSave=null;await this.write(item);}
        throw error;
      }
      item.article={articleId:saved.articleId!,slug:saved.slug,revision:saved.revision!,createdAt:saved.createdAt};
      item.lastSave={requestId,expectedRevision};item.pendingSave=null;item.revision++;item.updatedAt=new Date().toISOString();
      await this.write(item);
      return {creation:item,item:saved};
    });
  }
}
export const creationStore=new CreationStore();
