import { contentStatusLabels,type Article } from "@/lib/schemas";
import {
  platformLabels,
  type CalendarItem,
  type PlatformKey,
} from "@/components/admin/workspaces/production/types";

export type ArticleLibraryFilter="all"|Article["status"];

export function reconcileSavedArticle(
  articles:Article[],
  saved:Article,
  originalSlug:string,
):Article[]{
  const matches=(article:Article)=>
    article.slug===saved.slug||(Boolean(originalSlug)&&article.slug===originalSlug);
  const firstMatch=articles.findIndex(matches);
  if(firstMatch<0)return [saved,...articles];

  const insertionIndex=articles.slice(0,firstMatch).filter(article=>!matches(article)).length;
  const next=articles.filter(article=>!matches(article));
  next.splice(insertionIndex,0,saved);
  return next;
}

export function reconcileArticleCalendar({
  items,
  article,
  linkedSlug,
  linkedTitle,
  platforms,
  date,
  status,
  createId,
}:{
  items:CalendarItem[];
  article:Pick<Article,"slug"|"title">;
  linkedSlug:string;
  linkedTitle:string;
  platforms:PlatformKey[];
  date:string;
  status:string;
  createId:()=>string;
}):CalendarItem[]{
  const next=items.map(item=>({...item}));
  const linkedSlugs=new Set([linkedSlug,article.slug].filter(Boolean));
  const linkedTitles=new Set([linkedTitle,article.title].filter(Boolean));

  platforms.forEach(platform=>{
    const channel=platformLabels[platform];
    const stableIndex=next.findIndex(item=>
      item.channel===channel&&Boolean(item.articleSlug)&&linkedSlugs.has(item.articleSlug||""),
    );
    const legacyIndex=stableIndex<0
      ?next.findIndex(item=>
        item.channel===channel&&!item.articleSlug&&linkedTitles.has(item.title),
      )
      :-1;
    const existingIndex=stableIndex>=0?stableIndex:legacyIndex;
    const synced={
      articleSlug:article.slug,
      title:article.title,
      date,
      channel,
      status,
    };

    if(existingIndex>=0)next[existingIndex]={...next[existingIndex],...synced};
    else next.push({id:createId(),...synced});
  });

  return next;
}

export function getNextEnabledTabId<T extends string>(
  tabs:readonly {id:T;disabled?:boolean}[],
  current:T,
  key:string,
):T{
  const enabled=tabs.filter(tab=>!tab.disabled);
  if(!enabled.length)return current;
  if(key==="Home")return enabled[0].id;
  if(key==="End")return enabled[enabled.length-1].id;
  if(key!=="ArrowLeft"&&key!=="ArrowRight")return current;

  const currentIndex=enabled.findIndex(tab=>tab.id===current);
  const direction=key==="ArrowRight"?1:-1;
  const nextIndex=currentIndex<0
    ?0
    :(currentIndex+direction+enabled.length)%enabled.length;
  return enabled[nextIndex].id;
}

export function filterArticleLibrary(
  articles:Article[],
  filter:ArticleLibraryFilter,
  query:string,
):Article[]{
  const sorted=[...articles].sort((left,right)=>
    new Date(right.updatedAt||right.createdAt).getTime()-new Date(left.updatedAt||left.createdAt).getTime(),
  );
  const filtered=filter==="all"
    ?sorted
    :sorted.filter(article=>article.status===filter);
  const normalized=query.trim().toLowerCase();

  if(!normalized)return filtered;

  return filtered.filter(article=>[
    article.title,
    article.summary,
    article.category,
    article.slug,
    article.tags.join(" "),
    contentStatusLabels[article.status],
    article.body.slice(0,500),
  ].join(" ").toLowerCase().includes(normalized));
}

export function summarizePublishing(articles:Article[],calendar:CalendarItem[]){
  const pendingQueue=calendar
    .filter(item=>item.status!=="已发布")
    .sort((left,right)=>left.date.localeCompare(right.date));

  return {
    articleCount:articles.length,
    publishedArticleCount:articles.filter(article=>article.status==="published").length,
    scheduledArticleCount:articles.filter(article=>article.status==="scheduled").length,
    calendarCount:calendar.length,
    pendingCount:pendingQueue.length,
    pendingQueue,
  };
}
