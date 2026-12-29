import { afterEach,expect,it,vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
vi.mock("server-only",()=>({}));
const auth=vi.hoisted(()=>({requireAuth:vi.fn()}));
vi.mock("@/lib/auth",()=>auth);
const originalCwd=process.cwd();
const roots:string[]=[];
afterEach(async()=>{process.chdir(originalCwd);vi.resetModules();vi.restoreAllMocks();await Promise.all(roots.splice(0).map(root=>fs.rm(root,{recursive:true,force:true})));});
async function setup(){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),"daily-api-"));roots.push(root);process.chdir(root);vi.resetModules();
  const route=await import("@/app/api/admin/daily-topics/[[...segments]]/route");
  const {dailyTopicStore}=await import("@/lib/daily-topics/store");
  return {route,store:dailyTopicStore};
}
const context=(segments:string[]=[])=>({params:Promise.resolve({segments})});
const item={id:"science-1",title:"科学选题",category:"科学趣闻",source:"来源",url:"https://example.com/1",date:"",kind:"常青知识",fact:"事实",why:"理由",angle:"拍法",script:""};
it("未登录时所有读取和修改均拒绝且不创建数据",async()=>{
  const {route,store}=await setup();auth.requireAuth.mockRejectedValue(new Error("UNAUTHORIZED"));
  for(const [method,segments] of [["GET",[]],["GET",["library"]],["POST",["refresh"]],["POST",["open"]],["POST",["handoffs"]],["PUT",["library"]]] as const){
    const response=await route[method](new Request("http://localhost/api",{method}),context([...segments]));
    expect(response.status).toBe(401);
  }
  await expect(fs.access(store.directory)).rejects.toThrow();
});
it("认证 API 完成保存、固定版本交接和读取，并拒绝旧版本及坏请求",async()=>{
  const {route,store}=await setup();auth.requireAuth.mockResolvedValue(undefined);
  const {issueSchema}=await import("@/lib/daily-topics/schema");
  await store.refresh(async()=>issueSchema.parse({schemaVersion:1,issueId:"today",updatedAt:"2026-12-22T00:00:00Z",missing:[],items:[item]}));
  const request=(method:string,body:unknown)=>new Request("http://localhost/api",{method,body:JSON.stringify(body)});
  const opened=await route.POST(request("POST",{itemId:item.id,issueId:"today",itemSnapshot:item}),context(["open"]));
  expect(opened.status).toBe(200);
  expect((await opened.json()).entry.itemSnapshot).toEqual(item);
  const saved=await route.PUT(request("PUT",{itemId:item.id,expectedRevision:1,scriptDraft:"自己改的稿件"}),context(["library"]));
  expect(saved.status).toBe(200);
  expect((await saved.json()).entry.revision).toBe(2);
  expect((await route.PUT(request("PUT",{itemId:item.id,expectedRevision:0,scriptDraft:"旧稿"}),context(["library"]))).status).toBe(409);
  const created=await route.POST(request("POST",{itemId:item.id,expectedRevision:2}),context(["handoffs"]));
  const {handoff}=await created.json();
  const loaded=await route.GET(new Request("http://localhost/api"),context(["handoffs",handoff.id]));
  expect((await loaded.json()).handoff.scriptDraft).toBe("自己改的稿件");
  expect((await route.PUT(request("PUT",{itemId:"../outside",expectedRevision:0,favorite:true}),context(["library"]))).status).toBe(400);
  expect((await route.POST(request("POST",{}),context(["unknown"]))).status).toBe(404);
});
