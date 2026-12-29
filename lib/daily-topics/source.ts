import "server-only";
import { issueSchema } from "./schema";

export const DAILY_SOURCE="https://jax-0816.github.io/shizhi/issue.json";
const MAX_BYTES=1_048_576;

export async function readRemoteIssue(fetcher:typeof fetch=fetch){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try{
    const response=await fetcher(DAILY_SOURCE,{cache:"no-store",redirect:"error",signal:controller.signal});
    if(!response.ok)throw new Error(`拾知数据暂不可用（${response.status}），请稍后重试`);
    if(Number(response.headers.get("content-length"))>MAX_BYTES)throw new Error("选题数据超过大小限制");
    if(!response.body)throw new Error("拾知没有返回选题数据");
    const reader=response.body.getReader();
    let size=0;
    const chunks:Uint8Array[]=[];
    try{
      while(true){
        const {done,value}=await reader.read();if(done)break;
        size+=value.length;if(size>MAX_BYTES)throw new Error("选题数据超过大小限制");
        chunks.push(value);
      }
    }finally{await reader.cancel().catch(()=>{});}
    const raw=JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const result=issueSchema.safeParse(raw);
    if(!result.success)throw new Error("拾知数据格式或版本不兼容，请稍后重试");
    return result.data;
  }catch(error){
    if(error instanceof SyntaxError)throw new Error("拾知数据不是有效 JSON");
    if(controller.signal.aborted)throw new Error("更新超时，请稍后重试");
    throw error;
  }finally{clearTimeout(timer);}
}
