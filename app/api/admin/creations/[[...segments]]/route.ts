import { z,ZodError } from "zod";
import { requireAuth } from "@/lib/auth";
import { readJson } from "@/lib/content";
import { dailyTopicStore } from "@/lib/daily-topics/store";
import { creationStore,CreationError } from "@/lib/creations/store";
import { creationIdSchema,sourceSchema,type CreationSource } from "@/lib/creations/schema";
import { ArticleConflict } from "@/lib/article-store";
import type { RecommendedTopic,Trend } from "@/lib/admin/trend-types";

export const dynamic="force-dynamic";
type Context={params:Promise<{segments?:string[]}>};
const openInput=z.object({creationId:creationIdSchema.optional(),sourceFrom:creationIdSchema.optional(),topicId:z.string().max(200).optional(),handoffId:z.string().max(128).optional(),forkFrom:creationIdSchema.optional(),workflow:z.unknown().optional(),newDraft:z.boolean().default(false)});
const revision=z.number().int().positive();
function failure(error:unknown){
  const status=error instanceof Error&&error.message==="UNAUTHORIZED"?401:error instanceof CreationError||error instanceof ArticleConflict?error.status:error instanceof ZodError?400:500;
  return Response.json({error:status===401?"登录已过期":error instanceof ZodError?error.issues[0]?.message:error instanceof Error?error.message:"保存失败，当前输入已保留"},{status});
}
export async function GET(_request:Request,context:Context){try{await requireAuth();const segments=(await context.params).segments??[];if(!segments.length)return Response.json({items:await creationStore.list()});if(segments.length===1)return Response.json({creation:await creationStore.get(segments[0])});throw new CreationError("接口不存在",404);}catch(error){return failure(error);}}
export async function POST(request:Request,context:Context){try{
  await requireAuth();const segments=(await context.params).segments??[];
  if(!segments.length){
    const input=openInput.parse(await request.json());let source:CreationSource|null=null;
    if(input.forkFrom){const original=await creationStore.get(input.forkFrom);const copy=await creationStore.open(original.source,true);return Response.json({creation:await creationStore.update(copy.id,copy.revision,input.workflow)});}
    if(input.sourceFrom)source=(await creationStore.get(input.sourceFrom)).source;
    else if(!input.creationId&&input.handoffId){const handoff=await dailyTopicStore.getHandoff(input.handoffId);if(!handoff)throw new CreationError("交接资料不存在，仍可返回新建手动草稿",404);source={kind:"daily",key:handoff.item.id,snapshot:handoff};}
    else if(!input.creationId&&input.topicId){const topic=(await readJson<RecommendedTopic[]>("topics.json",[])).find(topic=>topic.id===input.topicId);if(!topic)throw new CreationError("选题可能已被删除，仍可返回新建手动草稿",404);const trend=(await readJson<Trend[]>("trends.json",[])).find(item=>item.id===topic.trendId);source=sourceSchema.parse({kind:"topic",key:topic.id,snapshot:{...topic,source:trend?.source,rawContent:trend?.rawContent}});}
    return Response.json({creation:await creationStore.open(source,input.newDraft,input.creationId)});
  }
  if(segments.length===2&&segments[1]==="article"){
    const input=z.object({expectedRevision:revision,requestId:creationIdSchema,article:z.unknown(),saveAsNew:z.boolean().default(false)}).parse(await request.json());
    return Response.json(await creationStore.saveArticle(segments[0],input.expectedRevision,input.requestId,input.article,input.saveAsNew));
  }
  throw new CreationError("接口不存在",404);
}catch(error){return failure(error);}}
export async function PATCH(request:Request,context:Context){try{await requireAuth();const segments=(await context.params).segments??[];if(segments.length!==1)throw new CreationError("接口不存在",404);const input=z.object({expectedRevision:revision,workflow:z.unknown()}).parse(await request.json());return Response.json({creation:await creationStore.update(segments[0],input.expectedRevision,input.workflow)});}catch(error){return failure(error);}}
