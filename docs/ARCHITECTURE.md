# MediFlow 多工作区架构

## 定位与边界

MediFlow 是本地优先的个人 AI 内容操作系统。它把内容工作拆分为四个业务工作区，但所有工作区运行在同一个已认证的后台壳中：共享登录状态、全局 Git 同步状态、移动端菜单和系统设置入口；不共享“顺手读取全部业务数据”的职责。

`/admin` 是入口而不是业务页。它从浏览器 `localStorage` 的 `mediflow:last-workspace` 读取上次工作区，缺失或无效时默认进入内容生产；共享壳观察到任一工作区路由（包括直接加载、嵌套路由和情报到生产的交接）时都会更新该键。`/admin` 与 `/admin/settings` 不写入该键；后者是位于页头的全局系统状态页，不计入四个业务工作区。

| 工作区 | 路由 | 负责什么 | 不负责什么 |
| --- | --- | --- | --- |
| 趋势情报 | `/admin/intelligence` | 热点信号、趋势分析、推荐选题 | 文章编辑、发布排期、素材与 Skill 管理 |
| 内容生产 | `/admin/production`、`/admin/production/create` | 草稿、AI 创作、审核准备、平台版本 | 趋势采集、最终第三方平台发布 |
| 发布运营 | `/admin/publishing` | 发布日历、平台任务、人工发布状态 | 生成或修改趋势与 Skill |
| 资产管理 | `/admin/assets` | 内容资产浏览、上传素材、Skill 浏览与管理指引 | 趋势评分、发布自动化 |

## 路由、导航与数据加载

`app/admin/layout.tsx` 在生产环境仅当 `ADMIN_ENABLED=true` 或 `NEXT_PUBLIC_ADMIN_ENABLED=true` 时开放后台；所有业务接口还要求已认证会话。`components/admin/shell/AdminShell.tsx` 提供共享壳，`WorkspaceSwitcher` 只切换四个工作区，`WorkspaceNav` 只显示当前工作区的二级导航。内容生产额外显示“内容生产”和“新建内容”；其他三个工作区各有一个首页入口。

每个工作区只在自身页面加载所需数据：

| 工作区 | 初始读取 | 写入/动作接口 | 持久化位置 |
| --- | --- | --- | --- |
| 趋势情报 | `GET /api/admin/trends`、`GET /api/admin/topics` | `PUT /api/admin/trends`、`PUT /api/admin/topics`、`POST /api/admin/trend-sources/collect`、`POST /api/ai/trend-analysis` | `data/trends.json`、`data/topics.json`、`data/trend-collections.json` |
| 内容生产 | 首页：`GET /api/admin/articles`、`GET /api/admin/calendar`；创作入口带 `topicId` 时：`GET /api/admin/topics` | `POST /api/admin/articles`、`PUT /api/admin/calendar`、`POST /api/ai/generate` | `content/articles/posts/<slug>.md`、`data/calendar.json` |
| 发布运营 | `GET /api/admin/calendar`、`GET /api/admin/articles` | `PUT /api/admin/calendar` | `data/calendar.json` |
| 资产管理 | `GET /api/admin/articles`、`GET /api/admin/skills`、`GET /api/admin/calendar` | 文章编辑：`POST /api/admin/articles`；上传：`POST /api/admin/upload` | 文章 Markdown、`content/skills/<slug>/SKILL.md`、`public/uploads/`、以及编辑文章时的日历 JSON |

资产管理读取日历仅为了让其共享文章编辑器同步关联发布任务；这不是发布运营职责的迁移。Skill 数据来自目录扫描，后台当前提供 `POST /api/admin/skills` 以保存 Skill，但资产页的常规新增方式仍是手动放入 `content/skills/<slug>/` 后打包。

系统设置按需读取 `GET /api/admin/git` 和 `GET /api/admin/system`，只展示配置状态，绝不返回密钥原文。

## `topicId` 交接

趋势情报中选择推荐选题后，先将该选题状态写为“已选择”，再跳转到：

```text
/admin/production/create?topicId=<URL 编码的推荐选题 ID>
```

内容生产创作入口从 `/api/admin/topics` 查找同一个 ID，并只把匹配条目的标题作为初始选题文本。未找到、已删除或读取失败时，页面给出提示，但保留人工输入选题继续创作的能力。不要把完整趋势对象、分析结果或未验证的客户端数据塞进 URL，也不要在此交接中绕过认证或持久化。

## 持久化与人工控制

- 文章保存在 `content/articles/posts/<slug>.md`，使用 Front Matter 存储元数据和渠道版本，正文为 Markdown。保存前经 `articleSchema` 校验；重命名时先原子写入新文件，再删除旧文件。
- Skill 保存在 `content/skills/<slug>/SKILL.md`，同样使用 Front Matter；可附带 `examples/`、README、脚本或素材。下载 ZIP 位于 `public/downloads/`，由启动或构建过程生成，不应手改生成包。
- 趋势、推荐选题、采集历史、日历、历史/通用选题和非敏感设置位于 `data/*.json`。JSON 以缩进格式原子写入，保持可读和可 Git diff。
- 上传仅接受 JPG、PNG、WebP、GIF、PDF，单文件不超过 8MB，并写入 `public/uploads/` 的受控文件名。
- AI 可以生成趋势判断、选题角度、提纲、正文、元数据、封面提示词和平台改写；AI 不能自行确认事实、改变为已发布状态、提交 Git 或发布到外部平台。人工必须审核事实、价格、日期、数据、引用与表达，并在各平台后台手动发布。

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
7. 更新功能时同步检查本文件、README、TODO 和 AGENTS.md；短视频及趋势中心扩张仍属于未来评估范围，不能作为无关变更顺手加入。
