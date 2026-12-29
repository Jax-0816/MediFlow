import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import matter from "gray-matter";
import { afterEach,describe,expect,it,vi } from "vitest";
vi.mock("server-only",()=>({}));
import { ArticleStore } from "@/lib/article-store";
import { CreationStore } from "@/lib/creations/store";
import { emptyWorkflow,type CreationSource } from "@/lib/creations/schema";
import { articleSchema } from "@/lib/schemas";
const date="2026-12-22T08:00:00.000Z";
const article=()=>articleSchema.parse({title:"测试文章",slug:"test-article",summary:"这是一段超过十个字的文章摘要",category:"科学趣闻",tags:["测试"],status:"draft",createdAt:date,updatedAt:date,publishedAt:"",body:"核对后的正文。".repeat(20),channels:{wechat:"公众号版本",xiaohongshu:"小红书版本",zhihu:"知乎版本"}});
const topic:CreationSource={kind:"topic",key:"topic-1",snapshot:{id:"topic-1",title:"原选题",trendId:"trend-1",contentAngle:"原始角度",aiScore:90,status:"已选择",createdAt:date}};
const daily:CreationSource={kind:"daily",key:"daily-item",snapshot:{id:"handoff-v1",entryRevision:1,createdAt:date,scriptDraft:"私人口播稿",item:{id:"daily-item",title:"科学现象",category:"科学趣闻",source:"日报",url:"https://example.com/science",date:"2026-12-22",kind:"媒体",fact:"原始事实",why:"解释价值",angle:"观察现象",script:"参考稿"}}};
const roots:string[]=[];
async function stores(){const root=await fs.mkdtemp(path.join(os.tmpdir(),"mediflow-creations-"));roots.push(root);const articles=new ArticleStore(path.join(root,"articles"));return {root,articles,store:new CreationStore(path.join(root,"creations"),articles)};}
afterEach(async()=>{vi.restoreAllMocks();await Promise.all(roots.splice(0).map(root=>fs.rm(root,{recursive:true,force:true})));});

describe("private creation persistence",()=>{
  it("reopens by underlying source and preserves its original version while allowing explicit new drafts",async()=>{
    const {store}=await stores();const first=await store.open(daily);
    const changed:CreationSource={...daily,snapshot:{...daily.snapshot,id:"handoff-v2",entryRevision:2,scriptDraft:"更新的口播稿"}};
    const reopened=await store.open(changed);expect(reopened.id).toBe(first.id);expect(reopened.source).toEqual(daily);
    const next=await store.open(changed,true);expect(next.id).not.toBe(first.id);expect(next.source).toEqual(changed);
    expect((await store.open(changed)).id).toBe(next.id);
    await store.open(null,false,first.id);expect((await store.open(changed)).id).toBe(first.id);
  });
  it("default entry resumes most recently opened session, while autosave never changes ordering",async()=>{
    const {store}=await stores();const first=await store.open(topic);const second=await store.open(null,true);
    await store.update(first.id,first.revision,{...first.workflow,topic:"后台自动保存"});
    expect((await store.open()).id).toBe(second.id);await store.open(null,false,first.id);
    expect((await store.open()).id).toBe(first.id);expect((await store.list())[0].id).toBe(first.id);
  });
  it("restores every completed workflow field without creating an article",async()=>{
    const {store,articles}=await stores();const item=await store.open(daily);
    const workflow={...emptyWorkflow("改过的标题"),step:6,angles:["角度"],selectedAngle:"角度",outline:"结构",article:{title:"正文标题",body:"完整正文",summary:"摘要",tags:["科学"],seoTitle:"SEO"},platform:"zhihu" as const,platformDrafts:{wechat:"微信稿",xiaohongshu:"红书稿",zhihu:"知乎稿"},platformSources:{wechat:"旧正文",xiaohongshu:"新正文",zhihu:"新正文"},platformReviewed:true,meta:{title:"发布标题",body:"",summary:"发布摘要",tags:[]},metaSource:"旧正文",coverPrompt:"封面提示",sourceEnabled:false};
    await store.update(item.id,item.revision,workflow);const restored=await new CreationStore(store.directory,articles).get(item.id);
    expect(restored.workflow).toEqual(workflow);expect(restored.source).toEqual(daily);expect(await articles.list()).toHaveLength(0);
  });
  it("serializes concurrent stores and rejects stale revisions, but replays an identical lost update",async()=>{
    const {store,articles}=await stores();const first=await store.open();const other=new CreationStore(store.directory,articles);
    const results=await Promise.allSettled([store.update(first.id,1,{...first.workflow,topic:"first"}),other.update(first.id,1,{...first.workflow,topic:"second"})]);
    expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(1);const current=await store.get(first.id);
    expect((await store.update(first.id,1,current.workflow)).revision).toBe(2);
    await expect(store.update(first.id,1,{...current.workflow,topic:"stale"})).rejects.toMatchObject({status:409});expect((await store.get(first.id)).workflow).toEqual(current.workflow);
  });
  it("does not overwrite malformed files or accept unsafe identifiers",async()=>{
    const {store}=await stores();const item=await store.open();const file=path.join(store.directory,`${item.id}.json`);await fs.writeFile(file,"broken-json");
    await expect(store.update(item.id,1,emptyWorkflow())).rejects.toMatchObject({status:500});expect(await fs.readFile(file,"utf8")).toBe("broken-json");
    await expect(store.get("../outside")).rejects.toThrow();
  });
});

describe("coordinated article saving",()=>{
  it("saves only by explicit command, retains one identity, and does not publish private snapshots",async()=>{
    const {store,articles}=await stores();const session=await store.open(daily);const request=randomUUID();
    const first=await store.saveArticle(session.id,1,request,{...article(),status:"published",publishedAt:date});
    expect(first.item.status).toBe("draft");expect(first.item.publishedAt).toBe("");
    const replay=await store.saveArticle(session.id,1,request,article());expect(replay.item.articleId).toBe(first.item.articleId);expect(await articles.list()).toHaveLength(1);
    const next=await store.saveArticle(session.id,first.creation.revision,randomUUID(),{...article(),title:"修改角度后的文章"});expect(next.item.articleId).toBe(first.item.articleId);expect(next.item.title).toBe("修改角度后的文章");
    const raw=await fs.readFile(path.join(articles.directory,`${next.item.slug}.md`),"utf8");expect(raw).not.toContain("私人口播稿");expect(raw).not.toContain("原始事实");
  });
  it("ordinary editor saves update a studio-created article instead of replaying its loaded marker",async()=>{
    const {store,articles}=await stores();const session=await store.open();const saved=await store.saveArticle(session.id,1,randomUUID(),article());
    const edited=await articles.save({...saved.item,title:"编辑器真正改过的标题",status:"published",publishedAt:date},saved.item.slug,saved.item.revision);
    expect(edited.title).toBe("编辑器真正改过的标题");expect(edited.status).toBe("published");expect(edited.saveOperation).toBeUndefined();
    await expect(store.saveArticle(session.id,saved.creation.revision,randomUUID(),article())).rejects.toMatchObject({status:409});
    expect((await articles.find(edited.articleId!))?.title).toBe(edited.title);
  });
  it("preserves editor changes/renames, and permits explicit save-as-new after conflict",async()=>{
    const {store,articles}=await stores();const session=await store.open();const saved=await store.saveArticle(session.id,1,randomUUID(),article());
    const renamed=await articles.save({...saved.item,slug:"renamed-article",body:"编辑器更新的正文"},saved.item.slug,saved.item.revision);
    expect((await articles.find(saved.item.articleId!))?.slug).toBe("renamed-article");
    await expect(store.saveArticle(session.id,saved.creation.revision,randomUUID(),article())).rejects.toMatchObject({status:409});
    expect((await store.get(session.id)).pendingSave).toBeNull();const copy=await store.saveArticle(session.id,saved.creation.revision,randomUUID(),article(),true);
    expect(copy.item.articleId).not.toBe(renamed.articleId);expect(await articles.list()).toHaveLength(2);expect((await articles.find(renamed.articleId!))?.body).toBe("编辑器更新的正文");
  });
  it("does not recreate a deleted linked article unless explicitly saving as new",async()=>{
    const {store,articles}=await stores();const session=await store.open();const saved=await store.saveArticle(session.id,1,randomUUID(),article());await fs.rm(path.join(articles.directory,`${saved.item.slug}.md`));
    await expect(store.saveArticle(session.id,saved.creation.revision,randomUUID(),article())).rejects.toMatchObject({status:409});expect(await articles.list()).toHaveLength(0);
    const copy=await store.saveArticle(session.id,saved.creation.revision,randomUUID(),article(),true);expect(copy.item.articleId).not.toBe(saved.item.articleId);
  });
  it("does not write an article when durable intent fails",async()=>{
    const {store,articles}=await stores();const session=await store.open();vi.spyOn(store,"write").mockRejectedValueOnce(new Error("disk full"));
    await expect(store.saveArticle(session.id,1,randomUUID(),article())).rejects.toThrow("disk full");expect(await articles.list()).toHaveLength(0);expect((await store.get(session.id)).pendingSave).toBeNull();
  });
  it("recovers a crash between article write and session commit across process restarts",async()=>{
    const {store,articles}=await stores();const session=await store.open();const request=randomUUID();const write=store.write.bind(store);let calls=0;
    vi.spyOn(store,"write").mockImplementation(async value=>{if(++calls===2)throw new Error("session commit failed");await write(value);});
    await expect(store.saveArticle(session.id,1,request,article())).rejects.toThrow("session commit failed");expect(await articles.list()).toHaveLength(1);expect((await store.get(session.id)).pendingSave?.requestId).toBe(request);
    const restarted=new CreationStore(store.directory,articles);await expect(restarted.update(session.id,1,{...session.workflow,topic:"new"})).rejects.toMatchObject({status:409});
    const recovered=await restarted.saveArticle(session.id,1,request,article());expect(recovered.creation.pendingSave).toBeNull();expect(recovered.creation.revision).toBe(2);expect(await articles.list()).toHaveLength(1);
    const replay=await restarted.saveArticle(session.id,1,request,article());expect(replay.item.articleId).toBe(recovered.item.articleId);
  });
  it("refuses stale recovery if an editor changed the article before pending intent could commit",async()=>{
    const {store,articles}=await stores();const session=await store.open();const request=randomUUID();const write=store.write.bind(store);let calls=0;
    vi.spyOn(store,"write").mockImplementation(async value=>{if(++calls===2)throw new Error("failure");await write(value);});
    await expect(store.saveArticle(session.id,1,request,article())).rejects.toThrow();const saved=(await articles.list())[0];
    await articles.save({...saved,body:"编辑器已经修改"},saved.slug,saved.revision);
    await expect(store.saveArticle(session.id,1,request,article())).rejects.toMatchObject({status:409});expect((await articles.list())[0].body).toBe("编辑器已经修改");
  });
  it("keeps legacy articles editable without a creation session and gives them stable identity",async()=>{
    const {articles}=await stores();await fs.mkdir(articles.directory,{recursive:true});const {body,...meta}=article();await fs.writeFile(path.join(articles.directory,"test-article.md"),matter.stringify(body,meta));
    const legacy=(await articles.list())[0];expect(legacy.articleId).toBeUndefined();expect(legacy.revision).toBeTruthy();
    const saved=await articles.save({...legacy,title:"旧文章继续修改"},legacy.slug,legacy.revision);expect(saved.articleId).toBeTruthy();expect(saved.creationId).toBeUndefined();
    await expect(articles.save({...legacy,title:"过期修改"},legacy.slug,legacy.revision)).rejects.toMatchObject({status:409});
  });
  it("serializes article writers and replays a lost editor response only with its explicit request id",async()=>{
    const {articles}=await stores();const first=await articles.save(article());const request=randomUUID();const edit={...first,title:"并发写入一"};
    const results=await Promise.allSettled([articles.save(edit,first.slug,first.revision,request),new ArticleStore(articles.directory).save({...first,title:"并发写入二"},first.slug,first.revision)]);
    expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(1);
    if(results[0].status==="fulfilled"){const retry=await articles.save(edit,first.slug,first.revision,request);expect(retry.revision).toBe(results[0].value.revision);}
  });
});
