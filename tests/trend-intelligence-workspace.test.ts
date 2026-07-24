import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe,expect,it } from "vitest";

const root=resolve(import.meta.dirname,"..");
const read=(path:string)=>{
  try{return readFileSync(resolve(root,path),"utf8")}catch{return ""}
};

describe("trend intelligence workspace migration contract",()=>{
  it("renders the standalone workspace from the intelligence route",()=>{
    const route=read("app/admin/intelligence/page.tsx");

    expect(route).toContain('import { TrendIntelligenceWorkspace } from "@/components/admin/workspaces/intelligence/TrendIntelligenceWorkspace"');
    expect(route).toContain("<TrendIntelligenceWorkspace/>");
    expect(route).not.toContain("情报工作区正在迁移");
  });

  it("loads only trends and topics when the authenticated workspace mounts",()=>{
    const workspace=read("components/admin/workspaces/intelligence/TrendIntelligenceWorkspace.tsx");
    const initialLoad=workspace.match(/async function loadWorkspace\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";
    const endpoints=[...initialLoad.matchAll(/jsonFetch<[^>]+>\("([^"]+)"/g)].map(match=>match[1]);

    expect(endpoints).toEqual([
      "/api/admin/trends",
      "/api/admin/topics",
    ]);
  });

  it("selects the topic before handing its id to production create",()=>{
    const workspace=read("components/admin/workspaces/intelligence/TrendIntelligenceWorkspace.tsx");

    expect(workspace).toContain('const saved=await updateTopicStatus(topic.id,"已选择");');
    expect(workspace).toContain("if(saved)router.push(buildProductionCreateHandoff(topic.id));");
    expect(workspace).not.toContain("buildProductionCreateHandoff(topic.title)");
  });
});
