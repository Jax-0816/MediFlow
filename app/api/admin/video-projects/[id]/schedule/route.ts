import { requireAuth } from "@/lib/auth";
import { readJson, writeJson } from "@/lib/content";
import { videoProjectIdSchema } from "@/lib/schemas";
import { VideoApiError, videoApiFailure } from "@/lib/video/api";
import {
  scheduleVideoProjectTransaction,
  VideoScheduleRecoveryError,
  type VideoCalendarItem,
} from "@/lib/video/publishing";
import { videoProjectStore } from "@/lib/video/project-store";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireAuth();
    const id = videoProjectIdSchema.parse((await context.params).id);
    const input = await request.json() as { channel?: unknown; date?: unknown };
    const scheduled = await scheduleVideoProjectTransaction(id,input as {
      channel: string;
      date: string;
    },{
      getProject:projectId=>videoProjectStore.get(projectId),
      saveProject:project=>videoProjectStore.save(project),
      readCalendar:()=>readJson<VideoCalendarItem[]>("calendar.json",[]),
      writeCalendar:calendar=>writeJson("calendar.json",calendar),
    });

    return Response.json({
      item:scheduled.item,
      calendarItem: scheduled.calendarItem,
      calendar:scheduled.calendar,
    }, {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) {
    if(error instanceof VideoScheduleRecoveryError){
      return videoApiFailure(new VideoApiError(error.message,500),"视频排期恢复失败");
    }
    if(error instanceof Error&&error.message==="视频项目不存在"){
      return videoApiFailure(new VideoApiError(error.message,404),"视频项目不存在");
    }
    return videoApiFailure(error, "视频排期失败");
  }
}
