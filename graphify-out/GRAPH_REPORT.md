# Graph Report - .  (2026-07-16)

## Corpus Check
- Corpus is ~4,702 words - fits in a single context window. You may not need a graph.

## Summary
- 270 nodes · 409 edges · 21 communities (15 shown, 6 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 12 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Admin Workbench
- Public Content Pages
- Content Storage APIs
- Content Governance Rules
- Frontend Toolchain
- AI Response Pipeline
- TypeScript Configuration
- Runtime Dependencies
- Authentication and Git
- AI Commerce Knowledge
- Project Scripts
- Data and Build Paths
- Root App Layout
- Skill Packaging
- ESLint Configuration
- Next.js Configuration
- PostCSS Configuration
- Brand Favicon

## God Nodes (most connected - your core abstractions)
1. `requireAuth()` - 20 edges
2. `listArticles()` - 17 edges
3. `compilerOptions` - 16 edges
4. `listSkills()` - 14 edges
5. `safeJoin()` - 11 edges
6. `scripts` - 8 edges
7. `SiteHeader()` - 7 edges
8. `parseAiResponse()` - 7 edges
9. `writeJson()` - 7 edges
10. `include` - 7 edges

## Surprising Connections (you probably didn't know these)
- `任务范围内精确暂存` --semantically_similar_to--> `最小正确变更原则`  [INFERRED] [semantically similar]
  docs/GIT_WORKFLOW.md → AGENTS.md
- `AI 结果人工确认后保存或发布` --semantically_similar_to--> `发布前人工审核`  [INFERRED] [semantically similar]
  AGENTS.md → content/skills/commerce-content-rewriter/SKILL.md
- `短视频人工确认与发布` --semantically_similar_to--> `多平台人工发布流程`  [INFERRED] [semantically similar]
  TODO.md → README.md
- `一题多发` --semantically_similar_to--> `事实一致的多平台改写`  [INFERRED] [semantically similar]
  TODO.md → content/skills/commerce-content-rewriter/SKILL.md
- `GET()` --calls--> `listArticles()`  [EXTRACTED]
  app/api/admin/articles/route.ts → lib/content.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **人机协作内容治理** — agents_human_confirmation_before_save_publish, content_articles_posts_ai_commerce_agent_playbook_human_ai_boundary, content_skills_commerce_content_rewriter_skill_human_review, readme_manual_multiplatform_publishing, todo_manual_short_video_publishing [INFERRED 0.95]
- **多平台内容复用体系** — todo_one_topic_multi_format, content_articles_posts_ai_commerce_agent_playbook_unified_product_fact_base, content_articles_posts_private_domain_ai_workflow_weekly_content_pipeline, content_skills_commerce_content_rewriter_skill_fact_preserving_rewrite [INFERRED 0.85]
- **安全且任务聚焦的 Git 交付** — agents_minimal_correct_change, agents_safe_git_sync, docs_git_workflow_complete_git_push_inputs, docs_git_workflow_task_scoped_staging, docs_git_workflow_safety_stop_conditions [INFERRED 0.95]

## Communities (21 total, 6 thin omitted)

### Community 0 - "Admin Workbench"
Cohesion: 0.08
Nodes (22): metadata, AdminApp(), AiResult, AIStudio(), blankArticle(), CalendarItem, Content(), emptyPlatformDrafts() (+14 more)

### Community 1 - "Public Content Pages"
Cohesion: 0.12
Nodes (20): metadata, Articles(), metadata, ArticlePage(), generateStaticParams(), Home(), GET(), sitemap() (+12 more)

### Community 2 - "Content Storage APIs"
Cohesion: 0.16
Nodes (22): failure(), GET(), POST(), GET(), PUT(), GET(), PUT(), GET() (+14 more)

### Community 3 - "Content Governance Rules"
Cohesion: 0.11
Nodes (22): AI 结果人工确认后保存或发布, MediFlow AI 协作规则, 最小正确变更原则, 公开内容可见性门禁, 安全 Git 同步, 统一商品事实库, 小红书改写示例输入, 事实核对清单 (+14 more)

### Community 4 - "Frontend Toolchain"
Cohesion: 0.10
Nodes (21): eslint, eslint-config-next, devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/adm-zip (+13 more)

### Community 5 - "AI Response Pipeline"
Cohesion: 0.16
Nodes (16): bodyRequirements, POST(), taskPrompts, asText(), parseAiResponse(), removeCodeFence(), unwrap(), aiRequestSchema (+8 more)

### Community 6 - "TypeScript Configuration"
Cohesion: 0.11
Nodes (19): dom, dom.iterable, esnext, compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules (+11 more)

### Community 7 - "Runtime Dependencies"
Cohesion: 0.12
Nodes (17): adm-zip, gray-matter, lucide-react, next, dependencies, adm-zip, gray-matter, lucide-react (+9 more)

### Community 8 - "Authentication and Git"
Cohesion: 0.21
Nodes (10): exec, GET(), POST(), GET(), createSession(), isAuthenticated(), secret(), sessionCookie (+2 more)

### Community 9 - "AI Commerce Knowledge"
Cohesion: 0.14
Nodes (15): AI 是个人特长放大器, AI时代，普通人最容易被淘汰的3种思维, AI 时代普通人赚钱新赛道, 麦肯锡 2023 年报告, 个人 AI 工作流, 人机协作的提问能力, AI 电商智能体，从“会聊天”到“能成交”, AI 电商价值指标 (+7 more)

### Community 10 - "Project Scripts"
Cohesion: 0.13
Nodes (14): engines, node, name, private, scripts, build, dev, lint (+6 more)

### Community 11 - "Data and Build Paths"
Cohesion: 0.15
Nodes (12): db, drizzle.config.ts, examples, **/*.mts, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, node_modules (+4 more)

## Knowledge Gaps
- **100 isolated node(s):** `metadata`, `metadata`, `allowed`, `taskPrompts`, `bodyRequirements` (+95 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `devDependencies` connect `Frontend Toolchain` to `Project Scripts`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Why does `requireAuth()` connect `Content Storage APIs` to `Authentication and Git`, `AI Response Pipeline`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Why does `dependencies` connect `Runtime Dependencies` to `Project Scripts`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **What connects `metadata`, `metadata`, `allowed` to the rest of the system?**
  _100 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Admin Workbench` be split into smaller, more focused modules?**
  _Cohesion score 0.0761904761904762 - nodes in this community are weakly interconnected._
- **Should `Public Content Pages` be split into smaller, more focused modules?**
  _Cohesion score 0.12298387096774194 - nodes in this community are weakly interconnected._
- **Should `Content Governance Rules` be split into smaller, more focused modules?**
  _Cohesion score 0.10822510822510822 - nodes in this community are weakly interconnected._