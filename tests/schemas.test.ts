import { describe,expect,it } from "vitest";
import { articleSchema,aiResultSchema,skillSchema } from "@/lib/schemas";
import { isPublished,safeJoin,slugify } from "@/lib/security";

const date="2026-07-13T08:00:00.000Z";
describe("content contracts",()=>{
  it("validates a complete article",()=>{expect(articleSchema.parse({title:"有效标题",slug:"valid-slug",summary:"这是一段长度足够的文章摘要内容",cover:"",category:"AI 电商",tags:["AI"],status:"draft",createdAt:date,updatedAt:date,publishedAt:"",seoTitle:"",seoDescription:"",body:"正文"}).slug).toBe("valid-slug")});
  it("rejects unsafe or duplicate-looking slugs",()=>{expect(()=>articleSchema.parse({title:"标题",slug:"../bad",summary:"这是一段长度足够的文章摘要内容",category:"AI",tags:[],status:"draft",createdAt:date,updatedAt:date,publishedAt:"",body:"正文"})).toThrow()});
  it("validates skill versions",()=>{expect(()=>skillSchema.parse({name:"测试 Skill",slug:"test-skill",summary:"这是一段长度足够的 Skill 摘要",version:"latest",category:"内容",compatibility:["Codex"],author:"MediFlow",license:"MIT",updatedAt:date,status:"published",body:"说明"})).toThrow()});
  it("normalizes structured AI results",()=>{expect(aiResultSchema.parse({body:"结果"}).tags).toEqual([])});
});
describe("security and publishing",()=>{
  it("blocks traversal",()=>expect(()=>safeJoin("/tmp/root","../secret")).toThrow());
  it("publishes only reached dates",()=>{expect(isPublished("published",date,new Date("2026-07-14"))).toBe(true);expect(isPublished("published","2026-07-15T00:00:00.000Z",new Date("2026-07-14"))).toBe(false);expect(isPublished("draft",date,new Date("2026-07-14"))).toBe(false)});
  it("creates stable slugs",()=>expect(slugify("  AI Commerce Agent! ")).toBe("ai-commerce-agent"));
});
