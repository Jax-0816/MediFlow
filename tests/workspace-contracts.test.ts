import { describe,expect,it } from "vitest";
import { ADMIN_WORKSPACES,DEFAULT_WORKSPACE_ID,getWorkspace,isWorkspaceId,resolveWorkspaceId,workspaceIds } from "@/lib/admin/workspace-registry";
import { LAST_WORKSPACE_STORAGE_KEY,readLastWorkspace,resolveWorkspaceIdFromPathname,saveLastWorkspace,type StorageLike } from "@/lib/admin/workspace-memory";
import { buildProductionCreateHandoff,parseProductionCreateHandoff } from "@/lib/admin/handoff";

class MemoryStorage implements StorageLike {
  private values=new Map<string,string>();
  getItem(key:string){return this.values.get(key)??null}
  setItem(key:string,value:string){this.values.set(key,value)}
}

describe("admin workspace registry",()=>{
  it("defines the fixed workspace ids, routes, and production default",()=>{
    expect(workspaceIds).toEqual(["intelligence","production","publishing","assets"]);
    expect(ADMIN_WORKSPACES.map(workspace=>workspace.route)).toEqual(["/admin/intelligence","/admin/production","/admin/publishing","/admin/assets"]);
    expect(ADMIN_WORKSPACES.map(workspace=>workspace.label)).toEqual(["趋势情报","内容生产","发布运营","资产管理"]);
    expect(DEFAULT_WORKSPACE_ID).toBe("production");
    expect(getWorkspace("assets").id).toBe("assets");
  });

  it("recognizes only registered workspace ids and falls back to production",()=>{
    expect(isWorkspaceId("intelligence")).toBe(true);
    expect(isWorkspaceId("dashboard")).toBe(false);
    expect(resolveWorkspaceId("publishing")).toBe("publishing");
    expect(resolveWorkspaceId("dashboard")).toBe("production");
    expect(resolveWorkspaceId(undefined)).toBe("production");
  });
});

describe("last workspace memory",()=>{
  it("resolves workspace route pathnames, including nested handoff routes",()=>{
    expect(ADMIN_WORKSPACES.map(workspace=>resolveWorkspaceIdFromPathname(workspace.route))).toEqual(workspaceIds);
    expect(resolveWorkspaceIdFromPathname("/admin/production/create")).toBe("production");
    expect(resolveWorkspaceIdFromPathname("/admin/intelligence/topic/selected")).toBe("intelligence");
  });

  it("does not resolve entry or settings pathnames as workspaces",()=>{
    expect(resolveWorkspaceIdFromPathname("/admin")).toBeNull();
    expect(resolveWorkspaceIdFromPathname("/admin/settings")).toBeNull();
    expect(resolveWorkspaceIdFromPathname("/admin/settings/profile")).toBeNull();
  });

  it("uses the stable storage key and restores only valid workspaces",()=>{
    const storage=new MemoryStorage();
    saveLastWorkspace("assets",storage);
    expect(LAST_WORKSPACE_STORAGE_KEY).toBe("mediflow:last-workspace");
    expect(readLastWorkspace(storage)).toBe("assets");

    storage.setItem(LAST_WORKSPACE_STORAGE_KEY,"unknown");
    expect(readLastWorkspace(storage)).toBe("production");
  });

  it("falls back safely when storage is unavailable or throws",()=>{
    const failing:StorageLike={getItem(){throw new Error("denied")},setItem(){throw new Error("denied")}};
    expect(readLastWorkspace()).toBe("production");
    expect(readLastWorkspace(failing)).toBe("production");
    expect(()=>saveLastWorkspace("intelligence",failing)).not.toThrow();
  });
});

describe("production create handoff",()=>{
  it("builds and parses a production create URL with an encoded topic id",()=>{
    const url=buildProductionCreateHandoff("topic / #1");
    expect(url).toBe("/admin/production/create?topicId=topic%20%2F%20%231");
    expect(parseProductionCreateHandoff(url)).toBe("topic / #1");
  });

  it("rejects missing or blank topic ids",()=>{
    expect(()=>buildProductionCreateHandoff(" ")).toThrow();
    expect(()=>parseProductionCreateHandoff("/admin/production/create")).toThrow();
    expect(()=>parseProductionCreateHandoff("/admin/production/create?topicId=%20%20")).toThrow();
  });
});
