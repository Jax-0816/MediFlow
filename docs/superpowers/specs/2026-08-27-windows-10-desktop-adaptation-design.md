# MediFlow Windows 10 桌面适配设计

## 背景与目标

MediFlow 保持本地优先的 Next.js Web 应用形态，Node.js 在本机运行，用户通过 Edge 或 Chrome 访问。本次适配面向 Windows 10、1920×1080 显示器，并覆盖 Windows 125% 缩放约 1536×864 的 CSS 视口。

不引入 Electron/Tauri，不改变四个业务工作区、认证、内容数据、公开可见性、AI 人工确认或人工发布流程。目标是让 Windows 安装启动、GitHub Desktop 交接和 Remotion 本地渲染有清晰、可测试的系统适配。

## 设计原则

- 平台差异集中在纯函数和薄启动脚本，不散落到业务组件。
- 不覆盖 `.env.local`，不自动写入口令、API Key 或其他敏感值。
- 不自动执行 Git pull/commit/push，也不自动安装 Node、浏览器或桌面程序。
- 使用参数化进程调用，不拼接 shell 命令。
- 自托管品牌字体，保留 Windows 中文系统字体回退。
- 密集内容在组件内部滚动，不让整个页面出现横向滚动。
- 行为变更采用测试先行；构建和浏览器测量覆盖静态配置无法证明的结果。

## 方案

### Windows 启动入口

根目录 `Start-MediFlow.cmd` 调用 `scripts/windows/start-mediflow.ps1`。PowerShell 只检查 Windows/Node 并转交 Node 启动器；`scripts/windows/launcher.mjs` 负责：

1. 要求 Node.js `>=22.13.0`。
2. `node_modules` 缺失时才运行 `npm install`。
3. `.env.local` 缺失时以排他方式从 `.env.example` 复制，提示填写后停止；已有文件绝不覆盖。
4. 启动 `npm run dev`，轮询 `http://localhost:3000/admin` 最多 60 秒。
5. 就绪后通过默认浏览器打开后台，并等待服务进程；失败时保留可操作的中文错误。

版本解析、启动决策、Windows 路径和条件等待均为可注入测试的纯逻辑。CMD/PowerShell 保持薄层，避免通过扫描脚本文字伪造行为覆盖。

### Remotion 浏览器解析

解析顺序为：

1. 有效的 `MEDIFLOW_BROWSER_EXECUTABLE`。
2. 项目内 Remotion headless shell。
3. `PROGRAMFILES`、`PROGRAMFILES(X86)` 与 `LOCALAPPDATA` 下的 Chrome、Edge。
4. 找不到时返回 `null`，由现有渲染错误处理给出提示。

平台、架构、工作目录、环境变量和文件存在判断均可注入；Windows 路径使用 `path.win32`。

### GitHub Desktop

认证和 origin 读取保持在既有 API 路由。平台命令由纯函数生成：macOS 使用 `open -a "GitHub Desktop" <https-url>`，Windows 使用 `explorer.exe x-github-client://openRepo/<https-url>`。只接受无凭据、无查询参数、无片段的 `https://github.com/<owner>/<repo>`，且 `execFile` 始终以参数数组调用、不开 shell。

### 字体与桌面布局

Manrope 和 Cormorant Garamond 固定为 Fontsource 5.3.0，由根布局导入所需字重；`globals.css` 不再运行时访问 Google Fonts。Windows 字体栈包含 `Segoe UI`、`Microsoft YaHei UI`、`Microsoft YaHei`、`Times New Roman` 和 `SimSun`。

≥1200px 的桌面规则保持 250px 固定侧栏、100dvh 可滚动高度、sticky header，并将工作区限制在 1600px。标题、动作区和长路径允许收缩/换行；表格、日历和选题池无法安全压缩时只在自身范围横向滚动。既有 950px/600px 响应式规则保持不变。

## 安全与数据边界

启动器不处理业务数据。认证、API、Markdown/JSON 原子写入、上传限制、私有视频素材和公开内容闸门保持原样。视频元数据继续只保存安全文件名或相对路径，不写 Windows 盘符绝对路径。

## 验证矩阵

- macOS 开发环境：Lint、TypeScript、全部 Vitest、Next.js 生产构建、渲染 HTML 测试。
- 构建产物：无 `fonts.googleapis.com`，存在本地 WOFF2。
- Chromium：1920×1080 与 1536×864 检查 `/`、`/admin` 和可访问的密集后台页，测量 document 横向溢出。
- Windows CI：Node 22.13、`npm ci`、Lint、TypeScript、Vitest、生产构建。
- Windows 10 实机残余检查：CMD 双击、100%/125% 缩放、登录导航、GitHub Desktop、上传及一次 Remotion MP4 渲染。

## 非目标

- 不生成 `.exe`，不引入桌面壳或自动更新。
- 不修改认证、权限、公开过滤或 AI 人工确认原则。
- 不扩展趋势采集、生成式视频、TTS 或自动发布。
- 不修改或提交原工作树的 `data/`、`content/`、`graphify-out/` 或本地私有文件。
