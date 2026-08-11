import { beforeEach,describe,expect,it,vi } from "vitest";

const mocks=vi.hoisted(()=>({
  requireAuth:vi.fn(),
  readJson:vi.fn(),
  writeJson:vi.fn(),
}));

vi.mock("@/lib/auth",()=>({requireAuth:mocks.requireAuth}));
vi.mock("@/lib/content",()=>({
  readJson:mocks.readJson,
  writeJson:mocks.writeJson,
}));

beforeEach(()=>{
  vi.clearAllMocks();
  mocks.requireAuth.mockResolvedValue(undefined);
  mocks.readJson.mockResolvedValue([]);
  mocks.writeJson.mockResolvedValue(undefined);
});

describe("admin calendar API",()=>{
  it("persists valid calendar tasks including video metadata",async()=>{
    const item={
      id:"video-task",
      title:"视频号发布",
      date:"2026-08-12",
      channel:"视频号",
      status:"待发布",
      mediaType:"video",
      videoProjectId:"source-video",
    };
    const { PUT }=await import("@/app/api/admin/calendar/route");

    const response=await PUT(new Request("http://localhost/api/admin/calendar",{
      method:"PUT",
      headers:{"content-type":"application/json"},
      body:JSON.stringify({items:[item]}),
    }));
    const payload=await response.json();

    expect(response.status).toBe(200);
    expect(payload.items).toEqual([item]);
    expect(mocks.writeJson).toHaveBeenCalledWith("calendar.json",[item]);
  });

  it("rejects non-array calendar payloads without writing",async()=>{
    const { PUT }=await import("@/app/api/admin/calendar/route");

    const response=await PUT(new Request("http://localhost/api/admin/calendar",{
      method:"PUT",
      headers:{"content-type":"application/json"},
      body:JSON.stringify({items:{id:"bad"}}),
    }));

    expect(response.status).toBe(400);
    expect(mocks.writeJson).not.toHaveBeenCalled();
  });

  it("rejects calendar items missing required fields without writing",async()=>{
    const { PUT }=await import("@/app/api/admin/calendar/route");

    const response=await PUT(new Request("http://localhost/api/admin/calendar",{
      method:"PUT",
      headers:{"content-type":"application/json"},
      body:JSON.stringify({items:[{
        id:"missing-title",
        date:"2026-08-12",
        channel:"公众号",
        status:"草稿",
      }]}),
    }));

    expect(response.status).toBe(400);
    expect(mocks.writeJson).not.toHaveBeenCalled();
  });

  it("rejects impossible calendar dates without writing",async()=>{
    const { PUT }=await import("@/app/api/admin/calendar/route");

    const response=await PUT(new Request("http://localhost/api/admin/calendar",{
      method:"PUT",
      headers:{"content-type":"application/json"},
      body:JSON.stringify({items:[{
        id:"bad-date",
        title:"错误日期",
        date:"2026-99-99",
        channel:"公众号",
        status:"草稿",
      }]}),
    }));

    expect(response.status).toBe(400);
    expect(mocks.writeJson).not.toHaveBeenCalled();
  });
});
