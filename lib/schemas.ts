import { z } from "zod";

export const contentStatuses = ["idea", "draft", "review", "scheduled", "published", "archived"] as const;
export const contentStatusLabels: Record<(typeof contentStatuses)[number], string> = {
  idea: "灵感", draft: "草稿", review: "审核", scheduled: "待发布", published: "已发布", archived: "已归档",
};

const slug = z.string().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug 只能包含小写字母、数字和连字符");
const isoDate = z.string().datetime().or(z.literal(""));

export const articleSchema = z.object({
  title: z.string().min(2).max(120),
  slug,
  summary: z.string().min(10).max(320),
  cover: z.string().default(""),
  category: z.string().min(1).max(40),
  tags: z.array(z.string().min(1).max(24)).max(12),
  status: z.enum(contentStatuses),
  createdAt: isoDate,
  updatedAt: isoDate,
  publishedAt: isoDate,
  seoTitle: z.string().max(70).default(""),
  seoDescription: z.string().max(180).default(""),
  body: z.string().min(1),
  channels: z.object({ wechat: z.string(), xiaohongshu: z.string(), zhihu: z.string() }).optional(),
});

export const skillSchema = z.object({
  name: z.string().min(2).max(80),
  slug,
  summary: z.string().min(10).max(260),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  category: z.string().min(1).max(40),
  compatibility: z.array(z.string().min(1)).min(1),
  author: z.string().min(1),
  license: z.string().min(1),
  updatedAt: isoDate,
  status: z.enum(contentStatuses),
  featured: z.boolean().default(false),
  body: z.string().min(1),
});

export const aiRequestSchema = z.object({
  task: z.enum(["ideas", "outline", "article", "metadata", "rewrite", "cover"]),
  source: z.string().min(2).max(30000),
  platform: z.enum(["wechat", "xiaohongshu", "zhihu"]).optional(),
  instructions: z.string().max(2000).optional().default(""),
});

export const aiResultSchema = z.object({
  title: z.string().default(""), body: z.string().default(""), summary: z.string().default(""),
  tags: z.array(z.string()).default([]), seoTitle: z.string().default(""), seoDescription: z.string().default(""),
});

export const trendDirections = ["上涨", "平稳", "下降"] as const;
export const trendStatuses = ["待分析", "已分析"] as const;
export const topicStatuses = ["待审核", "已选择", "制作中", "已完成"] as const;

export const trendAnalysisSchema = z.object({
  summary: z.string().default(""),
  reason: z.string().default(""),
  trend: z.string().default(""),
  audience: z.string().default(""),
  contentAngles: z.array(z.string()).default([]),
  score: z.number().min(0).max(100).default(0),
});

export type Article = z.infer<typeof articleSchema>;
export type Skill = z.infer<typeof skillSchema>;
export type TrendAnalysisResult = z.infer<typeof trendAnalysisSchema>;
