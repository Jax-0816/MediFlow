import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe,expect,it } from "vitest";
import * as productionHandoff from "@/lib/admin/handoff";
import type { RecommendedTopic } from "@/lib/admin/trend-types";

const root=resolve(import.meta.dirname,"..");
const read=(path:string)=>{
  try{return readFileSync(resolve(root,path),"utf8")}catch{return ""}
};

describe("production workspace route contracts",()=>{
  it("renders the standalone production home from the production route",()=>{
    const route=read("app/admin/production/page.tsx");

    expect(route).toContain('import { ProductionHome } from "@/components/admin/workspaces/production/ProductionHome"');
    expect(route).toContain("<ProductionHome/>");
    expect(route).not.toContain("生产工作区正在迁移");
  });

  it("wraps the URL-driven create workflow in a suspense boundary",()=>{
    const route=read("app/admin/production/create/page.tsx");

    expect(route).toContain('import { Suspense } from "react"');
    expect(route).toContain('import { ProductionCreateWorkflow } from "@/components/admin/workspaces/production/AIStudio"');
    expect(route).toContain("<Suspense");
    expect(route).toContain("<ProductionCreateWorkflow/>");
    expect(route).not.toContain("内容创建流程正在迁移");
  });
});

describe("production workspace loading contracts",()=>{
  it("loads only articles and calendar when production home mounts",()=>{
    const workspace=read("components/admin/workspaces/production/ProductionHome.tsx");
    const initialLoad=workspace.match(/async function loadWorkspace\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";
    const endpoints=[...initialLoad.matchAll(/jsonFetch<[^>]+>\("([^"]+)"/g)].map(match=>match[1]);

    expect(endpoints).toEqual([
      "/api/admin/articles",
      "/api/admin/calendar",
    ]);
  });

  it("resolves topicId on the authenticated creation API",()=>{
    const studio=read("components/admin/workspaces/production/AIStudio.tsx");

    expect(studio).toContain("useSearchParams()");
    expect(studio).toContain('searchParams.get("topicId")');
    const route=read("app/api/admin/creations/[[...segments]]/route.ts");
    expect(studio).toContain('"/api/admin/creations"');
    expect(route).toContain('readJson<RecommendedTopic[]>("topics.json",[])');
    expect(route).toContain("选题可能已被删除");
  });
});

describe("article editor migration contracts",()=>{
  it("preserves original-slug saves and the 1.5 second autosave guard",()=>{
    const editor=read("components/admin/workspaces/production/ArticleEditor.tsx");

    expect(editor).toContain("const original=useRef(article.slug)");
    expect(editor).toContain("originalSlug:previous?.slug||originalSlug||undefined");
    expect(editor).toContain("if(!original.current||form.title.length<2||form.summary.length<10||!form.slug||!form.body)return");
    expect(editor).toContain("setTimeout(()=>save(false,true),1500)");
  });

  it("preserves per-platform calendar sync through the calendar API",()=>{
    const editor=read("components/admin/workspaces/production/ArticleEditor.tsx");

    expect(editor).toContain("Object.entries(savedArticle.channels||{})");
    expect(editor).toContain('["wechat" as PlatformKey]');
    expect(editor).toContain('jsonFetch("/api/admin/calendar"');
    expect(editor).toContain('method:"PUT"');
    expect(editor).toContain("persistThenApply");
    expect(editor).toContain("reconcileArticleCalendar");
    expect(editor).toContain("onCalendarChange(next)");
  });

  it("flushes pending valid existing edits before Return closes the editor",()=>{
    const editor=read("components/admin/workspaces/production/ArticleEditor.tsx");

    expect(editor).toContain("resolveEditorExit");
    expect(editor).toContain("createVersionedSaveQueue");
    expect(editor).toContain("const savedArticle=await save(false");
    expect(editor).toContain("if(savedArticle)onClose()");
    expect(editor).not.toContain('<button onClick={onClose}>← 返回</button>');
  });
});

describe("AI studio migration contracts",()=>{
  it("keeps all seven workflow steps and generation task variants",()=>{
    const studio=read("components/admin/workspaces/production/AIStudio.tsx");
    const taskCalls=[...studio.matchAll(/generate\("(ideas|outline|article|metadata|rewrite|cover)"/g)]
      .map(match=>match[1]);

    expect(studio).toContain('const workflowSteps=["输入选题","扩展角度","选择角度","生成提纲","生成正文","平台版本","保存草稿"]');
    expect([...new Set(taskCalls)].sort()).toEqual(["article","cover","ideas","metadata","outline","rewrite"]);
    expect(studio).toContain('jsonFetch("/api/ai/generate"');
  });

  it("keeps stale-source warnings, human platform review, draft save, and cover copy",()=>{
    const studio=read("components/admin/workspaces/production/AIStudio.tsx");

    expect(studio).toContain("currentPlatformStale");
    expect(studio).toContain("metadataStale");
    expect(studio).toContain("setPlatformReviewed(true)");
    expect(studio).toContain("正文已核对");
    expect(studio).toContain("/api/admin/creations/${initialCreation.id}/article");
    expect(studio).toContain("navigator.clipboard.writeText(coverPrompt)");
  });

  it("updates a saved AI draft with stable identity instead of creating a duplicate",()=>{
    const studio=read("components/admin/workspaces/production/AIStudio.tsx");

    expect(studio).toContain("expectedRevision:session.revision,requestId,saveAsNew");
    expect(studio).toContain("saveRequest.current");
    expect(studio).toContain("setSavedDraftIdentity");
  });

  it("preserves draft identity on topic or angle changes until explicit new draft",()=>{
    const studio=read("components/admin/workspaces/production/AIStudio.tsx");
    const clearAfterAngles=studio.match(/function clearAfterAngles\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";
    const clearAfterAngle=studio.match(/function clearAfterAngle\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";

    expect(studio).toContain("reconcileDraftIdentityForLineage");
    expect(studio).toContain('resetDraftLineage("topic")');
    expect(clearAfterAngles).toContain('resetDraftLineage("angle")');
    expect(clearAfterAngle).toContain('resetDraftLineage("angle")');
  });

  it("invalidates downstream state when angle edits orphan the selection",()=>{
    const studio=read("components/admin/workspaces/production/AIStudio.tsx");

    expect(studio).toContain("reconcileSelectedAngle");
    expect(studio).toContain("if(reconciled.invalidated)");
    expect(studio).toContain("clearAfterAngles()");
  });
});

describe("article file replacement contract",()=>{
  it("writes the new article then removes the old slug without renaming old content over it",()=>{
    const content=read("lib/content.ts");

    expect(content).toContain("replaceAfterSuccessfulWrite");
    expect(content).not.toMatch(/fs\\.rename\\(safeJoin\\(ARTICLES, `\\$\\{originalSlug\\}\\.md`\\), file\\)/);
  });
});

describe("production topic resolver",()=>{
  const topics:RecommendedTopic[]=[
    {
      id:"topic-1",
      title:"从评论里提炼内容钩子",
      trendId:"trend-1",
      contentAngle:"用户痛点",
      aiScore:92,
      status:"已选择",
      createdAt:"2026-07-24T00:00:00.000Z",
    },
  ];
  const resolveProductionTopic=(productionHandoff as typeof productionHandoff&{
    resolveProductionTopic:(topicId:string|null,items:RecommendedTopic[])=>{initialTopic:string;warning:string};
  }).resolveProductionTopic;

  it("resolves an existing topic title",()=>{
    expect(typeof resolveProductionTopic).toBe("function");
    expect(resolveProductionTopic("topic-1",topics)).toEqual({
      initialTopic:"从评论里提炼内容钩子",
      warning:"",
    });
  });

  it("starts blank without a topic id",()=>{
    expect(typeof resolveProductionTopic).toBe("function");
    expect(resolveProductionTopic(null,topics)).toEqual({initialTopic:"",warning:""});
  });

  it("keeps manual creation available when the topic is missing",()=>{
    expect(typeof resolveProductionTopic).toBe("function");
    expect(resolveProductionTopic("deleted-topic",topics)).toEqual({
      initialTopic:"",
      warning:"这个选题可能已被删除或不存在。你仍然可以手动输入选题开始创作。",
    });
  });
});
