import fs from "node:fs";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { VideoProject } from "@/lib/schemas";
import { scheduleRenderedVideoProject } from "@/lib/video/publishing";

const root = resolve(import.meta.dirname, "..");
const read = (file: string) => {
  try {
    return readFileSync(resolve(root, file), "utf8");
  } catch {
    return "";
  }
};

const now = "2026-07-30T08:00:00.000Z";

function makeProject(status: VideoProject["status"] = "rendered"): VideoProject {
  return {
    id: "source-video",
    articleSlug: "source-article",
    articleTitle: "源文章",
    title: "源文章竖屏视频",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    fps: 30,
    status,
    styleDirection: "纪实电影感",
    scenes: Array.from({ length: 6 }, (_, index) => ({
      id: `scene-${index + 1}`,
      order: index + 1,
      caption: `第 ${index + 1} 幕`,
      narration: `第 ${index + 1} 幕旁白`,
      imagePrompt: `第 ${index + 1} 幕画面`,
      imageFile: `scene-${index + 1}.jpg`,
      durationFrames: 150,
      shotRecipe: "slow-push-in",
      motion: "push-in",
    })),
    narrationFile: "",
    bgmFile: "",
    outputFile: "final.mp4",
    error: "",
    createdAt: now,
    updatedAt: now,
  };
}

describe("video assets workspace", () => {
  it("loads video metadata as a fourth asset type and links back to production", () => {
    const home = read("components/admin/workspaces/assets/AssetHome.tsx");
    const library = read("components/admin/workspaces/assets/VideoLibrary.tsx");

    const initialLoad=home.match(/async function loadWorkspace\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";
    const videoLoad=home.match(/async function loadVideos\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";
    expect(initialLoad).not.toContain("/api/admin/video-projects");
    expect(videoLoad).toContain('jsonFetch<VideoProjectResponse>("/api/admin/video-projects")');
    expect(home).toContain('["videos","视频项目"');
    expect(home).toContain("<VideoLibrary items={videoProjects}/>");
    expect(home).toContain('videoState==="error"');
    expect(home).toContain("视频项目加载失败");
    expect(library).toContain('href={`/admin/production/video/${project.id}`}');
    expect(library).toContain('href={`/api/admin/video-projects/${project.id}/output`}');
    expect(library).toContain("项目文件和媒体素材保存在本机私有目录");
  });
});

describe("manual video publishing handoff", () => {
  it("creates one stable manual calendar task and moves only rendered work to scheduled", () => {
    const project = makeProject();
    const first = scheduleRenderedVideoProject(project, [], {
      channel: "视频号",
      date: "2026-08-02",
    }, "2026-07-30T09:00:00.000Z", () => "11111111-1111-4111-8111-111111111111");

    expect(first.item).toMatchObject({
      id: "11111111-1111-4111-8111-111111111111",
      title: "源文章竖屏视频",
      channel: "视频号",
      date: "2026-08-02",
      status: "待发布",
      mediaType: "video",
      videoProjectId: "source-video",
    });
    expect(first.project).toMatchObject({
      status: "scheduled",
      updatedAt: "2026-07-30T09:00:00.000Z",
    });

    const rescheduled = scheduleRenderedVideoProject(first.project, first.calendar, {
      channel: "抖音",
      date: "2026-08-05",
    }, "2026-07-30T10:00:00.000Z");
    expect(rescheduled.calendar).toHaveLength(1);
    expect(rescheduled.item).toMatchObject({ channel: "抖音", date: "2026-08-05" });
  });

  it("deduplicates video calendar rows and replaces unsafe or conflicting ids", () => {
    const matchingSafeId="22222222-2222-4222-8222-222222222222";
    const conflictingId="33333333-3333-4333-8333-333333333333";
    const calendar=[
      {id:conflictingId,title:"文章任务",date:"2026-08-01",channel:"公众号",status:"草稿"},
      {id:conflictingId,title:"旧视频一",date:"2026-08-01",channel:"视频号",status:"待发布",mediaType:"video",videoProjectId:"source-video"},
      {id:matchingSafeId,title:"旧视频二",date:"2026-08-03",channel:"抖音",status:"待发布",mediaType:"video",videoProjectId:"source-video"},
      {id:"legacy-fixed-id",title:"旧视频三",date:"2026-08-04",channel:"小红书",status:"待发布",mediaType:"video",videoProjectId:"source-video"},
    ];

    const scheduled=scheduleRenderedVideoProject(makeProject(),calendar,{
      channel:"小红书",
      date:"2026-08-06",
    },"2026-07-30T10:00:00.000Z",()=> "44444444-4444-4444-8444-444444444444");

    expect(scheduled.calendar.filter(item=>item.videoProjectId==="source-video")).toEqual([
      expect.objectContaining({id:matchingSafeId,date:"2026-08-06"}),
    ]);
    expect(scheduled.calendar[0]).toEqual(calendar[0]);
    expect(new Set(scheduled.calendar.map(item=>item.id)).size).toBe(scheduled.calendar.length);
  });

  it("rejects unrendered or published projects and never accepts a client publication status", () => {
    expect(() => scheduleRenderedVideoProject(makeProject("ready"), [], {
      channel: "视频号",
      date: "2026-08-02",
    })).toThrow("渲染完成");
    expect(() => scheduleRenderedVideoProject(makeProject("published"), [], {
      channel: "视频号",
      date: "2026-08-02",
    })).toThrow("不能重新排期");
    expect(() => scheduleRenderedVideoProject(makeProject(), [], {
      channel: "视频号",
      date: "2026-08-02",
      status: "published",
    } as never)).toThrow();
  });

  it("loads publishable video projects and keeps the action explicitly manual", () => {
    const home = read("components/admin/workspaces/publishing/PublishingHome.tsx");
    const calendar = read("components/admin/workspaces/publishing/PublishingCalendar.tsx");

    const initialLoad=home.match(/async function loadWorkspace\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";
    const videoLoad=home.match(/async function loadVideos\(\)\{([\s\S]*?)\n  \}/)?.[1]??"";
    expect(initialLoad).not.toContain("/api/admin/video-projects");
    expect(videoLoad).toContain('jsonFetch<VideoProjectResponse>("/api/admin/video-projects")');
    expect(home).toContain('videoState==="error"');
    expect(home).toContain("视频队列加载失败");
    expect(home).toContain('["rendered","scheduled","published"].includes(project.status)');
    expect(home).toContain("/schedule");
    expect(home).toContain("加入人工发布排期");
    expect(home).not.toContain("autoPublish");
    expect(home).not.toContain('status:"published"');
    expect(calendar).toContain('const channels=["公众号","小红书","知乎","视频号","抖音"]');
    expect(calendar).toContain("<option>视频号</option><option>抖音</option>");
  });
});

describe("video public separation", () => {
  it("keeps local video binaries ignored and out of public route consumers", () => {
    expect(read(".gitignore")).toContain("/.mediflow/");
    expect(resolve(root, ".mediflow", "video-projects").startsWith(resolve(root, "public"))).toBe(false);

    const publicRouteRoots = ["app/page.tsx", "app/articles", "app/skills", "app/rss.xml", "app/sitemap.ts"];
    const sourceFiles: string[] = [];
    const visit = (entry: string) => {
      const absolute = resolve(root, entry);
      if (!fs.existsSync(absolute)) return;
      const stat = fs.statSync(absolute);
      if (stat.isFile()) {
        sourceFiles.push(absolute);
        return;
      }
      for (const child of readdirSync(absolute)) visit(resolve(entry, child));
    };
    publicRouteRoots.forEach(visit);
    const publicSources = sourceFiles.map((file) => readFileSync(file, "utf8")).join("\n");

    expect(publicSources).not.toContain("videoProjectStore");
    expect(publicSources).not.toContain(".mediflow");
    expect(readdirSync(resolve(root, "public"))).not.toContain("video-projects");
  });
});
