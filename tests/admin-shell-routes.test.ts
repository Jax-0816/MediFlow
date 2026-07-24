import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe,expect,it } from "vitest";

const root=resolve(import.meta.dirname,"..");
const read=(path:string)=>readFileSync(resolve(root,path),"utf8");

describe("authenticated admin shell contract",()=>{
  it("keeps the production gate and wraps enabled routes with authentication and the shared shell",()=>{
    const layout=read("app/admin/layout.tsx");

    expect(layout).toContain('title:"创作工作台"');
    expect(layout).toContain("robots:{index:false,follow:false}");
    expect(layout).toContain('process.env.NODE_ENV!=="production"');
    expect(layout).toContain('process.env.ADMIN_ENABLED==="true"');
    expect(layout).toContain('process.env.NEXT_PUBLIC_ADMIN_ENABLED==="true"');
    expect(layout).toContain("<AuthGate>");
    expect(layout).toContain("<AdminShell>{children}</AdminShell>");
    expect(layout).toContain("工作台未在生产环境开放");
  });

  it("uses real workspace links, remembers navigation, and keeps Git status global",()=>{
    const shell=read("components/admin/shell/AdminShell.tsx");
    const switcher=read("components/admin/shell/WorkspaceSwitcher.tsx");

    expect(shell).toContain("usePathname()");
    expect(shell).toContain('jsonFetch<GitStatus>("/api/admin/git")');
    expect(shell).toContain("<WorkspaceSwitcher");
    expect(shell).toContain("<WorkspaceNav");
    expect(shell).toContain("<GlobalHeader");
    expect(switcher).toContain("ADMIN_WORKSPACES.map");
    expect(switcher).toContain("href={workspace.route}");
    expect(switcher).toContain("saveLastWorkspace(workspace.id)");
  });

  it("remembers every workspace pathname observed by the shared shell",()=>{
    const shell=read("components/admin/shell/AdminShell.tsx");

    expect(shell).toContain("resolveWorkspaceIdFromPathname");
    expect(shell).toContain("const workspaceId=resolveWorkspaceIdFromPathname(pathname)");
    expect(shell).toContain("if(workspaceId)saveLastWorkspace(workspaceId)");
    expect(shell).toContain("},[pathname])");
  });
});

describe("refreshable admin workspace routes",()=>{
  const routes=[
    "intelligence",
    "production",
    "production/create",
    "publishing",
    "assets",
    "settings",
  ];

  it.each(routes)("provides /admin/%s as a page module",(route)=>{
    expect(()=>read(`app/admin/${route}/page.tsx`)).not.toThrow();
  });

  it("resolves /admin to the remembered workspace with an accessible loading state",()=>{
    const entry=read("app/admin/page.tsx");

    expect(entry).toContain('"use client"');
    expect(entry).toContain("readLastWorkspace()");
    expect(entry).toContain("router.replace");
    expect(entry).toContain('role="status"');
    expect(entry).toContain('aria-live="polite"');
  });
});
