import { ZodError } from "zod";
import { aiRequestSchema } from "@/lib/schemas";
import { requireAuth } from "@/lib/auth";
import { parseAiResponse } from "@/lib/ai-response";

const taskPrompts={ideas:"扩展为 5 个具体、可验证的 AI 电商选题",outline:"生成结构清晰、有行动建议的文章提纲",article:"写成一篇专业、具体、避免夸张的中文文章",metadata:"生成标题、摘要、SEO 标题、SEO 描述和标签",rewrite:"改写为目标平台的原生内容，保留所有事实",cover:"生成一条专业的封面图提示词，不在画面中放小字"};
const bodyRequirements={ideas:"body 必须是 5 行候选角度文本，每行一个角度",outline:"body 必须是完整的分层提纲文本",article:"body 必须是完整文章正文",metadata:"body 返回空字符串",rewrite:"body 必须是目标平台的完整改写稿",cover:"body 必须是完整封面提示词"};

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
          {role:"system",content:`你是严谨的 AI 电商编辑。${taskPrompts[input.task]}。${bodyRequirements[input.task]}。必须只返回一个 JSON 对象，不要返回数组、Markdown 代码块或额外解释。JSON 示例：{"title":"标题","body":"正文","summary":"摘要","tags":["标签"],"seoTitle":"SEO 标题","seoDescription":"SEO 描述"}。不适用字段返回空字符串或空数组。任何数据、价格或效果都不得虚构。`},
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
