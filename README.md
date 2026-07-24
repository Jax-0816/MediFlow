# MediFlow

MediFlow 是一个本地优先的个人 AI 内容操作系统：把趋势信号、内容生产、发布节奏和可复用资产放进同一个私有工作台，同时以一个受严格可见性规则约束的公开站展示已发布内容。文章、Skill、排期和趋势数据均以仓库中的 Markdown、JSON 与资源文件保存，可通过 GitHub 在多台电脑间同步。

## 工作区与核心流程

私有后台由共享的登录壳和四个清晰边界的工作区组成：

- **趋势情报**（`/admin/intelligence`）：采集或手动记录 AI 热点，进行趋势分析并形成推荐选题。
- **内容生产**（`/admin/production`）：将选题推进为提纲、正文、平台版本、人工审核和待发布文章；`/admin/production/create` 是 AI 创作入口。
- **发布运营**（`/admin/publishing`）：维护公众号、小红书和知乎的人工发布排期与状态。
- **资产管理**（`/admin/assets`）：查看内容资产，上传图片或附件，并管理仓库中的 Skill。

核心流转是：**热点信号 → AI 趋势分析 → 推荐选题 → 内容生产 → 人工审核 → 发布排期 → 人工发布 → 公开站展示**。在趋势情报中选择“进入生产”会以 `topicId` 将选题带到创作入口；保存为草稿后，仍须人工核对并决定审核、排期与发布。后台不自动调用第三方平台发布接口。

`/admin` 会跳转到浏览器中上次使用的工作区（默认内容生产）；进入任一工作区路由（包括直接打开链接和跨工作区交接）都会保存该偏好。系统设置位于全局页头的 `/admin/settings`，不属于四个业务工作区，也不会覆盖工作区偏好。完整边界、接口与扩展规则见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 功能

- 公开站：首页、文章、分类/标签筛选、搜索、Skill 库、详情页、ZIP 下载、RSS、Sitemap、关于页。
- 私有工作台：趋势采集与分析、推荐选题、AI 创作、内容队列、人工审核、发布日历、素材上传、Skill 资产和同步状态。
- 内容安全：公开页面只读取发布时间已到的 `published` 内容；草稿、审核、待发布、未来发布和归档内容不会出现在公开页面。
- 本地写入：文章和 Skill 写入经过结构验证、安全路径检查和原子替换；业务 JSON 以格式化的原子写入保存。删除内容建议先改为归档。
- AI 接口：兼容 OpenAI Chat Completions API，支持选题、提纲、正文、SEO、多平台改写、封面提示词和趋势分析。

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

`.env.local` 已被 Git 忽略，不会随代码提交。没有配置 `AI_API_KEY` 时，其余工作台功能仍可使用，AI 创作和趋势分析会给出明确提示。

## 内容与目录

日常新增或维护 Skill 时，先看根目录的 `SKILLS.md`，里面有完整模板、命名规则和打包命令。

```text
app/
  admin/
    intelligence/           # 趋势情报路由
    production/             # 内容生产与 AI 创作路由
    publishing/             # 发布运营路由
    assets/                 # 资产管理路由
  api/admin/                # 已认证的本地内容与管理接口
  api/ai/                   # 已认证的 AI 生成与趋势分析接口
components/admin/
  shell/                    # 共享后台壳、工作区切换与导航
  workspaces/               # 各工作区专属界面
content/
  articles/posts/           # 每篇文章一个带 Front Matter 的 Markdown 文件
  skills/<slug>/            # 每个 Skill 一个独立目录
    SKILL.md
    examples/
data/
  trends.json               # 热点信号
  topics.json               # 推荐选题
  trend-collections.json    # 最近采集记录
  calendar.json             # 发布日历
  ideas.json                # 保留的历史/通用选题数据
  settings.json             # 非敏感站点设置
public/
  uploads/                  # 后台上传的封面和附件
  downloads/                # 构建/启动时生成的 Skill ZIP
docs/
  ARCHITECTURE.md           # 多工作区架构与安全扩展规则
```

文章和 Skill 使用 Front Matter 保存结构化元数据；趋势、选题、采集记录和日历使用可读、可 Git diff 的 JSON。文章状态为 `idea`、`draft`、`review`、`scheduled`、`published`、`archived`。只有 `published` 且发布时间不晚于当前时间的内容会公开。

## 日常创作流程

1. 在趋势情报记录或采集信号，确认 AI 趋势分析与推荐选题。
2. 将一个推荐选题送入内容生产，使用 AI 创作生成角度、提纲、初稿或平台版本。
3. 人工核对事实、价格、日期、数据、引用与表达后，保存草稿并在内容生产队列继续编辑。
4. 将内容改为审核或待发布，在发布运营中安排公众号、小红书、知乎的任务。
5. 在各平台后台人工发布，再将文章和日历状态更新为已发布。
6. 只有状态为 `published` 且发布时间已到的文章或 Skill 才会被公开站读取；用 GitHub Desktop 检查差异、提交并推送。

MediFlow 不在网页中保存 GitHub 凭据，也不会自动执行 `pull`、`push` 或第三方平台发布。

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

真实口令和 API 密钥不会跟随 Git，请在每台电脑单独配置 `.env.local`。切换电脑前先 Push，开始工作前先 Pull。若 Markdown 或 JSON 发生冲突，保留两边需要的内容、删除冲突标记，再重新构建验证；不要用强制覆盖命令处理内容冲突。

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
