import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("public content is separated from drafts and secrets", async () => {
  const [home, published, draft, envExample] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../content/articles/posts/ai-commerce-agent-playbook.md", import.meta.url), "utf8"),
    readFile(new URL("../content/articles/posts/private-domain-ai-workflow.md", import.meta.url), "utf8"),
    readFile(new URL("../.env.example", import.meta.url), "utf8"),
  ]);
  assert.match(home, /listArticles\(\)/);
  assert.match(published, /status: published/);
  assert.match(draft, /status: draft/);
  assert.doesNotMatch(envExample, /sk-[a-zA-Z0-9]/);
});

test("admin APIs require an authenticated session", async () => {
  const routes = ["articles", "skills", "ideas", "calendar", "upload", "git", "system", "github-desktop"];
  for (const route of routes) {
    const source = await readFile(new URL(`../app/api/admin/${route}/route.ts`, import.meta.url), "utf8");
    assert.match(source, /requireAuth\(\)/, `${route} must require auth`);
  }
});

test("root layout declares its smooth scroll behavior for route transitions", async () => {
  const layout = await readFile(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /data-scroll-behavior="smooth"/);
});
