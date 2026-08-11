import { z } from "zod";
import { videoProjectSchema, type VideoProject } from "../schemas";
import { randomUUID } from "node:crypto";

export const videoPublishingChannels = ["视频号", "抖音", "小红书"] as const;

export type VideoCalendarItem = {
  id: string;
  title: string;
  date: string;
  channel: string;
  status: string;
  mediaType?: string;
  videoProjectId?: string;
};

const scheduleInputSchema = z.object({
  channel: z.enum(videoPublishingChannels),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u, "请选择有效的发布日期").refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  }, "请选择有效的发布日期"),
}).strict();

const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function uniqueCalendarId(used:Set<string>,createId:()=>string){
  for(let attempt=0;attempt<20;attempt+=1){
    const candidate=createId();
    if(uuidPattern.test(candidate)&&!used.has(candidate))return candidate;
  }
  throw new Error("无法生成无冲突的视频排期 ID");
}

export function scheduleRenderedVideoProject(
  inputProject: VideoProject,
  calendar: VideoCalendarItem[],
  input: { channel: string; date: string },
  updatedAt = new Date().toISOString(),
  createId:()=>string=randomUUID,
) {
  const project = videoProjectSchema.parse(inputProject);
  const schedule = scheduleInputSchema.parse(input);
  if (project.status === "published") throw new Error("已发布视频不能重新排期");
  if (project.status !== "rendered" && project.status !== "scheduled") {
    throw new Error("视频必须渲染完成后才能加入发布排期");
  }
  if (!project.outputFile && !project.finalCut?.fileName) throw new Error("视频输出不存在，请重新渲染或回收 OpenCut 成片");

  const matching=calendar.filter(item=>item.videoProjectId===project.id);
  const remaining=calendar.filter(item=>item.videoProjectId!==project.id);
  const remainingIds=new Set(remaining.map(item=>item.id));
  const stableId=matching.find(item=>uuidPattern.test(item.id)&&!remainingIds.has(item.id))?.id;
  const item: VideoCalendarItem = {
    id: stableId??uniqueCalendarId(new Set(calendar.map(candidate=>candidate.id)),createId),
    title: project.title,
    date: schedule.date,
    channel: schedule.channel,
    status: "待发布",
    mediaType: "video",
    videoProjectId: project.id,
  };
  const nextCalendar = [...remaining,item];
  const nextProject = videoProjectSchema.parse({
    ...project,
    status: "scheduled",
    updatedAt,
  });

  return {
    project: nextProject,
    calendar: nextCalendar,
    item,
  };
}

type VideoScheduleTransactionDependencies={
  getProject:(id:string)=>Promise<VideoProject|null>;
  saveProject:(project:VideoProject)=>Promise<VideoProject>;
  readCalendar:()=>Promise<VideoCalendarItem[]>;
  writeCalendar:(calendar:VideoCalendarItem[])=>Promise<void>;
  createId?:()=>string;
  now?:()=>string;
};

export class VideoScheduleRecoveryError extends Error{
  readonly status=500;
  constructor(calendarError:unknown,rollbackError:unknown){
    const calendarMessage=calendarError instanceof Error?calendarError.message:"日历写入失败";
    const rollbackMessage=rollbackError instanceof Error?rollbackError.message:"项目回滚失败";
    super(`视频排期未完整保存：${calendarMessage}；${rollbackMessage}。项目已保留为已排期，请重试本操作以恢复日历任务。`);
    this.name="VideoScheduleRecoveryError";
  }
}

let scheduleTail:Promise<void>=Promise.resolve();

function withScheduleLock<T>(task:()=>Promise<T>):Promise<T>{
  const running=scheduleTail.then(task,task);
  scheduleTail=running.then(()=>undefined,()=>undefined);
  return running;
}

export function scheduleVideoProjectTransaction(
  id:string,
  input:{channel:string;date:string},
  dependencies:VideoScheduleTransactionDependencies,
){
  return withScheduleLock(async()=>{
    const original=await dependencies.getProject(id);
    if(!original)throw new Error("视频项目不存在");
    const calendar=await dependencies.readCalendar();
    const scheduled=scheduleRenderedVideoProject(
      original,
      calendar,
      input,
      dependencies.now?.()??new Date().toISOString(),
      dependencies.createId??randomUUID,
    );
    const item=await dependencies.saveProject(scheduled.project);
    try{
      await dependencies.writeCalendar(scheduled.calendar);
    }catch(calendarError){
      try{
        await dependencies.saveProject(original);
      }catch(rollbackError){
        throw new VideoScheduleRecoveryError(calendarError,rollbackError);
      }
      throw calendarError;
    }
    return {item,calendarItem:scheduled.item,calendar:scheduled.calendar};
  });
}
