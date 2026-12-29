import { z } from "zod";
import { handoffSchema } from "../daily-topics/schema";
import { articleSchema } from "../schemas";

export const creationIdSchema=z.string().uuid();
const text=z.string().max(120000);
const result=z.object({title:text.default(""),body:text.default(""),summary:text.default(""),tags:z.array(z.string()).max(100).default([]),seoTitle:text.optional(),seoDescription:text.optional()});
const platforms=z.object({wechat:text,xiaohongshu:text,zhihu:text});
export const workflowSchema=z.object({
  step:z.number().int().min(0).max(6),topic:text,angles:z.array(text).max(100),selectedAngle:text,outline:text,
  article:result.nullable(),platform:z.enum(["wechat","xiaohongshu","zhihu"]),platformDrafts:platforms,platformSources:platforms,
  platformReviewed:z.boolean(),meta:result.nullable(),metaSource:text,coverPrompt:text,sourceEnabled:z.boolean(),
});
export const sourceSchema=z.discriminatedUnion("kind",[
  z.object({kind:z.literal("manual"),key:z.literal("manual")}),
  z.object({kind:z.literal("daily"),key:z.string().min(1).max(200),snapshot:handoffSchema}),
  z.object({kind:z.literal("topic"),key:z.string().min(1).max(200),snapshot:z.object({id:z.string(),title:text,trendId:z.string(),contentAngle:text,source:z.string().optional(),rawContent:text.optional(),aiScore:z.number(),status:z.string(),createdAt:z.string()})}),
]);
const articleLink=z.object({articleId:creationIdSchema,slug:z.string(),revision:z.string(),createdAt:z.string()});
const intent=z.object({requestId:creationIdSchema,expectedRevision:z.number().int(),article:articleSchema,originalSlug:z.string().optional(),expectedArticleRevision:z.string().optional()});
export const creationSchema=z.object({
  version:z.literal(1),id:creationIdSchema,revision:z.number().int().positive(),source:sourceSchema,workflow:workflowSchema,
  createdAt:z.string().datetime(),updatedAt:z.string().datetime(),lastOpenedAt:z.string().datetime(),article:articleLink.nullable(),
  pendingSave:intent.nullable(),lastSave:z.object({requestId:creationIdSchema,expectedRevision:z.number().int()}).nullable(),
});
export type Creation=z.infer<typeof creationSchema>;
export type CreationSource=z.infer<typeof sourceSchema>;
export type CreationWorkflow=z.infer<typeof workflowSchema>;
export function emptyWorkflow(topic=""):CreationWorkflow{return {step:0,topic,angles:[],selectedAngle:"",outline:"",article:null,platform:"wechat",platformDrafts:{wechat:"",xiaohongshu:"",zhihu:""},platformSources:{wechat:"",xiaohongshu:"",zhihu:""},platformReviewed:false,meta:null,metaSource:"",coverPrompt:"",sourceEnabled:true};}
export type CreationSummary=Pick<Creation,"id"|"revision"|"createdAt"|"updatedAt"|"lastOpenedAt"|"article">&{title:string;step:number;sourceKey:string;sourceKind:CreationSource["kind"]};
