import { contentStatusLabels,type Article } from "@/lib/schemas";
import type { CalendarItem } from "@/components/admin/workspaces/production/types";

export type ArticleLibraryFilter="all"|Article["status"];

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
