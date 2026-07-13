import { ZodError } from "zod";import { listArticles,saveArticle } from "@/lib/content";import { requireAuth } from "@/lib/auth";
function failure(e:unknown){if(e instanceof Error&&e.message==="UNAUTHORIZED")return Response.json({error:"登录已过期"},{status:401});if(e instanceof ZodError)return Response.json({error:e.issues[0]?.message||"内容格式不正确"},{status:400});return Response.json({error:e instanceof Error?e.message:"保存失败"},{status:400})}
export async function GET(){try{await requireAuth();return Response.json({items:await listArticles(true)})}catch(e){return failure(e)}}
export async function POST(req:Request){try{await requireAuth();const {article,originalSlug}=await req.json();return Response.json({item:await saveArticle(article,originalSlug)})}catch(e){return failure(e)}}
