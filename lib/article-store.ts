import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash,randomUUID } from "node:crypto";
import { lock } from "proper-lockfile";
import matter from "gray-matter";
import { articleSchema,type Article } from "./schemas";
import { safeJoin } from "./security";
import { replaceAfterSuccessfulWrite } from "./admin/persistence";

export class ArticleConflict extends Error {status=409;}
export async function atomicFile(file:string,value:string){
  await fs.mkdir(path.dirname(file),{recursive:true});
  const temp=`${file}.${randomUUID()}.tmp`;
  try{await fs.writeFile(temp,value,{mode:0o600});await fs.rename(temp,file);}finally{await fs.rm(temp,{force:true});}
}
export class ArticleStore {
  constructor(readonly directory=path.join(process.cwd(),"content/articles/posts")){}
  async list():Promise<Article[]>{
    await fs.mkdir(this.directory,{recursive:true});
    return Promise.all((await fs.readdir(this.directory)).filter(name=>name.endsWith(".md")).map(async name=>{
      const raw=await fs.readFile(safeJoin(this.directory,name),"utf8");const parsed=matter(raw);
      return articleSchema.parse({...parsed.data,body:parsed.content.trim(),revision:createHash("sha256").update(raw).digest("hex")});
    }));
  }
  async find(id:string){return (await this.list()).find(item=>item.articleId===id||item.slug===id)??null;}
  async save(input:unknown,originalSlug?:string,expectedRevision?:string,operationId?:string):Promise<Article>{
    const parsed=articleSchema.parse(input);
    await fs.mkdir(this.directory,{recursive:true});
    const release=await lock(this.directory,{realpath:false,lockfilePath:path.join(this.directory,".write-lock"),stale:10000,update:2000,retries:{retries:40,minTimeout:100,maxTimeout:100}});
    try{
      const items=await this.list();
      const old=originalSlug?items.find(item=>item.slug===originalSlug):undefined;
      // A persisted operation marker makes a lost response safe to retry, including after a rename.
      const replay=operationId?items.find(item=>item.saveOperation===operationId):undefined;
      if(replay)return replay;
      if(originalSlug&&(!old||!expectedRevision||old.revision!==expectedRevision))throw new ArticleConflict("文章已修改、改名或删除；当前输入已保留，请打开最新文章或另存为新文章");
      if(items.some(item=>item.slug===parsed.slug&&item!==old))throw new ArticleConflict("Slug 已存在，请更换后重试");
      if(!originalSlug&&parsed.articleId&&items.some(item=>item.articleId===parsed.articleId))throw new ArticleConflict("文章身份已存在，请打开最新文章");
      const {body,revision:ignored,saveOperation:loadedOperation,...metadata}=parsed;void ignored;void loadedOperation;
      const meta={...metadata,...(operationId?{saveOperation:operationId}:{}),...(old?.creationId?{creationId:old.creationId}:{})};
      const articleId=old?.articleId??parsed.articleId??randomUUID();
      const content=matter.stringify(`${body.trim()}\n`,{...meta,articleId});
      await replaceAfterSuccessfulWrite(safeJoin(this.directory,`${parsed.slug}.md`),originalSlug&&originalSlug!==parsed.slug?safeJoin(this.directory,`${originalSlug}.md`):undefined,content,{write:atomicFile,remove:async file=>{await fs.rm(file,{force:true});}});
      return articleSchema.parse({...meta,articleId,body:body.trim(),revision:createHash("sha256").update(content).digest("hex")});
    }finally{await release();}
  }
}
export const articleStore=new ArticleStore();
