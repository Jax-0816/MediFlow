import { existsSync,readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe,expect,it } from "vitest";
import type { Article } from "@/lib/schemas";
import type { CalendarItem } from "@/components/admin/workspaces/production/types";
import {
  filterArticleLibrary,
  getNextEnabledTabId,
  reconcileArticleCalendar,
  reconcileSavedArticle,
  summarizePublishing,
} from "@/components/admin/workspaces/operations";

const root=resolve(import.meta.dirname,"..");
const read=(path:string)=>{
  try{return readFileSync(resolve(root,path),"utf8")}catch{return ""};
};

describe("publishing workspace migration contracts",()=>{
  it("wires the publishing route to its standalone home",()=>{
    const route=read("app/admin/publishing/page.tsx");

    expect(route).toContain('import { PublishingHome } from "@/components/admin/workspaces/publishing/PublishingHome"');
    expect(route).toContain("<PublishingHome/>");
    expect(route).not.toContain("发布工作区正在迁移");
  });

  it("loads only calendar and articles before the independent video queue",()=>{
    const workspace=read("components/admin/workspaces/publishing/PublishingHome.tsx");
    const initialLoad=workspace.match(/async function loadWorkspace\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";
    const endpoints=[...initialLoad.matchAll(/jsonFetch<[^>]+>\("([^"]+)"/g)].map(match=>match[1]);

    expect(endpoints).toEqual([
      "/api/admin/calendar",
      "/api/admin/articles",
    ]);
  });

  it("preserves calendar add, edit, channel, status, save, and delete operations",()=>{
    const calendar=read("components/admin/workspaces/publishing/PublishingCalendar.tsx");

    expect(calendar).toContain("crypto.randomUUID()");
    expect(calendar).toContain('jsonFetch("/api/admin/calendar"');
    expect(calendar).toContain('method:"PUT"');
    expect(calendar).toContain("onChange(next)");
    expect(calendar).toContain("onBlur={()=>save(items)}");
    expect(calendar).toContain("items.filter(item=>item.id!==id)");
    expect(calendar).toContain("<option>公众号</option>");
    expect(calendar).toContain("<option>小红书</option>");
    expect(calendar).toContain("<option>知乎</option>");
    expect(calendar).toContain("<option>草稿</option>");
    expect(calendar).toContain("<option>待发布</option>");
    expect(calendar).toContain("<option>已发布</option>");
  });

  it("serializes calendar saves and reconciles the latest failed revision visibly",()=>{
    const calendar=read("components/admin/workspaces/publishing/PublishingCalendar.tsx");

    expect(calendar).toContain("createSerializedRevisionQueue");
    expect(calendar).toContain('jsonFetch<CalendarResponse>("/api/admin/calendar")');
    expect(calendar).toContain("revision.commit");
    expect(calendar).toContain('role="alert"');
    expect(calendar).toContain("saveError");
  });

  it("keeps the overview and pending queue read-only",()=>{
    const workspace=read("components/admin/workspaces/publishing/PublishingHome.tsx");

    expect(workspace).toContain("发布运营概览");
    expect(workspace).toContain("待发布队列");
    expect(workspace).not.toContain("/api/admin/publish");
    expect(workspace).not.toContain("autoPublish");
  });
});

describe("asset workspace migration contracts",()=>{
  it("wires the asset route to its standalone home",()=>{
    const route=read("app/admin/assets/page.tsx");

    expect(route).toContain('import { AssetHome } from "@/components/admin/workspaces/assets/AssetHome"');
    expect(route).toContain("<AssetHome/>");
    expect(route).not.toContain("资产工作区正在迁移");
  });

  it("loads only articles, skills, and calendar before the videos tab is opened",()=>{
    const workspace=read("components/admin/workspaces/assets/AssetHome.tsx");
    const initialLoad=workspace.match(/async function loadWorkspace\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";
    const endpoints=[...initialLoad.matchAll(/jsonFetch<[^>]+>\("([^"]+)"/g)].map(match=>match[1]);

    expect(endpoints).toEqual([
      "/api/admin/articles",
      "/api/admin/skills",
      "/api/admin/calendar",
    ]);
  });

  it("keeps article search, every status, new/edit, and the production editor",()=>{
    const library=read("components/admin/workspaces/assets/ArticleLibrary.tsx");

    expect(library).toContain('import { ArticleEditor } from "@/components/admin/workspaces/production/ArticleEditor"');
    expect(library).toContain("<ArticleEditor");
    expect(library).toContain("blankArticle()");
    expect(library).toContain("setEditing(article)");
    expect(library).toContain("contentStatusLabels");
    expect(library).toContain('"idea","draft","review","scheduled","published","archived"');
    expect(library).toContain("搜索标题、摘要、标签或正文");
  });

  it("locks non-article tabs while the article editor is active",()=>{
    const workspace=read("components/admin/workspaces/assets/AssetHome.tsx");
    const library=read("components/admin/workspaces/assets/ArticleLibrary.tsx");

    expect(workspace).toContain("onEditingChange={setArticleEditing}");
    expect(workspace).toContain('disabled={articleEditing&&id!=="articles"}');
    expect(workspace).toContain('role="status"');
    expect(workspace).toContain("请先使用编辑器内的“返回”");
    expect(library).toContain("onEditingChange");
    expect(library).toContain("reconcileSavedArticle(items,article,originalEditingSlug)");
  });

  it("implements labelled tab/panel relationships and roving keyboard focus",()=>{
    const workspace=read("components/admin/workspaces/assets/AssetHome.tsx");

    expect(workspace).toContain('id={`asset-tab-${id}`}');
    expect(workspace).toContain('aria-controls={`asset-panel-${id}`}');
    expect(workspace).toContain("tabIndex={section===id?0:-1}");
    expect(workspace).toContain("getNextEnabledTabId");
    expect(workspace).toContain("onKeyDown");
    expect(workspace).toContain('role="tabpanel"');
    expect(workspace).toContain('id={`asset-panel-${section}`}');
    expect(workspace).toContain('aria-labelledby={`asset-tab-${section}`}');
  });

  it("keeps Skill downloads and repository instructions",()=>{
    const library=read("components/admin/workspaces/assets/SkillLibrary.tsx");

    expect(library).toContain('href={`/downloads/${skill.slug}.zip`}');
    expect(library).toContain("content/skills");
    expect(library).toContain("SKILL.md");
    expect(library).toContain("npm run skills:pack");
    expect(library).toContain("完整 front matter");
  });

  it("keeps media upload endpoint and file constraints",()=>{
    const library=read("components/admin/workspaces/assets/MediaLibrary.tsx");

    expect(library).toContain('jsonFetch<{path:string}>("/api/admin/upload"');
    expect(library).toContain('method:"POST"');
    expect(library).toContain('accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"');
    expect(library).toContain("单个文件不超过 8MB");
  });
});

describe("settings workspace migration contracts",()=>{
  it("wires the settings route to the extracted workspace",()=>{
    const route=read("app/admin/settings/page.tsx");

    expect(route).toContain('import { SettingsWorkspace } from "@/components/admin/workspaces/settings/SettingsWorkspace"');
    expect(route).toContain("<SettingsWorkspace/>");
    expect(route).not.toContain("设置模块正在迁移");
  });

  it("loads only git and system status and preserves GitHub Desktop action",()=>{
    const workspace=read("components/admin/workspaces/settings/SettingsWorkspace.tsx");
    const initialLoad=workspace.match(/async function loadWorkspace\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";
    const endpoints=[...initialLoad.matchAll(/jsonFetch<[^>]+>\("([^"]+)"/g)].map(match=>match[1]);

    expect(endpoints).toEqual([
      "/api/admin/git",
      "/api/admin/system",
    ]);
    expect(workspace).toContain('jsonFetch("/api/admin/github-desktop"');
    expect(workspace).toContain('method:"POST"');
    expect(workspace).toContain("ADMIN_PASSWORD");
    expect(workspace).toContain("SESSION_SECRET");
    expect(workspace).toContain("AI_API_KEY");
    expect(workspace).toContain("跨设备清单");
  });

  it("warns local users to push before switching computers and pull before starting elsewhere",()=>{
    const workspace=read("components/admin/workspaces/settings/SettingsWorkspace.tsx");

    expect(workspace).toContain("换电脑前");
    expect(workspace).toContain("push");
    expect(workspace).toContain("新电脑开始前");
    expect(workspace).toContain("pull");
    expect(workspace).not.toContain('exec("git",["push"');
    expect(workspace).not.toContain('exec("git",["pull"');
  });
});

describe("legacy monolith removal contract",()=>{
  it("removes AdminApp after all routes use standalone workspaces",()=>{
    expect(existsSync(resolve(root,"components/AdminApp.tsx"))).toBe(false);

    const routeSources=[
      "app/admin/page.tsx",
      "app/admin/intelligence/page.tsx",
      "app/admin/production/page.tsx",
      "app/admin/production/create/page.tsx",
      "app/admin/publishing/page.tsx",
      "app/admin/assets/page.tsx",
      "app/admin/settings/page.tsx",
    ].map(read).join("\n");
    expect(routeSources).not.toContain("AdminApp");
  });
});

describe("operations summary helpers",()=>{
  const article=(slug:string,status:Article["status"],updatedAt:string):Article=>({
    title:`Article ${slug}`,
    slug,
    summary:`Summary for ${slug}`,
    cover:"",
    category:"AI 电商",
    tags:["AI"],
    status,
    createdAt:updatedAt,
    updatedAt,
    publishedAt:"",
    seoTitle:"",
    seoDescription:"",
    body:`Body for ${slug}`,
    channels:{wechat:"",xiaohongshu:"",zhihu:""},
  });
  const articles=[
    article("older-draft","draft","2026-07-20T00:00:00.000Z"),
    article("review-item","review","2026-07-22T00:00:00.000Z"),
    article("newer-draft","draft","2026-07-23T00:00:00.000Z"),
    article("published-item","published","2026-07-21T00:00:00.000Z"),
  ];
  const calendar:CalendarItem[]=[
    {id:"3",title:"Done",date:"2026-07-25",channel:"知乎",status:"已发布"},
    {id:"2",title:"Later",date:"2026-07-27",channel:"小红书",status:"待发布"},
    {id:"1",title:"Next",date:"2026-07-26",channel:"公众号",status:"草稿"},
  ];

  it("summarizes loaded publishing data and orders the pending queue by date",()=>{
    expect(summarizePublishing(articles,calendar)).toEqual({
      articleCount:4,
      publishedArticleCount:1,
      scheduledArticleCount:0,
      calendarCount:3,
      pendingCount:2,
      pendingQueue:[calendar[2],calendar[1]],
    });
  });

  it("filters every article status and searches legacy metadata/body fields",()=>{
    expect(filterArticleLibrary(articles,"draft","")).toEqual([
      articles[2],
      articles[0],
    ]);
    expect(filterArticleLibrary(articles,"all","review")).toEqual([articles[1]]);
    expect(filterArticleLibrary(articles,"all","审核")).toEqual([articles[1]]);
    expect(filterArticleLibrary(articles,"all","Body for published")).toEqual([articles[3]]);
    expect(filterArticleLibrary(articles,"archived","")).toEqual([]);
  });

  it("replaces a renamed article and removes stale rows for both original and returned slugs",()=>{
    const saved={...articles[0],slug:"renamed-draft",title:"Renamed"};
    const returnedSlugDuplicate={...articles[1],slug:"renamed-draft"};

    expect(reconcileSavedArticle(
      [articles[0],returnedSlugDuplicate,articles[2]],
      saved,
      "older-draft",
    )).toEqual([saved,articles[2]]);
  });

  it("prepends a newly saved article when no existing slug matches",()=>{
    const saved={...articles[0],slug:"brand-new"};

    expect(reconcileSavedArticle(articles,saved,"")).toEqual([saved,...articles]);
  });

  it("updates calendar tasks through stable article linkage after a title and slug rename",()=>{
    const input:CalendarItem[]=[
      {
        id:"linked",
        title:"Article older-draft",
        date:"2026-07-25",
        channel:"公众号",
        status:"草稿",
      },
      {
        id:"legacy",
        title:"Article older-draft",
        date:"2026-07-25",
        channel:"知乎",
        status:"草稿",
      },
    ];
    const snapshot=structuredClone(input);
    const saved={...articles[0],slug:"renamed-draft",title:"Renamed"};

    const next=reconcileArticleCalendar({
      items:input,
      article:saved,
      linkedTitle:"Article older-draft",
      platforms:["wechat","zhihu"],
      date:"2026-07-30",
      status:"待发布",
      createId:()=>"unused",
    });

    expect(next).toHaveLength(2);
    expect(next).toEqual([
      {
        ...input[0],
        title:"Renamed",
        date:"2026-07-30",
        status:"待发布",
        mediaType:"article",
      },
      {
        ...input[1],
        title:"Renamed",
        date:"2026-07-30",
        status:"待发布",
        mediaType:"article",
      },
    ]);
    expect(input).toEqual(snapshot);
    expect(next[0]).not.toBe(input[0]);
    expect(next[1]).not.toBe(input[1]);
  });

  it("creates a linked task while cloning every existing calendar object",()=>{
    const input:CalendarItem[]=[calendar[0],calendar[1]];
    const saved={...articles[0],slug:"brand-new",title:"Brand new"};

    const next=reconcileArticleCalendar({
      items:input,
      article:saved,
      linkedTitle:"",
      platforms:["xiaohongshu"],
      date:"2026-07-31",
      status:"草稿",
      createId:()=>"new-task",
    });

    expect(next).toEqual([
      input[0],
      input[1],
      {
        id:"new-task",
        title:"Brand new",
        date:"2026-07-31",
        channel:"小红书",
        status:"草稿",
        mediaType:"article",
      },
    ]);
    expect(next[0]).not.toBe(input[0]);
    expect(next[1]).not.toBe(input[1]);
  });

  it("never rewrites a video task that shares an article title and channel",()=>{
    const videoTask:CalendarItem={
      id:"video-task",
      title:"Article older-draft",
      date:"2026-08-01",
      channel:"小红书",
      status:"待发布",
      mediaType:"video",
      videoProjectId:"source-video",
    };

    const next=reconcileArticleCalendar({
      items:[videoTask],
      article:{title:"Article older-draft"},
      linkedTitle:"Article older-draft",
      platforms:["xiaohongshu"],
      date:"2026-08-02",
      status:"草稿",
      createId:()=>"article-task",
    });

    expect(next).toEqual([
      videoTask,
      {
        id:"article-task",
        title:"Article older-draft",
        date:"2026-08-02",
        channel:"小红书",
        status:"草稿",
        mediaType:"article",
      },
    ]);
  });
});

describe("production article editor integration contracts",()=>{
  it("reconciles a renamed save against both the editing and returned slugs",()=>{
    const workspace=read("components/admin/workspaces/production/ProductionHome.tsx");

    expect(workspace).toContain(
      'import { reconcileSavedArticle } from "@/components/admin/workspaces/operations"',
    );
    expect(workspace).toContain('const originalEditingSlug=editing?.slug||""');
    expect(workspace).toContain("reconcileSavedArticle(items,article,originalEditingSlug)");
  });

  it("flushes the article before persisting a cloned calendar and applies only after success",()=>{
    const editor=read("components/admin/workspaces/production/ArticleEditor.tsx");
    const sync=editor.match(/async function syncToCalendar\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";
    const flushIndex=sync.indexOf("await save(false)");
    const buildIndex=sync.indexOf("reconcileArticleCalendar");
    const persistIndex=sync.indexOf("await persistThenApply");

    expect(editor).toContain("resolveEditorExit");
    expect(editor).toContain("reconcileArticleCalendar");
    expect(editor).toContain("persistThenApply");
    expect(flushIndex).toBeGreaterThanOrEqual(0);
    expect(buildIndex).toBeGreaterThan(flushIndex);
    expect(persistIndex).toBeGreaterThan(buildIndex);
    expect(sync).toContain("onCalendarChange(next)");
    expect(sync).toContain("setCalendarSyncError");
    expect(editor).toContain('role="alert"');
  });

  it("requires confirmation before discarding a meaningful invalid new draft",()=>{
    const editor=read("components/admin/workspaces/production/ArticleEditor.tsx");
    const returnToList=editor.match(/async function returnToList\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";

    expect(returnToList).toContain('action==="confirm-discard"');
    expect(returnToList).toContain("window.confirm");
    expect(returnToList).toContain("if(savedArticle)onClose()");
  });
});

describe("accessible tab navigation helper",()=>{
  const tabs=[
    {id:"articles",disabled:false},
    {id:"media",disabled:true},
    {id:"skills",disabled:false},
  ] as const;

  it("wraps ArrowLeft and ArrowRight while skipping disabled tabs",()=>{
    expect(getNextEnabledTabId(tabs,"articles","ArrowRight")).toBe("skills");
    expect(getNextEnabledTabId(tabs,"skills","ArrowRight")).toBe("articles");
    expect(getNextEnabledTabId(tabs,"articles","ArrowLeft")).toBe("skills");
  });

  it("moves Home and End to the first and last enabled tabs",()=>{
    expect(getNextEnabledTabId(tabs,"skills","Home")).toBe("articles");
    expect(getNextEnabledTabId(tabs,"articles","End")).toBe("skills");
  });

  it("ignores unrelated keys and keeps the current tab",()=>{
    expect(getNextEnabledTabId(tabs,"articles","Enter")).toBe("articles");
  });
});
