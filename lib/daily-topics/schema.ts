import { z } from "zod";

export const categories = ["AI 前沿", "数字生活", "新鲜事", "生活妙招", "科学趣闻"] as const;
export const dailyId = z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/);
export const itemSchema = z.object({
  id: dailyId, title: z.string().min(1).max(240), category: z.enum(categories),
  source: z.string().min(1).max(120),
  url: z.string().max(2048).url().refine(value=>{const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password;},"来源必须为 HTTPS 链接"),
  date: z.string().max(32), kind: z.string().max(80),
  fact: z.string().max(4000), why: z.string().max(2000), angle: z.string().max(2000), script: z.string().max(8000).default(""),
});
export const issueSchema = z.object({
  schemaVersion: z.literal(1), issueId: dailyId, updatedAt: z.string().datetime({offset:true}),
  missing: z.array(z.string().max(120)).max(50), items: z.array(itemSchema).min(1).max(100),
}).refine(value=>new Set(value.items.map(item=>item.id)).size===value.items.length,"选题标识重复");
export const savedEntrySchema = z.object({
  itemSnapshot:itemSchema, favorite:z.boolean(), scriptDraft:z.string().max(12000).nullable(),
  revision:z.number().int().positive(), createdAt:z.string().datetime(), updatedAt:z.string().datetime(),
  handoffId:dailyId.optional(),
});
export const handoffSchema = z.object({
  id:dailyId, item:itemSchema, scriptDraft:z.string().max(12000).nullable(),
  entryRevision:z.number().int().positive(), createdAt:z.string().datetime(),
});
export const saveInputSchema=z.object({
  itemId:dailyId, expectedRevision:z.number().int().nonnegative(),
  favorite:z.boolean().optional(), scriptDraft:z.string().max(12000).nullable().optional(),
}).refine(x=>x.favorite!==undefined||x.scriptDraft!==undefined,"请选择要保存的内容");
export const handoffInputSchema=z.object({itemId:dailyId,expectedRevision:z.number().int().positive()});
export const openInputSchema=z.object({itemId:dailyId,issueId:dailyId,itemSnapshot:itemSchema});
export type DailyItem=z.infer<typeof itemSchema>;
export type DailyIssue=z.infer<typeof issueSchema>;
export type SavedEntry=z.infer<typeof savedEntrySchema>;
export type DailyHandoff=z.infer<typeof handoffSchema>;
export type IssueState={issue:DailyIssue|null;fetchedAt:string|null;checkedAt:string|null;error:string|null};
