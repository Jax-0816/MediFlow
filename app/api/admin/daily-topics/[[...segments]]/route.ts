import { ZodError } from "zod";
import { requireAuth } from "@/lib/auth";
import { dailyTopicStore, DailyTopicError } from "@/lib/daily-topics/store";
import { readRemoteIssue } from "@/lib/daily-topics/source";

export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{segments?:string[]}>};
async function handle(req:Request,context:Context){
  try{
    await requireAuth();
    const {segments=[]}=await context.params;
    const route=segments.join("/");
    if(req.method==="GET"){
      if(!route)return Response.json(await dailyTopicStore.state());
      if(route==="library")return Response.json({entries:await dailyTopicStore.library()});
      if(segments.length===2&&segments[0]==="handoffs"){
        const handoff=await dailyTopicStore.getHandoff(segments[1]);
        if(!handoff)throw new DailyTopicError("这份创作资料不存在",404);
        return Response.json({handoff});
      }
    }
    if(req.method==="POST"&&route==="refresh")return Response.json(await dailyTopicStore.refresh(()=>readRemoteIssue()));
    if((req.method==="PUT"&&route==="library")||(req.method==="POST"&&(route==="handoffs"||route==="open"))){
      const text=await req.text();if(text.length>100000)throw new DailyTopicError("保存内容过大",413);
      const input=JSON.parse(text);
      if(route==="open")return Response.json({entry:await dailyTopicStore.open(input)});
      return Response.json(route==="library"?{entry:await dailyTopicStore.save(input)}:{handoff:await dailyTopicStore.handoff(input)});
    }
    return Response.json({error:"接口不存在"},{status:404});
  }catch(error){
    if(error instanceof Error&&error.message==="UNAUTHORIZED")return Response.json({error:"登录已过期，请重新登录"},{status:401});
    if(error instanceof DailyTopicError)return Response.json({error:error.message},{status:error.status});
    if(error instanceof ZodError||error instanceof SyntaxError)return Response.json({error:"数据格式不正确，请检查输入"},{status:400});
    return Response.json({error:"选题数据读取或保存失败，已有内容未被覆盖，请重试"},{status:500});
  }
}
export { handle as GET,handle as POST,handle as PUT };
