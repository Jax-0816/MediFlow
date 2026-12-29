import { describe,expect,it } from "vitest";
import { articleSchema,aiResultSchema,skillSchema } from "@/lib/schemas";
import { isPublished,safeJoin,slugify } from "@/lib/security";
import {
  getWorkflowMaxStep,
  makeDraftSlug,
  parseAiAngles,
  reconcileDraftIdentityForLineage,
  reconcileSelectedAngle,
  resolveDraftIdentity,
} from "@/lib/ai-workflow";
import { parseAiResponse } from "@/lib/ai-response";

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

describe("AI creation workflow",()=>{
  const base={topic:"商品评论选题",angles:["从高频痛点切入"],selectedAngle:"从高频痛点切入",outline:"一、问题背景\n二、分析方法",body:"这是一段足够长的正文，用来验证只有完成正文后才能进入平台版本步骤。正文需要经过人工复核，再生成不同平台的改写版本。",platformReviewed:false};
  it("extracts clean and unique candidate angles",()=>expect(parseAiAngles("1. **评论里的高频痛点**\n2、评论里的高频痛点\n- 用户原话如何变成标题")).toEqual(["评论里的高频痛点","用户原话如何变成标题"]));
  it("unlocks steps only after prerequisites are complete",()=>{expect(getWorkflowMaxStep({...base,topic:""})).toBe(0);expect(getWorkflowMaxStep({...base,angles:[],selectedAngle:"",outline:"",body:""})).toBe(0);expect(getWorkflowMaxStep(base)).toBe(5);expect(getWorkflowMaxStep({...base,platformReviewed:true})).toBe(6)});
  it("creates readable unique draft slugs",()=>expect(makeDraftSlug("AI Commerce 评论洞察",12345)).toBe("ai-commerce-9ix"));
  it("keeps the first saved draft identity stable on subsequent saves",()=>{
    expect(typeof resolveDraftIdentity).toBe("function");
    expect(resolveDraftIdentity("首次标题",null,date,12345)).toEqual({
      slug:"ai-commerce-9ix",
      createdAt:date,
      originalSlug:undefined,
    });
    expect(resolveDraftIdentity("修改后的标题",{slug:"ai-commerce-9ix",createdAt:date},"2026-07-24T01:00:00.000Z",99999)).toEqual({
      slug:"ai-commerce-9ix",
      createdAt:date,
      originalSlug:"ai-commerce-9ix",
    });
  });
  it("preserves a saved draft identity when topic or angle changes",()=>{
    const identity={slug:"ai-commerce-9ix",createdAt:date};
    expect(reconcileDraftIdentityForLineage(identity,"topic")).toBe(identity);
    expect(reconcileDraftIdentityForLineage(identity,"angle")).toBe(identity);
  });
  it("preserves a saved draft identity for downstream edits in the same lineage",()=>{
    const identity={slug:"ai-commerce-9ix",createdAt:date};
    expect(reconcileDraftIdentityForLineage(identity,"downstream")).toBe(identity);
  });
  it("invalidates a selection that no longer exists after angle edits",()=>{
    expect(typeof reconcileSelectedAngle).toBe("function");
    expect(reconcileSelectedAngle("保留角度",["保留角度","其他角度"])).toEqual({
      selectedAngle:"保留角度",
      invalidated:false,
    });
    expect(reconcileSelectedAngle("旧角度",["编辑后的角度","其他角度"])).toEqual({
      selectedAngle:"",
      invalidated:true,
    });
  });
  it("accepts fenced, nested and single-item AI JSON",()=>{
    expect(parseAiResponse('```json\n{"result":[{"title":"角度","body":"正文","tags":"AI 电商，小红书"}]}\n```')).toMatchObject({title:"角度",body:"正文",tags:["AI 电商","小红书"]});
  });
  it("maps compatible snake-case and content fields",()=>{
    expect(parseAiResponse('{"content":"正文","seo_title":"SEO","seo_description":"描述"}')).toMatchObject({body:"正文",seoTitle:"SEO",seoDescription:"描述"});
  });
  it("maps model-specific idea arrays into body text",()=>{
    expect(parseAiResponse('{"ideas":["角度一：智能客服","角度二：个性化推荐"]}').body).toBe("角度一：智能客服\n角度二：个性化推荐");
  });
  it("returns a readable error for invalid AI output",()=>expect(()=>parseAiResponse('[]')).toThrow("AI 返回内容结构不完整"));
});
