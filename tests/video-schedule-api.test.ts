import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoProject } from "@/lib/schemas";

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  readJson: vi.fn(),
  writeJson: vi.fn(),
  store: {
    get: vi.fn(),
    save: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({ requireAuth: mocks.requireAuth }));
vi.mock("@/lib/content", () => ({ readJson: mocks.readJson, writeJson: mocks.writeJson }));
vi.mock("@/lib/video/project-store", () => ({ videoProjectStore: mocks.store }));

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

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAuth.mockResolvedValue(undefined);
  mocks.readJson.mockResolvedValue([]);
  mocks.writeJson.mockResolvedValue(undefined);
  mocks.store.get.mockResolvedValue(makeProject());
  mocks.store.save.mockImplementation(async (value) => value);
});

describe("video schedule action", () => {
  it("authenticates before reading or changing the video project", async () => {
    mocks.requireAuth.mockRejectedValueOnce(new Error("UNAUTHORIZED"));
    const { POST } = await import("@/app/api/admin/video-projects/[id]/schedule/route");
    const response = await POST(new Request("http://localhost", {
      method: "POST",
      body: JSON.stringify({ channel: "视频号", date: "2026-08-02" }),
    }), { params: Promise.resolve({ id: "source-video" }) });

    expect(response.status).toBe(401);
    expect(mocks.store.get).not.toHaveBeenCalled();
    expect(mocks.writeJson).not.toHaveBeenCalled();
    expect(mocks.store.save).not.toHaveBeenCalled();
  });

  it("creates a pending calendar task and persists only the server-derived scheduled status", async () => {
    const { POST } = await import("@/app/api/admin/video-projects/[id]/schedule/route");
    const response = await POST(new Request("http://localhost", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ channel: "小红书", date: "2026-08-02" }),
    }), { params: Promise.resolve({ id: "source-video" }) });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.item).toMatchObject({ status: "scheduled" });
    expect(payload.calendarItem).toMatchObject({
      status: "待发布",
      channel: "小红书",
      videoProjectId: "source-video",
    });
    expect(payload.calendar).toEqual([
      expect.objectContaining({status:"待发布",videoProjectId:"source-video"}),
    ]);
    expect(mocks.writeJson).toHaveBeenCalledWith("calendar.json", [
      expect.objectContaining({ status: "待发布", videoProjectId: "source-video" }),
    ]);
    expect(mocks.store.save).toHaveBeenCalledWith(expect.objectContaining({
      id: "source-video",
      status: "scheduled",
    }));
  });

  it("rejects a client-supplied publication status without writing either store", async () => {
    const { POST } = await import("@/app/api/admin/video-projects/[id]/schedule/route");
    const response = await POST(new Request("http://localhost", {
      method: "POST",
      body: JSON.stringify({
        channel: "视频号",
        date: "2026-08-02",
        status: "published",
      }),
    }), { params: Promise.resolve({ id: "source-video" }) });

    expect(response.status).toBe(400);
    expect(mocks.writeJson).not.toHaveBeenCalled();
    expect(mocks.store.save).not.toHaveBeenCalled();
  });

  it("restores the original project when the calendar write fails", async () => {
    const originalCalendar = [{
      id: "article-task",
      title: "原有图文任务",
      date: "2026-08-01",
      channel: "公众号",
      status: "草稿",
    }];
    mocks.readJson.mockResolvedValueOnce(originalCalendar);
    mocks.writeJson.mockRejectedValueOnce(new Error("calendar disk full"));
    const { POST } = await import("@/app/api/admin/video-projects/[id]/schedule/route");
    const response = await POST(new Request("http://localhost", {
      method: "POST",
      body: JSON.stringify({ channel: "视频号", date: "2026-08-02" }),
    }), { params: Promise.resolve({ id: "source-video" }) });

    expect(response.status).toBe(400);
    expect(mocks.writeJson).toHaveBeenCalledWith("calendar.json", [
      originalCalendar[0],
      expect.objectContaining({ videoProjectId: "source-video" }),
    ]);
    expect(mocks.store.save).toHaveBeenCalledTimes(2);
    expect(mocks.store.save).toHaveBeenNthCalledWith(1,expect.objectContaining({status:"scheduled"}));
    expect(mocks.store.save).toHaveBeenNthCalledWith(2,expect.objectContaining({status:"rendered"}));
  });

  it("returns an explicit recoverable error when project rollback also fails", async () => {
    mocks.writeJson.mockRejectedValueOnce(new Error("calendar disk full"));
    mocks.store.save
      .mockImplementationOnce(async value=>value)
      .mockRejectedValueOnce(new Error("project rollback failed"));
    const { POST } = await import("@/app/api/admin/video-projects/[id]/schedule/route");
    const response = await POST(new Request("http://localhost", {
      method: "POST",
      body: JSON.stringify({ channel: "视频号", date: "2026-08-02" }),
    }), { params: Promise.resolve({ id: "source-video" }) });
    const payload=await response.json();

    expect(response.status).toBe(500);
    expect(payload.error).toContain("项目已保留为已排期");
    expect(payload.error).toContain("重试");
    expect(mocks.store.save).toHaveBeenCalledTimes(2);
  });

  it("serializes concurrent scheduling through read and both writes", async () => {
    let project=makeProject();
    let calendar:Array<Record<string,unknown>>=[];
    let active=0;
    let maxActive=0;
    mocks.store.get.mockImplementation(async()=>{
      active+=1;
      maxActive=Math.max(maxActive,active);
      await new Promise(resolve=>setTimeout(resolve,5));
      active-=1;
      return structuredClone(project);
    });
    mocks.store.save.mockImplementation(async value=>{
      project=structuredClone(value);
      return structuredClone(value);
    });
    mocks.readJson.mockImplementation(async()=>structuredClone(calendar));
    mocks.writeJson.mockImplementation(async(_name,value)=>{
      calendar=structuredClone(value);
    });
    const { POST } = await import("@/app/api/admin/video-projects/[id]/schedule/route");
    const request=(date:string)=>POST(new Request("http://localhost",{
      method:"POST",
      body:JSON.stringify({channel:"视频号",date}),
    }),{params:Promise.resolve({id:"source-video"})});

    const responses=await Promise.all([request("2026-08-02"),request("2026-08-03")]);

    expect(responses.map(response=>response.status)).toEqual([200,200]);
    expect(maxActive).toBe(1);
    expect(calendar.filter(item=>item.videoProjectId==="source-video")).toHaveLength(1);
    expect(calendar[0]).toMatchObject({date:"2026-08-03",status:"待发布"});
    expect(project.status).toBe("scheduled");
  });
});
