import { requireAuth } from "@/lib/auth";

const configured=(value:string|undefined,placeholder?:string)=>Boolean(value&&value.trim()&&value!==placeholder);

export async function GET(){
  try{
    await requireAuth();
    return Response.json({
      adminPasswordConfigured:configured(process.env.ADMIN_PASSWORD,"change-this-password"),
      sessionSecretConfigured:configured(process.env.SESSION_SECRET,"replace-with-at-least-32-random-characters"),
      aiKeyConfigured:configured(process.env.AI_API_KEY),
      aiBaseUrlConfigured:configured(process.env.AI_API_BASE_URL),
      aiModel:process.env.AI_MODEL||"",
      adminEnabled:process.env.ADMIN_ENABLED==="true"||process.env.NEXT_PUBLIC_ADMIN_ENABLED==="true",
      siteUrlConfigured:configured(process.env.NEXT_PUBLIC_SITE_URL),
      trendSourcesConfigured:configured(process.env.TREND_SOURCES)||configured(process.env.AI_NEWS_RSS_URLS),
      optionalSearchConfigured:configured(process.env.TAVILY_API_KEY)||configured(process.env.PRODUCT_HUNT_TOKEN),
    });
  }catch(e){
    if(e instanceof Error&&e.message==="UNAUTHORIZED")return Response.json({error:"登录已过期"},{status:401});
    return Response.json({error:"系统状态读取失败"},{status:400});
  }
}
