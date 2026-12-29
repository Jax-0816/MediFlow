# MediFlow 多工作区架构

## 定位与边界

MediFlow 是本地优先的个人 AI 内容操作系统。它把内容工作拆分为四个业务工作区，但所有工作区运行在同一个已认证的后台壳中：共享登录状态、全局 Git 同步状态、移动端菜单和系统设置入口；不共享“顺手读取全部业务数据”的职责。

`/admin` 是入口而不是业务页。它从浏览器 `localStorage` 的 `mediflow:last-workspace` 读取上次工作区，缺失或无效时默认进入内容生产；共享壳观察到任一工作区路由（包括直接加载、嵌套路由和情报到生产的交接）时都会更新该键。`/admin` 与 `/admin/settings` 不写入该键；后者是位于页头的全局系统状态页，不计入四个业务工作区。

| 工作区 | 路由 | 负责什么 | 不负责什么 |
| --- | --- | --- | --- |
| 趋势情报 | `/admin/intelligence` | 热点信号、趋势分析、推荐选题 | 文章编辑、发布排期、素材与 Skill 管理 |
| 内容生产 | `/admin/production`、`/admin/production/create`、`/admin/production/video`、`/admin/production/cut` | 草稿、AI 创作、审核准备、平台版本、文章转图片视频、OpenCut 精剪交接 | 趋势采集、最终第三方平台发布 |
| 发布运营 | `/admin/publishing` | 图文与已渲染视频的发布日历、平台任务、人工发布状态 | 视频渲染、自动发布、平台凭据 |
| 资产管理 | `/admin/assets` | 文章与视频项目浏览、上传素材、Skill 浏览与管理指引 | 趋势评分、发布自动化 |

## 路由、导航与数据加载

`app/admin/layout.tsx` 在生产环境仅当 `ADMIN_ENABLED=true` 或 `NEXT_PUBLIC_ADMIN_ENABLED=true` 时开放后台；所有业务接口还要求已认证会话。`components/admin/shell/AdminShell.tsx` 提供共享壳，`WorkspaceSwitcher` 只切换四个工作区，`WorkspaceNav` 只显示当前工作区的二级导航。内容生产额外显示“内容生产”和“新建内容”；其他三个工作区各有一个首页入口。

每个工作区只在自身页面加载所需数据：

| 工作区 | 初始读取 | 写入/动作接口 | 持久化位置 |
| --- | --- | --- | --- |
| 趋势情报 | `GET /api/admin/trends`、`GET /api/admin/topics` | `PUT /api/admin/trends`、`PUT /api/admin/topics`、`POST /api/admin/trend-sources/collect`、`POST /api/ai/trend-analysis` | `data/trends.json`、`data/topics.json`、`data/trend-collections.json` |
| 内容生产 | 首页：`GET /api/admin/articles`、`GET /api/admin/calendar`；创作入口带 `topicId` 时：`GET /api/admin/topics`；视频页/剪辑台：`GET /api/admin/video-projects` | 文章与日历原有接口；视频项目 CRUD、分镜生成、私有素材上传、本地渲染、OpenCut 项目包导出、精剪状态更新与最终 MP4 回收 | 文章 Markdown、`data/calendar.json`、`data/video-projects/*.json`、`.mediflow/video-projects/`、`.mediflow/opencut-projects/` |
| 发布运营 | 基础页先读 `GET /api/admin/calendar`、`GET /api/admin/articles`；视频队列独立读 `GET /api/admin/video-projects` | `PUT /api/admin/calendar`；`POST /api/admin/video-projects/<id>/schedule` | `data/calendar.json`、视频项目状态 JSON |
| 资产管理 | 基础页读 `GET /api/admin/articles`、`GET /api/admin/skills`、`GET /api/admin/calendar`；打开视频标签时才读 `GET /api/admin/video-projects` | 文章编辑：`POST /api/admin/articles`；公开素材上传：`POST /api/admin/upload` | 文章 Markdown、Skill、`public/uploads/`、日历 JSON；视频项目只读展示 |

资产管理读取日历仅为了让其共享文章编辑器同步关联发布任务；这不是发布运营职责的迁移。Skill 数据来自目录扫描，后台当前提供 `POST /api/admin/skills` 以保存 Skill，但资产页的常规新增方式仍是手动放入 `content/skills/<slug>/` 后打包。

系统设置按需读取 `GET /api/admin/git` 和 `GET /api/admin/system`，只展示配置状态，绝不返回密钥原文。

## `topicId` 交接

趋势情报中选择推荐选题后，先将该选题状态写为“已选择”，再跳转到：

```text
/admin/production/create?topicId=<URL 编码的推荐选题 ID>
```

内容生产通过认证的创作记录接口在服务端解析 `topicId`，保留选题标题、已有角度及可用来源资料的固定快照；每日选题兼容 `handoffId`。URL 仅传标识符，不传未验证资料。再次打开同一来源时优先继续最近打开的创作，显式另起一稿才创建新记录；来源更新不覆盖既有快照。无法解析来源时显示错误并保留手动输入入口。

## 持久化与人工控制

- 文章保存在 `content/articles/posts/<slug>.md`，使用 Front Matter 存储元数据和渠道版本，正文为 Markdown。保存前经 `articleSchema` 校验；重命名时先原子写入新文件，再删除旧文件。
- Skill 保存在 `content/skills/<slug>/SKILL.md`，同样使用 Front Matter；可附带 `examples/`、README、脚本或素材。下载 ZIP 位于 `public/downloads/`，由启动或构建过程生成，不应手改生成包。
- 趋势、推荐选题、采集历史、日历、历史/通用选题和非敏感设置位于 `data/*.json`。JSON 以缩进格式原子写入，保持可读和可 Git diff。
- 上传仅接受 JPG、PNG、WebP、GIF、PDF，单文件不超过 8MB，并写入 `public/uploads/` 的受控文件名。
- AI 可以生成趋势判断、选题角度、提纲、正文、元数据、封面提示词和平台改写；AI 不能自行确认事实、改变为已发布状态、提交 Git 或发布到外部平台。人工必须审核事实、价格、日期、数据、引用与表达，并在各平台后台手动发布。

### 图片视频的存储与状态

- 视频项目元数据经 `videoProjectSchema` 校验后原子写入 `data/video-projects/<id>.json`，纳入 Git。项目固定为 1080×1920、9:16、30fps、6–10 幕、总时长 30–60 秒。
- 分镜图片、旁白、背景音乐、渲染缓存、MP4 和可选的 `video-shotcraft` 参考库写入 `.mediflow/`。该目录被 Git 忽略，也不属于 Next.js 的 `public/` 静态目录。
- OpenCut 交接包写入 `.mediflow/opencut-projects/<id>/`，压缩包内的 `manifest.json` 只使用相对路径；`final-cut` 回收文件写入 `.mediflow/video-projects/<id>/final-output/`，不写入 `public/`。
- 私有素材使用安全 basename 保存，只能通过已认证的素材、输出接口访问。项目 JSON 不保存绝对路径，目录层级由服务端安全 resolver 决定。
- 用户在 GPT 中手动生成图片；MediFlow 不调用生图 API。旁白文本可由模型辅助生成，但音频由用户上传，不接入自动 TTS。
- 渲染器只接受素材完整的项目，使用 Remotion 组合确定性运镜、字幕、转场及可选音频。状态由服务端在 `ready → rendering → rendered` 或 `failed` 之间更新，客户端不能伪造。
- OpenCut 交接状态由服务端维护：`none → exported → editing → finalized`。导出接口生成项目包，精剪状态接口只允许已导出项目进入 `editing`，最终 MP4 回收后进入 `finalized`；发布仍由人工排期和人工发布完成。
- OpenCut 是本地渲染后的可选精剪分支，不是发布前置条件。输出接口优先返回 `finalCut`；项目没有回收成片时继续返回 Remotion 的 `outputFile`，因此用户可以跳过 OpenCut，直接使用 MediFlow 草稿进入人工排期。
- `POST /api/admin/video-projects/<id>/schedule` 只接受已渲染项目、日期和允许的平台，创建或更新一条“待发布”日历任务，并由服务端将项目更新为 `scheduled`。进程内串行队列覆盖项目、日历读取和两次写入；日历失败时回滚项目，若回滚也失败则保留可重试的 `scheduled` 状态并返回明确恢复错误。它不接受客户端提交 `published`，最终发布仍由人工完成。
- `npm run video:setup` 只把固定提交的 `video-shotcraft` 安装到 `.mediflow/tools/video-shotcraft/` 作为镜头参考；基础渲染使用 MediFlow 内置配方，不依赖上游仓库或其音频素材。
- Remotion 4.x 当前允许个人、非营利组织和最多 3 名员工的营利组织免费使用；超过 3 名员工的营利组织需要 Company License。升级到 5.x 前必须重新核对条款；`video-shotcraft` 参考代码按 Apache-2.0 使用。

## 公开可见性闸门

公开站通过内容读取层过滤文章与 Skill：只有状态为 `published` 且发布时间（文章使用 `publishedAt`，Skill 使用 `updatedAt`）不晚于当前时间的条目可见。草稿、审核、待发布、未来发布时间与归档条目不得通过公开文章页、Skill 页、搜索、RSS 或 Sitemap 泄露。后台读取会显式请求包含未发布内容，并且仍受认证保护。

## 目录树

```text
app/
  admin/                         # 四个工作区路由、入口与设置
  api/admin/                     # 已认证的本地管理接口
  api/ai/                        # 已认证的 AI 接口
components/admin/
  shell/                         # 共享后台壳与工作区导航
  workspaces/
    intelligence/                # 趋势情报界面
    production/                  # 内容生产与创作流程
    publishing/                  # 发布日历与运营概览
    assets/                      # 内容、素材与 Skill 资产界面
lib/admin/
  workspace-registry.ts          # 工作区 ID、路由和元数据的唯一来源
  workspace-memory.ts            # 上次工作区本地存储
  handoff.ts                     # `topicId` 交接构建与解析
  persistence.ts                 # 保存队列与安全替换辅助函数
content/
  articles/posts/                # Markdown 文章
  skills/<slug>/SKILL.md         # Skill 源文件
data/                            # 可 Git diff 的业务 JSON
  video-projects/<id>.json       # 视频分镜、提示词和状态
.mediflow/                       # Git 忽略的私有二进制与本地工具
  video-projects/<id>/           # images、audio、output 与缓存
  tools/video-shotcraft/         # 可选固定版本镜头参考库
video/remotion/                  # 本地图片视频组合
public/uploads/                  # 受控上传文件
public/downloads/                # 生成的 Skill ZIP
```

## 安全扩展规则

1. 先在 `lib/admin/workspace-registry.ts` 定义新工作区的 ID、路由和元数据，再添加路由、导航和专属组件；不要在多个组件中复制工作区列表。
2. 保持一个工作区一个清晰的业务所有权。跨工作区读取必须有明确原因，并在组件注释和本文档中写明；不要让共享壳承担业务数据加载。
3. 新增交接只传递最小、可验证的标识符（如 `topicId`），在目标工作区从已认证 API 重读数据。无效或缺失交接必须可降级为人工继续操作。
4. 所有写入保持 schema 校验、安全路径校验和原子写入；客户端状态只能在成功写入后作为最终状态确认。JSON 要格式化，Markdown 要保留 Front Matter 约束。
5. 新增公开内容类型必须复用或加强 `published` 加发布时间的可见性闸门，并验证公开页面、搜索、RSS 和 Sitemap 不会读取未发布内容。
6. 不在网页、仓库数据或日志中保存 API Key、平台登录凭据、会话 Cookie 或 GitHub 凭据；不新增自动 `pull`、`push` 或第三方平台自动发布。
7. 更新功能时同步检查本文件、README、TODO 和 AGENTS.md；趋势中心扩张、自动生图、自动 TTS、生成式图生视频与自动发布仍不在当前范围，不能作为无关变更顺手加入。

## 视频恢复与迁移

Git 可恢复 `data/video-projects/` 中的分镜、提示词和状态，但不会恢复 `.mediflow/` 中的二进制。换电脑时应单独复制 `.mediflow/video-projects/`，或在目标电脑按原分镜重新上传图片与音频；镜头参考库可通过 `npm run video:setup` 重建。渲染失败不会删除原素材，先检查素材引用和 `MEDIFLOW_BROWSER_EXECUTABLE`，再在同一项目重试。
# 每日选题的独立边界

`/admin/intelligence/daily-topics` 属于趋势情报工作区，使用共享后台壳与认证。它通过 `lib/daily-topics/source.ts` 从固定拾知 HTTPS 地址读取版本 1 JSON，限制超时、响应体大小、版本、重复 ID 和来源链接；不解析 HTML，不扩展现有趋势采集引擎。

`lib/daily-topics/store.ts` 将当期缓存写入 `.mediflow/daily-topics/latest.json`，用户条目与交接快照写入同目录 `library.json`。两个文件均在 Git 忽略的私有目录中，公开站不引用。写入经过 schema 校验、文件锁、版本检查及原子替换；坏文件不会被当成空库覆盖。每日更新只替换当期，失败保留上一期；取消收藏保留已编辑稿件，用户资料快照不随上游变化。

认证接口 `/api/admin/daily-topics` 提供 GET 当期、POST `refresh`、POST `open`、GET/PUT `library`、POST `handoffs` 和 GET `handoffs/:id`。打开详情时校验当期及条目快照，再固定服务端参考资料；后续刷新不改变正在编辑的资料。保存只更新指定条目且须携带 `expectedRevision`；版本冲突返回 409，前端保留未保存输入。收藏操作只更新收藏字段，不覆盖未保存草稿。该模块不读写已有 `topics.json`，也不伪造趋势 ID 或 AI 分数。

「用此选题创作」先完成稿件保存，再为同一条目版本幂等创建固定交接快照，导航到 `/admin/production/create?handoffId=...`。创作室从认证接口重读资料，保留原 `topicId` 路径兼容；来源上下文用于角度、大纲和正文，平台改写仍以已确认正文为准。每日选题使用 `general-knowledge` 领域提示，普通入口默认 `ai-commerce`。用户可移除参考资料并重置下游生成内容。

运行边界仍为本地 Node 工作台，生产默认关闭后台。口播稿保存与正式文章草稿保存是两个独立动作，AI 生成结果不自动发布。上游需完成 `dist/issue.json` 发布后才能首次取得实时数据；刷新失败有明确状态与重试入口。

写锁使用 `proper-lockfile` 的心跳与失效恢复，崩溃遗留锁过期后可以重试。损坏的当期缓存可重建；损坏或 `null` 的私人库会明确报错，不会初始化为空库覆盖。库与缓存独立读取，已交接条目可在「草稿与创作」继续找到。

## 本机创作记录

选题到成稿通过 `.mediflow/creations/<id>.json` 保存完整创作进度。该目录被 Git 忽略，不跨电脑同步。创作记录包含固定来源快照、角度、提纲、正文、平台稿及其正文依据、人工核对状态、元数据、当前步骤与已保存文章的关联。暂存不改变最近打开的排序；两个页面使用版本检查避免静默覆盖。

`/api/admin/creations` 提供列表和打开/新建入口；单记录接口更新工作流，独立 article 动作在人工确认后保存文章。所有接口使用现有认证。文章关联是可选的：旧文章以及本机创作记录丢失后的文章继续可读可编辑，公开可见性仍由文章状态与发布时间决定，来源快照不进入公开正文。

创作记录暂存和文章保存分别显示状态。文章保存需检查版本并保持重试不重复创建；编辑器里的新修改不得被旧创作进度静默覆盖。尚未完成的生成请求不恢复执行，切换记录后迟到的响应不得影响新记录。
