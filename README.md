# MediFlow

MediFlow 是一个本地优先的 AI 电商自媒体工作台：私有后台负责选题、创作、Skill 和发布节奏，公开站负责展示已发布的文章与可下载 Skill。内容以 Markdown/JSON 保存在仓库中，因此可以通过 GitHub 在多台电脑间同步。

## 功能

- 公开站：首页、文章、分类/标签筛选、搜索、Skill 库、详情页、ZIP 下载、RSS、Sitemap、关于页。
- 私有工作台：总览、选题池、内容流水线、自动保存、AI 创作室、发布日历、Skill 管理、素材库和同步提示。
- 内容安全：公开页面只读取发布时间已到的 `published` 内容；草稿和归档不会出现在公开页面。
- 本地写入：所有内容写入均经过结构验证、安全路径检查和原子替换；删除内容建议先改为归档。
- AI 接口：兼容 OpenAI Chat Completions API，支持选题、提纲、正文、SEO、多平台改写和封面提示词。

## 首次运行

要求 Node.js 22.13 或更高版本。

```bash
npm install
cp .env.example .env.local
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000) 查看公开站，打开 [http://localhost:3000/admin](http://localhost:3000/admin) 进入工作台。

务必编辑 `.env.local`：

```dotenv
ADMIN_PASSWORD=设置一个仅自己知道的管理口令
SESSION_SECRET=设置至少32位的随机字符串
ADMIN_ENABLED=true
NEXT_PUBLIC_ADMIN_ENABLED=true
AI_API_BASE_URL=https://api.openai.com/v1
AI_API_KEY=你的密钥
AI_MODEL=gpt-4.1-mini
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

`.env.local` 已被 Git 忽略，不会随代码提交。没有配置 `AI_API_KEY` 时，其余工作台功能仍可使用，AI 创作室会给出明确提示。

## 内容目录

日常新增或维护 Skill 时，先看根目录的 `SKILLS.md`，里面有完整模板、命名规则和打包命令。

```text
content/
  articles/posts/           # 每篇文章一个 Markdown 文件，可单独复制同步
  skills/<slug>/            # 每个 Skill 一个独立目录
    SKILL.md
    examples/
data/
  ideas.json                # 选题池
  calendar.json             # 发布日历
  settings.json             # 非敏感站点设置
public/
  uploads/                  # 后台上传的封面和附件
  downloads/                # 构建/启动时生成的 Skill ZIP
```

文章和 Skill 使用 Front Matter 保存结构化元数据。文章状态为 `idea`、`draft`、`review`、`scheduled`、`published`、`archived`。只有 `published` 且发布时间不晚于当前时间的内容会公开。

## 日常创作流程

1. 在选题池记录问题或趋势信号。
2. 在 AI 创作室生成提纲、初稿或平台版本，人工核对事实。
3. 在内容流水线保存文章；已有文章停止输入 1.5 秒后会自动保存。
4. 将状态改为审核、待发布或已发布，并设置发布时间。
5. 在公众号、小红书、知乎后台人工发布对应版本。
6. 用 GitHub Desktop 检查差异、提交并推送。

MediFlow 不在网页中保存 GitHub 凭据，也不会自动执行 `pull` 或 `push`。

## GitHub 与换电脑

首次关联私有仓库：

```bash
git branch -M main
git remote add origin git@github.com:<你的账号>/MediFlow.git
git push -u origin main
```

在另一台电脑恢复：

```bash
git clone git@github.com:<你的账号>/MediFlow.git
cd MediFlow
npm install
cp .env.example .env.local
npm run dev
```

真实口令和 API 密钥不会跟随 Git，请在每台电脑单独配置 `.env.local`。切换电脑前先 Push，开始工作前先 Pull。若 Markdown 发生冲突，保留两边需要的段落、删除冲突标记，再重新构建验证；不要用强制覆盖命令处理内容冲突。

## 验证与构建

```bash
npm run lint
npm test
npm run build
npm start
```

`npm run dev` 和 `npm run build` 会重新生成 `public/downloads/*.zip`。上传限制为 JPG、PNG、WebP、GIF 或 PDF，单个文件最大 8MB。

## 部署

这是一个标准 Next.js Node 应用。公开站可部署到 Vercel 或其他支持 Next.js 的平台，并由 GitHub Push 触发构建。

生产环境默认不要设置 `ADMIN_ENABLED=true` 和 `NEXT_PUBLIC_ADMIN_ENABLED=true`，这样后台及本地写入能力保持关闭。线上内容通过本地工作台编辑、Git 提交后重新部署；线上环境不直接写仓库文件。

## 安全提醒

- 源码仓库建议设为私有。
- 不要提交 `.env.local`、API 密钥、管理口令或会话 Cookie。
- 发布前检查 AI 生成的价格、日期、数据、效果承诺和引用。
- 如果管理端口暴露到局域网或公网，请使用强口令和 HTTPS；推荐仅在本机使用后台。
