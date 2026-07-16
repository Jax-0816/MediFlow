# MediFlow Git 分支提交推送流程

当用户说“按 Git 推送流程执行”时，必须同时提供：

```text
按 Git 推送流程执行
任务：修复 AI 返回格式错误
分支：fix/ai-response-parser
提交：fix: improve AI response parsing
```

任务、分支或提交说明任一缺失、仍是占位文字或目标不明确时，立即停止并请用户补充，不修改代码、不提交、不推送。

## 1. 检查状态

执行：

```bash
git status --short --branch
git remote show origin
```

- 从远程信息确认默认分支，不猜测是 `main` 或 `master`。
- 判断现有改动是否全部属于本次任务。
- 发现来源不明、混合任务、敏感文件或无法确认归属的改动时，停止并汇报。

## 2. 选择入口

### 工作区干净的新任务

```bash
git switch <远程默认分支>
git pull --ff-only origin <远程默认分支>
git switch -c <任务分支>
```

### 已有改动准备提交

- 当前位于非主分支，且分支与任务匹配、全部改动归属明确：留在当前分支继续。
- 当前位于主分支、分支与任务不符、存在混合改动或无法分类：停止，不切换、不清理。

## 3. 检查改动与验证

```bash
git diff --stat
git diff
npm run lint
npm test
```

- 检查无关修改、异常大范围改动、调试代码、临时文件、误删和误改配置。
- 检查 `.env`、API Key、管理口令、Token、Cookie 等敏感信息。
- `npm test` 已包含生产构建，不重复执行 `npm run build`。
- 检查失败时只修复本次任务引入的问题；原有问题应停止并汇报，不扩大修改范围。

## 4. 明确暂存与提交

只添加本次任务文件：

```bash
git add <文件1> <文件2>
git status --short --branch
git diff --cached
git commit -m "<提交说明>"
```

- 禁止使用 `git add .`。
- 暂存区出现无关文件时，停止提交，先取消对应文件暂存并重新检查。

## 5. 推送与汇报

```bash
git status --short --branch
git log -1 --oneline
git push -u origin <任务分支>
```

最终汇报：任务、当前分支、远程默认分支、最新 commit、推送结果、修改文件及作用、检查命令和结果、未提交遗留改动、依赖/环境变量/部署配置变化、敏感信息检查及风险。

## 安全停止条件

遇到以下任一情况立即停止：

- 任务、分支名或提交说明缺失或不明确。
- 改动来源或归属无法确认。
- 主分支存在未提交文件。
- 拉取、切换分支或检查命令失败。
- 涉及 `.env.local`、真实密钥、依赖升级、部署配置或大范围重构，且用户未明确授权。
- 暂存区混入无关文件。

绝不执行：`git reset --hard`、`git clean -fd`、`git add .`、`git rebase`、`git merge`、`git push --force`、`git push --force-with-lease`、`git branch -D`。不擅自创建 PR、修改服务器或执行部署。
