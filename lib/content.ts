import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { replaceAfterSuccessfulWrite } from "./admin/persistence";
import { articleSchema, skillSchema, type Article, type Skill } from "./schemas";
import { isPublished, safeJoin } from "./security";

const ROOT = process.cwd();
const ARTICLES = path.join(ROOT, "content/articles/posts");
const SKILLS = path.join(ROOT, "content/skills");
const DATA = path.join(ROOT, "data");

async function atomicWrite(file: string, value: string) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(temp, value, "utf8");
  await fs.rename(temp, file);
}

function skillSlug(input: unknown, fallback: string) {
  const raw = String(input || fallback).toLowerCase().trim();
  const value = raw.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return value || "imported-skill";
}

function compactSummary(input: unknown, name: string) {
  const value = String(input || `${name} Skill`).trim();
  return value.length > 260 ? `${value.slice(0, 257)}...` : value;
}

export async function listArticles(includeUnpublished = false): Promise<Article[]> {
  await fs.mkdir(ARTICLES, { recursive: true });
  const files = (await fs.readdir(ARTICLES)).filter((file) => file.endsWith(".md"));
  const values = await Promise.all(files.map(async (file) => {
    const raw = await fs.readFile(safeJoin(ARTICLES, file), "utf8");
    const parsed = matter(raw);
    return articleSchema.parse({ ...parsed.data, body: parsed.content.trim(), channels: parsed.data.channels ?? undefined });
  }));
  return values.filter((item) => includeUnpublished || isPublished(item.status, item.publishedAt)).sort((a, b) => (b.publishedAt || b.updatedAt).localeCompare(a.publishedAt || a.updatedAt));
}

export async function getArticle(slug: string, includeUnpublished = false) {
  const item = (await listArticles(includeUnpublished)).find((article) => article.slug === slug);
  return item ?? null;
}

export async function saveArticle(input: unknown, originalSlug?: string) {
  const article = articleSchema.parse(input);
  const existing = await listArticles(true);
  if (existing.some((item) => item.slug === article.slug && item.slug !== originalSlug)) throw new Error("Slug 已存在");
  const file = safeJoin(ARTICLES, `${article.slug}.md`);
  const superseded = originalSlug && originalSlug !== article.slug
    ? safeJoin(ARTICLES, `${originalSlug}.md`)
    : undefined;
  const { body, ...meta } = article;
  await replaceAfterSuccessfulWrite(
    file,
    superseded,
    matter.stringify(`${body.trim()}\n`, meta),
    {
      write: atomicWrite,
      remove: async (oldFile) => fs.rm(oldFile, { force: true }),
    },
  );
  return article;
}

export async function listSkills(includeUnpublished = false): Promise<Skill[]> {
  await fs.mkdir(SKILLS, { recursive: true });
  const dirs = await fs.readdir(SKILLS, { withFileTypes: true });
  const values = await Promise.all(dirs.filter((d) => d.isDirectory()).map(async (dir) => {
    const raw = await fs.readFile(safeJoin(SKILLS, dir.name, "SKILL.md"), "utf8");
    const parsed = matter(raw);
    const data = parsed.data;
    const name = String(data.name ?? dir.name);
    const normalized = {
      name,
      slug: skillSlug(data.slug ?? data.name, dir.name),
      summary: compactSummary(data.summary ?? data.description, name),
      version: data.version ?? "1.0.0",
      category: data.category ?? "通用 Skill",
      compatibility: data.compatibility ?? ["Codex", "Markdown"],
      author: data.author ?? "Unknown",
      license: data.license ?? "Unspecified",
      updatedAt: data.updatedAt ?? new Date().toISOString(),
      status: data.status ?? "published",
      featured: data.featured ?? false,
      body: parsed.content.trim(),
    };
    return skillSchema.parse(normalized);
  }));
  return values.filter((item) => includeUnpublished || isPublished(item.status, item.updatedAt)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getSkill(slug: string, includeUnpublished = false) {
  return (await listSkills(includeUnpublished)).find((skill) => skill.slug === slug) ?? null;
}

export async function saveSkill(input: unknown) {
  const skill = skillSchema.parse(input);
  const dir = safeJoin(SKILLS, skill.slug);
  const { body, ...meta } = skill;
  await atomicWrite(path.join(dir, "SKILL.md"), matter.stringify(`${body.trim()}\n`, meta));
  return skill;
}

export async function readJson<T>(name: string, fallback: T): Promise<T> {
  try { return JSON.parse(await fs.readFile(safeJoin(DATA, name), "utf8")) as T; } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw error;
  }
}

export async function writeJson(name: string, value: unknown) {
  await atomicWrite(safeJoin(DATA, name), `${JSON.stringify(value, null, 2)}\n`);
}
