import { z } from "zod";

export const contentStatuses = ["idea", "draft", "review", "scheduled", "published", "archived"] as const;
export const contentStatusLabels: Record<(typeof contentStatuses)[number], string> = {
  idea: "灵感", draft: "草稿", review: "审核", scheduled: "待发布", published: "已发布", archived: "已归档",
};

const slug = z.string().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug 只能包含小写字母、数字和连字符");
const isoDate = z.string().datetime().or(z.literal(""));

export const articleSchema = z.object({
  articleId: z.string().uuid().optional(),
  creationId: z.string().uuid().optional(),
  saveOperation: z.string().uuid().optional(),
  revision: z.string().max(128).optional(),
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
  editorialDomain: z.enum(["ai-commerce", "general-knowledge"]).default("ai-commerce"),
  task: z.enum(["ideas", "outline", "article", "metadata", "rewrite", "cover"]),
  source: z.string().min(2).max(30000),
  platform: z.enum(["wechat", "xiaohongshu", "zhihu"]).optional(),
  instructions: z.string().max(2000).optional().default(""),
});

export const aiResultSchema = z.object({
  title: z.string().default(""), body: z.string().default(""), summary: z.string().default(""),
  tags: z.array(z.string()).default([]), seoTitle: z.string().default(""), seoDescription: z.string().default(""),
});

const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u, "请选择有效的发布日期").refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}, "请选择有效的发布日期");

export const calendarItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: calendarDate,
  channel: z.string().min(1),
  status: z.string().min(1),
  mediaType: z.enum(["article", "video"]).optional(),
  videoProjectId: z.string().min(1).optional(),
}).passthrough();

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

export const videoProjectStatuses = [
  "storyboard",
  "awaiting-assets",
  "ready",
  "rendering",
  "rendered",
  "failed",
  "scheduled",
  "published",
  "archived",
] as const;

export const videoCutStatuses = ["none", "exported", "editing", "finalized"] as const;

export const videoMotionTypes = [
  "push-in",
  "pull-out",
  "pan-left",
  "pan-right",
  "float",
  "parallax",
  "hold",
] as const;

export const videoProjectIdSchema = z.string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "视频项目 ID 只能包含小写字母、数字和连字符");

export const videoAssetFilenameSchema = z.string().max(240).refine((value) => {
  if (value === "") return true;
  return value === value.trim()
    && !value.startsWith(".")
    && !value.includes("..")
    && !value.includes("/")
    && !value.includes("\\")
    && !/^[a-z]:/iu.test(value)
    && !/[\u0000-\u001f\u007f]/u.test(value);
}, "素材引用必须是安全的单个文件名");

export const videoSceneSchema = z.object({
  id: videoProjectIdSchema,
  order: z.number().int().min(1).max(10),
  caption: z.string().min(1).max(160),
  narration: z.string().max(800),
  imagePrompt: z.string().min(2).max(2000),
  imageFile: videoAssetFilenameSchema.default(""),
  durationFrames: z.number().int().min(1).max(1800),
  shotRecipe: z.string().min(1).max(80),
  motion: z.enum(videoMotionTypes),
});

const opencutPackageSchema = z.object({
  fileName: videoAssetFilenameSchema,
  manifestPath: z.literal("manifest.json"),
  createdAt: z.string().datetime(),
});

const finalCutSchema = z.object({
  fileName: videoAssetFilenameSchema,
  uploadedAt: z.string().datetime(),
  size: z.number().int().positive(),
  contentType: z.literal("video/mp4"),
});

export const videoProjectSchema = z.object({
  id: videoProjectIdSchema,
  articleSlug: slug,
  articleTitle: z.string().min(2).max(120),
  title: z.string().min(2).max(120),
  aspectRatio: z.literal("9:16"),
  width: z.literal(1080),
  height: z.literal(1920),
  fps: z.literal(30),
  status: z.enum(videoProjectStatuses),
  cutStatus: z.enum(videoCutStatuses).default("none"),
  opencutPackage: opencutPackageSchema.optional(),
  finalCut: finalCutSchema.optional(),
  styleDirection: z.string().min(1).max(1000),
  scenes: z.array(videoSceneSchema).min(6).max(10),
  narrationFile: videoAssetFilenameSchema.default(""),
  bgmFile: videoAssetFilenameSchema.default(""),
  outputFile: videoAssetFilenameSchema.default(""),
  error: z.string().max(2000).default(""),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
}).superRefine((project, context) => {
  const totalFrames = project.scenes.reduce((sum, scene) => sum + scene.durationFrames, 0);
  if (totalFrames < project.fps * 30 || totalFrames > project.fps * 60) {
    context.addIssue({
      code: "custom",
      path: ["scenes"],
      message: "视频总时长必须在 30 到 60 秒之间",
    });
  }
  if (new Set(project.scenes.map((scene) => scene.id)).size !== project.scenes.length) {
    context.addIssue({
      code: "custom",
      path: ["scenes"],
      message: "分镜 ID 不能重复",
    });
  }
  const ordered = project.scenes.map((scene) => scene.order).sort((a, b) => a - b);
  if (new Set(ordered).size !== ordered.length || ordered.some((order, index) => order !== index + 1)) {
    context.addIssue({
      code: "custom",
      path: ["scenes"],
      message: "分镜顺序必须从 1 开始且连续不重复",
    });
  }
});

export type Article = z.infer<typeof articleSchema>;
export type Skill = z.infer<typeof skillSchema>;
export type CalendarItem = z.infer<typeof calendarItemSchema>;
export type TrendAnalysisResult = z.infer<typeof trendAnalysisSchema>;
export type VideoMotion = (typeof videoMotionTypes)[number];
export type VideoProjectStatus = (typeof videoProjectStatuses)[number];
export type VideoCutStatus = (typeof videoCutStatuses)[number];
export type VideoScene = z.infer<typeof videoSceneSchema>;
type ParsedVideoProject = z.infer<typeof videoProjectSchema>;
export type VideoProject = Omit<ParsedVideoProject, "cutStatus"> & {
  cutStatus?: VideoCutStatus;
};
