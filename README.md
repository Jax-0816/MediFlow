# MediFlow

MediFlow 是一个本地优先的个人 AI 内容操作系统：把趋势信号、内容生产、发布节奏和可复用资产放进同一个私有工作台，同时以一个受严格可见性规则约束的公开站展示已发布内容。文章、Skill、排期和趋势数据均以仓库中的 Markdown、JSON 与资源文件保存，可通过 GitHub 在多台电脑间同步。

## 工作区与核心流程

私有后台由共享的登录壳和四个清晰边界的工作区组成：

- **趋势情报**（`/admin/intelligence`）：采集或手动记录 AI 热点，进行趋势分析并形成推荐选题。
- **内容生产**（`/admin/production`）：将选题推进为提纲、正文、平台版本、人工审核和待发布文章；`/admin/production/create` 是 AI 创作入口，`/admin/production/video` 负责把文章制作成竖屏图片视频，`/admin/production/cut` 负责与 OpenCut 交接精剪成片。
- **发布运营**（`/admin/publishing`）：维护公众号、小红书、知乎及已渲染视频的人工发布排期与状态。
- **资产管理**（`/admin/assets`）：查看文章与视频项目，上传公开图片或附件，并管理仓库中的 Skill。

核心流转是：**热点信号 → AI 趋势分析 → 推荐选题 → 内容生产 → 人工审核 → 发布排期 → 人工发布 → 公开站展示**。文章还可以分支为：**文章 → 6–10 个分镜 → GPT 手动生图 → 上传图片与可选配音 → 本地 Remotion 生成草稿 → OpenCut 手工精剪 → 回收最终 MP4 → 人工发布排期**。在趋势情报中选择“进入生产”会以 `topicId` 将选题带到创作入口；保存为草稿后，仍须人工核对并决定审核、排期与发布。后台不自动调用图片生成或第三方平台发布接口。

`/admin` 会跳转到浏览器中上次使用的工作区（默认内容生产）；进入任一工作区路由（包括直接打开链接和跨工作区交接）都会保存该偏好。系统设置位于全局页头的 `/admin/settings`，不属于四个业务工作区，也不会覆盖工作区偏好。完整边界、接口与扩展规则见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 功能

- 公开站：首页、文章、分类/标签筛选、搜索、Skill 库、详情页、ZIP 下载、RSS、Sitemap、关于页。
- 私有工作台：趋势采集与分析、推荐选题、AI 创作、内容队列、文章转视频、人工审核、发布日历、素材上传、Skill 资产和同步状态。
- 内容安全：公开页面只读取发布时间已到的 `published` 内容；草稿、审核、待发布、未来发布和归档内容不会出现在公开页面。
- 本地写入：文章和 Skill 写入经过结构验证、安全路径检查和原子替换；业务 JSON 以格式化的原子写入保存。删除内容建议先改为归档。
- AI 接口：兼容 OpenAI Chat Completions API，支持选题、提纲、正文、SEO、多平台改写、封面提示词和趋势分析。
- 图片视频：默认生成 1080×1920、9:16、30fps、30–60 秒的本地 MP4；图片由用户在 GPT 中手动生成，MediFlow 只生成提示词、接收上传并执行电影化运镜、字幕和转场。剪辑台可导出包含 `manifest.json`、分镜、音频和本地草稿的 OpenCut 项目包，再接收 OpenCut 导出的 MP4 成片。

## 从选题继续到成稿

从推荐选题或每日选题进入 AI 创作室后，已完成的角度、提纲、正文和平台稿会自动暂存在本机。请等待“创作已保存到本机”再关闭页面；失败时保留输入并重试。再次打开同一选题会继续最近打开的一稿，也可以选择旧稿或“另起一稿”。手动输入选题仍然可用。

暂存不等于保存文章。核对内容后主动保存文章草稿，再直接进入对应文章编辑。重复保存更新同一篇；如果文章已被其他页面修改，先处理冲突或另存新稿，避免覆盖。生成尚未完成时退出，只恢复最后成功暂存的结果。

创作记录位于 `.mediflow/creations/`，仅本机后台读取，不进入 Git，也不会显示在公开站。各电脑独立创作；请保留该目录，删除或重新解压替换整个项目目录可能丢失未成稿进度。正式文章仍按原规则保存到 Markdown，旧文章不依赖本机创作记录。

## 首次运行

要求 Node.js 22.13 或更高版本。

### Windows 10/11 一键启动

推荐使用 Windows 10、Edge 或 Chrome，并将显示缩放设为 100% 或 125%。这两档分别按约 1920×1080 和 1536×864 的浏览器 CSS 视口适配；MediFlow 仍是本机 Next.js Web 应用，不需要 Electron。

1. 安装 Node.js 22.13.0 或更高版本，并通过 GitHub Desktop/Git 克隆仓库，或在 GitHub 选择 Code → Download ZIP 后完整解压到本机。无需修改源代码。
2. 双击仓库根目录的 `Start-MediFlow.cmd`。完成本机配置后，启动器会在缺少依赖时执行 `npm install`（需要联网）。
3. 若尚无 `.env.local`，启动器会从 `.env.example` 安全复制一份并停止。填写 `ADMIN_PASSWORD`、至少 32 位的 `SESSION_SECRET` 和可选 AI 配置后，再次双击启动。
4. 启动器等待 `http://localhost:3000/admin` 就绪后才打开默认浏览器。不要关闭启动窗口；关闭窗口会停止本地服务。

也可以从 PowerShell 或 Windows Terminal 启动：

```powershell
npm run windows:start
```

ZIP 下载没有 Git 记录，设置页会显示状态未知，不影响本机创作。需要更新软件时可重新下载，但请先备份原目录的 `.env.local`、`.mediflow/` 和自己的文章/素材，避免覆盖本机工作。Git 状态只反映本地改动，不代表已经 push。

启动器不会覆盖已有 `.env.local`，不会自动执行 Git pull/push，也不会安装 Node.js、浏览器或 GitHub Desktop。失败时窗口会保留中文错误；重点检查 Node 版本、网络、依赖安装日志和 3000 端口是否已占用。

视频渲染会依次查找 Remotion headless shell、Chrome 和 Edge。自动查找失败时，在 `.env.local` 中填写一个实际存在的绝对路径，例如：

```dotenv
MEDIFLOW_BROWSER_EXECUTABLE=C:\Program Files\Google\Chrome\Application\chrome.exe
```

常见位置还包括：

- `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`
- `%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe`
- `%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe`

Windows 实机首次迁移后请做一次烟雾检查：

1. 在 100% 和 125% 显示缩放下分别双击启动，确认 Edge/Chrome 自动打开且页面没有整页横向滚动。
2. 登录后台，依次进入趋势情报、内容生产、发布运营、资产管理和设置，确认侧栏、粘性页头、标题按钮与密集表格可用。
3. 保存一篇测试草稿并上传一个允许类型的测试文件，确认本地写入和路径显示正常。
4. 在设置页点击 GitHub Desktop 入口，确认当前 GitHub 仓库能打开。
5. 为一个素材完整的视频项目执行一次 Remotion 渲染，确认 MP4 可下载；若失败，检查 `MEDIFLOW_BROWSER_EXECUTABLE`。

### macOS / Linux 手动启动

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

视频渲染会自动查找本机 Chromium。使用其他 Chromium 可在 `.env.local` 配置绝对路径：

```dotenv
MEDIFLOW_BROWSER_EXECUTABLE=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome
```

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
  video-projects/           # 纳入 Git 的视频项目 JSON 元数据
.mediflow/                  # Git 忽略：私有图片、音频、缓存、工具与 MP4
  video-projects/<id>/
  tools/video-shotcraft/
video/remotion/             # 图片视频 Remotion 组合
scripts/
  install-video-shotcraft.mjs
public/
  uploads/                  # 后台上传的封面和附件
  downloads/                # 构建/启动时生成的 Skill ZIP
docs/
  ARCHITECTURE.md           # 多工作区架构与安全扩展规则
```

文章和 Skill 使用 Front Matter 保存结构化元数据；趋势、选题、采集记录和日历使用可读、可 Git diff 的 JSON。文章状态为 `idea`、`draft`、`review`、`scheduled`、`published`、`archived`。只有 `published` 且发布时间不晚于当前时间的内容会公开。

## 日常创作流程

### 每日选题（拾知）

在「趋势情报 → 每日选题」浏览拾知当期 TOP 3 和五类选题，可搜索、筛选、查看来源与拍法，收藏或编辑并保存口播稿。点击「用此选题创作」会先保存最新修改，再把来源、摘要、拍摄思路和口播参考稿带入创作室；内容按原题材创作，原有 AI 电商入口保持不变。

数据源为 `https://jax-0816.github.io/shizhi/issue.json`（版本 1）。拾知仓库需先合并 JSON 导出改动并完成 GitHub Pages 发布；未发布时页面显示更新失败，保留最后成功获取的一期。页面打开时最多每小时自动检查一次，也可手动更新，不要求本机全天运行。

当前期缓存、收藏、口播稿和固定版本的创作交接资料保存在本机 `.mediflow/daily-topics/`。这些文件不进入 Git；更换电脑前如需保留，请单独备份。刷新当期不会删除已保存资料，取消收藏也不会删除口播稿。编辑后点击「保存口播稿」或「用此选题创作」完成保存；关闭未保存编辑时会提示。

第一版不提供整期历史回看、原站收藏导入或跨电脑同步。口播模板与 AI 输出均需核对来源和事实；普通创作室中间步骤仍沿用现有保存行为。

1. 在趋势情报记录或采集信号，确认 AI 趋势分析与推荐选题。
2. 将一个推荐选题送入内容生产，使用 AI 创作生成角度、提纲、初稿或平台版本。
3. 人工核对事实、价格、日期、数据、引用与表达后，保存草稿并在内容生产队列继续编辑。
4. 将内容改为审核或待发布，在发布运营中安排公众号、小红书、知乎的任务。
5. 在各平台后台人工发布，再将文章和日历状态更新为已发布。
6. 只有状态为 `published` 且发布时间已到的文章或 Skill 才会被公开站读取；用 GitHub Desktop 检查差异、提交并推送。

MediFlow 不在网页中保存 GitHub 凭据，也不会自动执行 `pull`、`push` 或第三方平台发布。

## 图片视频流程

1. 在内容生产的文章行点击“创建视频”，或进入 `/admin/production/video` 选择已有项目。
2. 生成并人工校对 6–10 个分镜、字幕、旁白和 GPT 生图提示词。
3. 复制提示词到 GPT 手动生成 9:16 图片，再逐幕上传；如需配音，另行录制并上传 MP3、WAV 或 M4A。MediFlow 不调用生图 API，也不自动 TTS。
4. 确认图片顺序和素材完整后点击本地渲染。完成的 MP4 留在 `.mediflow/video-projects/<id>/output/`，通过登录保护的接口下载。
5. 进入内容生产的“剪辑台”，导出 OpenCut 项目包并下载，在 OpenCut 中完成时间线、转场和音频精剪；完成后将 MP4 上传回 MediFlow。
6. 在发布运营中选择视频号、抖音或小红书和日期，点击“加入人工发布排期”。这一步只生成待办并将项目标记为已排期，不会自动发布或代替人工确认。

OpenCut 目前作为外部桌面编辑器使用。MediFlow 不嵌入编辑器、不保存绝对路径、不自动启动桌面程序，也不依赖 OpenCut 尚未稳定的 Editor API 或 MCP；项目包是可迁移的素材交接格式，最终成片由已认证接口回收到 `.mediflow/` 私有目录。

### 视频流程中三个动作的区别

| 动作 | 在哪里操作 | 实际作用 |
| --- | --- | --- |
| 上传分镜图片、旁白或音乐 | 视频生产的具体项目页面 | 把制作草稿所需的素材交给 MediFlow；本地渲染完成后无需再次上传这个草稿。 |
| 导出 OpenCut 项目包 | 剪辑台 | 下载一个 ZIP 到电脑，其中包含已有分镜、音频、本地草稿和 `manifest.json` 交接清单。解压后需手动把媒体素材导入 OpenCut；它不是可直接打开的 OpenCut 原生工程文件。 |
| 上传最终成片 | 剪辑台 | 选择 OpenCut 精剪后导出的 MP4，把它回收到本机 MediFlow，作为资产下载和发布排期优先使用的最终版本；这不会把视频上传到抖音、视频号或小红书。 |

OpenCut 精剪是可选步骤。若 MediFlow 本地渲染的草稿已经满足发布要求，可以跳过剪辑台的导出与回收，直接进入发布运营排期；只有需要调整时间线、转场、字幕或音频时，才需要下载项目包到本地 OpenCut。

MediFlow 内置少量稳定的镜头运动，并可选安装固定版本的 `video-shotcraft` 作为镜头语言参考：

```bash
npm run video:setup
```

该命令把固定提交安装到 `.mediflow/tools/video-shotcraft/`，不会把上游仓库或其媒体素材加入 Git。基础渲染不依赖此命令，离线时也可继续使用内置镜头配方。

Remotion 4.x 使用其独立许可证：个人、非营利组织，以及最多 3 名员工的营利组织可免费使用；超过 3 名员工的营利组织需要 Company License。升级到 Remotion 5.x 前必须重新核对条款，正式商用时也请以 [Remotion 当前许可证](https://www.remotion.dev/license) 为准。`video-shotcraft` 参考库使用 Apache-2.0，MediFlow 不批量引入其音频素材。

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

真实口令和 API 密钥不会跟随 Git，请在每台电脑单独配置 `.env.local`。视频项目 JSON 会跟随 Git，但 `.mediflow/` 中的图片、音频和 MP4 不会；换电脑前请单独备份并复制 `.mediflow/video-projects/`，需要镜头参考库时重新运行 `npm run video:setup` 即可。若只恢复了 JSON，项目会保留分镜与提示词并提示重新上传缺失素材，不会把私有文件错误地公开。

切换电脑前先 Push，开始工作前先 Pull。若 Markdown 或 JSON 发生冲突，保留两边需要的内容、删除冲突标记，再重新构建验证；不要用强制覆盖命令处理内容冲突。渲染失败时，先检查素材是否完整及 `MEDIFLOW_BROWSER_EXECUTABLE`，修复后在原项目重试，勿删除项目目录。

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
