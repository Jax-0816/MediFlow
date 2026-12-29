import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only",()=>({}));
import { issueSchema } from "@/lib/daily-topics/schema";
import { DailyTopicStore } from "@/lib/daily-topics/store";
import { readRemoteIssue } from "@/lib/daily-topics/source";

export const item={id:"news-1",title:"一个科学发现",category:"科学趣闻",source:"科学日报",url:"https://example.com/article?id=1",date:"2026-12-22",kind:"媒体线索",fact:"观察结果",why:"值得解释",angle:"先展示现象",script:"参考口播"};
export const issue={schemaVersion:1,issueId:"20261222-0817",updatedAt:"2026-12-22T08:17:00+08:00",missing:[],items:[item]};
const roots:string[]=[];
async function store(){const root=await fs.mkdtemp(path.join(os.tmpdir(),"daily-topics-"));roots.push(root);return new DailyTopicStore(root);}
afterEach(async()=>{await Promise.all(roots.splice(0).map(root=>fs.rm(root,{recursive:true,force:true})));});

describe("每日选题数据",()=>{
  it("拒绝未知版本、重复标识和非 HTTPS 来源",()=>{
    expect(issueSchema.safeParse(issue).success).toBe(true);
    for(const bad of [{...issue,schemaVersion:2},{...issue,items:[item,item]},{...issue,items:[{...item,url:"javascript:alert(1)"}]}])expect(issueSchema.safeParse(bad).success).toBe(false);
  });
  it("刷新后保留编辑快照，取消收藏不删除稿件，交接固定版本且幂等",async()=>{
    const s=await store();await s.refresh(async()=>issueSchema.parse(issue));
    let saved=await s.save({itemId:item.id,expectedRevision:0,favorite:true,scriptDraft:"我的稿件"});
    const handoff=await s.handoff({itemId:item.id,expectedRevision:saved.revision});
    expect((await s.handoff({itemId:item.id,expectedRevision:saved.revision})).id).toBe(handoff.id);
    await s.refresh(async()=>issueSchema.parse({...issue,issueId:"next",items:[{...item,id:"news-2"}]}));
    saved=await s.save({itemId:item.id,expectedRevision:saved.revision,favorite:false,scriptDraft:""});
    expect(saved.scriptDraft).toBe("");
    expect((await s.getHandoff(handoff.id))?.scriptDraft).toBe("我的稿件");
    const reopened=new DailyTopicStore(s.directory);
    expect((await reopened.library())[0].itemSnapshot.title).toBe("一个科学发现");
    expect((await reopened.library())[0].favorite).toBe(false);
  });
  it("并发版本冲突不会覆盖新编辑，多个 store 实例也串行保存",async()=>{
    const s=await store();await s.refresh(async()=>issueSchema.parse(issue));
    const other=new DailyTopicStore(s.directory);
    const results=await Promise.allSettled([s.save({itemId:item.id,expectedRevision:0,scriptDraft:"first"}),other.save({itemId:item.id,expectedRevision:0,scriptDraft:"second"})]);
    expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(1);
    expect(results.filter(r=>r.status==="rejected")).toHaveLength(1);
    expect((await s.library())[0].revision).toBe(1);
    await expect(s.handoff({itemId:item.id,expectedRevision:0})).rejects.toThrow();
  });
  it("读取失败保留上一期，并记录失败状态；初次失败保持空状态",async()=>{
    const s=await store();
    const fail=async()=>{throw new Error("上游暂不可用")};
    expect((await s.refresh(fail)).issue).toBeNull();
    await s.refresh(async()=>issueSchema.parse(issue));
    const state=await s.refresh(fail);
    expect(state.issue?.issueId).toBe("20261222-0817");expect(state.error).toBeTruthy();
  });
  it("拒绝跳转、过大数据及坏 JSON，不接受任意来源地址",async()=>{
    await expect(readRemoteIssue(async()=>new Response("{}",{status:404}))).rejects.toThrow();
    await expect(readRemoteIssue(async()=>new Response("{broken"))).rejects.toThrow();
    await expect(readRemoteIssue(async()=>new Response("x".repeat(1_048_577)))).rejects.toThrow();
    const result=await readRemoteIssue(async(url,options)=>{
      expect(String(url)).toBe("https://jax-0816.github.io/shizhi/issue.json");
      expect(options?.redirect).toBe("error");
      return new Response(JSON.stringify(issue));
    });
    expect(result.items[0].title).toBe("一个科学发现");
  });
  it("打开详情固定资料版本，期间刷新不能把编辑稿绑定到另一份资料",async()=>{
    const s=await store();await s.refresh(async()=>issueSchema.parse(issue));
    const pinned=await s.open({itemId:item.id,issueId:issue.issueId,itemSnapshot:item});
    await s.refresh(async()=>issueSchema.parse({...issue,issueId:"next",items:[{...item,title:"新的题目"}]}));
    const saved=await s.save({itemId:item.id,expectedRevision:pinned.revision,scriptDraft:"针对原资料的稿"});
    expect(saved.itemSnapshot.title).toBe("一个科学发现");
    expect((await s.handoff({itemId:item.id,expectedRevision:saved.revision})).item.title).toBe("一个科学发现");
    expect((await s.library())[0].handoffId).toBeTruthy();
    await expect(s.open({itemId:"new",issueId:issue.issueId,itemSnapshot:item})).rejects.toThrow();
  });
  it("损坏的可重建缓存不阻断用户库，更新能恢复；坏私有库不能当作空库覆盖",async()=>{
    const s=await store();await s.refresh(async()=>issueSchema.parse(issue));
    await s.save({itemId:item.id,expectedRevision:0,scriptDraft:"重要稿件"});
    await fs.writeFile(path.join(s.directory,"latest.json"),"{bad");
    expect((await s.state()).error).toBeTruthy();
    expect((await s.library())[0].scriptDraft).toBe("重要稿件");
    expect((await s.refresh(async()=>issueSchema.parse(issue))).issue?.issueId).toBe(issue.issueId);
    await fs.writeFile(path.join(s.directory,"library.json"),"null");
    await expect(s.save({itemId:item.id,expectedRevision:0,scriptDraft:"覆盖"})).rejects.toThrow();
    expect(await fs.readFile(path.join(s.directory,"library.json"),"utf8")).toBe("null");
  });
  it("回收崩溃进程遗留的过期锁，仍可保存",async()=>{
    const s=await store();await s.refresh(async()=>issueSchema.parse(issue));
    const lock=path.join(s.directory,".write-lock");await fs.mkdir(lock);
    const old=new Date(Date.now()-60000);await fs.utimes(lock,old,old);
    expect((await s.save({itemId:item.id,expectedRevision:0,favorite:true})).favorite).toBe(true);
  });
  it("打开前资料变化时拒绝绑定，收藏更新不会覆盖已保存草稿",async()=>{
    const s=await store();await s.refresh(async()=>issueSchema.parse({...issue,items:[{...item,title:"修改后的科学发现"}]}));
    await expect(s.open({itemId:item.id,issueId:issue.issueId,itemSnapshot:item})).rejects.toThrow();
    const saved=await s.save({itemId:item.id,expectedRevision:0,scriptDraft:"原始已保存稿",favorite:true});
    const toggled=await s.save({itemId:item.id,expectedRevision:saved.revision,favorite:false});
    expect(toggled.scriptDraft).toBe("原始已保存稿");
  });
});
