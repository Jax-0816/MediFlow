import { describe,expect,it } from "vitest";
import { scriptFor, creationSource } from "@/lib/daily-topics/creation";
import { aiRequestSchema } from "@/lib/schemas";
import { generationSystemPrompt } from "@/lib/ai-prompts";
const item={id:"evergreen-1",title:"为什么天空是蓝色",category:"科学趣闻" as const,source:"科学馆",url:"https://example.com/sky",date:"",kind:"常青知识",fact:"光的散射现象",why:"日常可见",angle:"先观察再解释",script:""};
const handoff={id:"h-1",item,scriptDraft:"我改过的稿件",entryRevision:1,createdAt:"2026-12-22T00:00:00.000Z"};
describe("选题进入创作",()=>{
  it("模板使用实际资料，已提供脚本优先",()=>{
    expect(scriptFor(item)).toContain("光的散射现象");
    expect(scriptFor({...item,script:"已有稿件"})).toBe("已有稿件");
  });
  it("角度、大纲、正文保留参考上下文，平台改写使用已确认正文",()=>{
    for(const task of ["ideas","outline","article"] as const){
      const source=creationSource(task,"当前确认内容",handoff);
      for(const value of ["当前确认内容","https://example.com/sky","光的散射现象","先观察再解释","我改过的稿件","科学趣闻"])expect(source).toContain(value);
    }
    expect(creationSource("rewrite","最终正文",handoff)).toBe("最终正文");
    expect(creationSource("ideas","新题目",null)).toBe("新题目");
    expect(()=>creationSource("article","字".repeat(30000),handoff)).toThrow();
  });
  it("知识内容使用通用编辑提示，旧入口仍为 AI 电商，非法领域拒绝",()=>{
    const normal=aiRequestSchema.parse({task:"ideas",source:"原始选题"});
    expect(normal.editorialDomain).toBe("ai-commerce");
    expect(generationSystemPrompt("ideas",normal.editorialDomain)).toContain("AI 电商");
    expect(generationSystemPrompt("ideas","general-knowledge")).not.toContain("AI 电商");
    expect(generationSystemPrompt("ideas","general-knowledge")).toContain("题材");
    expect(aiRequestSchema.safeParse({...normal,editorialDomain:"arbitrary"}).success).toBe(false);
  });
});
