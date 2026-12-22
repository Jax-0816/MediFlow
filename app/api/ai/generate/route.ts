import { ZodError } from "zod";
import { aiRequestSchema } from "@/lib/schemas";
import { requireAuth } from "@/lib/auth";
import { parseAiResponse } from "@/lib/ai-response";

import { generationSystemPrompt } from "@/lib/ai-prompts";

export async function POST(req:Request){
  try{
    await requireAuth();
    const input=aiRequestSchema.parse(await req.json());
    const base=(process.env.AI_API_BASE_URL||"https://api.openai.com/v1").replace(/\/$/,"");
    const key=process.env.AI_API_KEY;
    if(!key)throw new Error("尚未配置 AI_API_KEY，请先在 .env.local 中设置");
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),60000);
    const response=await fetch(`${base}/chat/completions`,{
      method:"POST",
      headers:{"content-type":"application/json",authorization:`Bearer ${key}`},
      body:JSON.stringify({
        model:process.env.AI_MODEL||"gpt-4.1-mini",
        temperature:.6,
        max_tokens:input.task==="article"?8192:4096,
        response_format:{type:"json_object"},
        messages:[
          {role:"system",content:generationSystemPrompt(input.task,input.editorialDomain)},
          {role:"user",content:`目标平台：${input.platform||"通用"}\n补充要求：${input.instructions}\n\n源内容：\n${input.source}`},
        ],
      }),
      signal:controller.signal,
    }).finally(()=>clearTimeout(timer));
    if(!response.ok){const text=await response.text();throw new Error(`AI 服务返回 ${response.status}：${text.slice(0,160)}`)}
    const data=await response.json();
    const raw=data.choices?.[0]?.message?.content;
    if(typeof raw!=="string")throw new Error("AI 返回格式不完整，请重试");
    return Response.json({result:parseAiResponse(raw)});
  }catch(e){
    const message=e instanceof Error&&e.name==="AbortError"
      ?"AI 请求超时，原始内容已保留"
      :e instanceof ZodError
        ?"AI 返回字段格式不正确，请重试"
        :e instanceof Error?e.message:"生成失败";
    return Response.json({error:message},{status:message==="UNAUTHORIZED"?401:400});
  }
}
