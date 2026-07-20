# Skill 管理入口

这里是 MediFlow 手动新增和维护 Skill 的入口说明。真实 Skill 文件仍然保存在 `content/skills/`，这个文件只是为了让你在 VS Code 文件栏里更容易找到规则和模板。

## Skill 放在哪里

每个 Skill 一个独立目录：

```text
content/skills/<english-slug>/SKILL.md
```

推荐目录名和 `slug` 使用小写英文、数字和连字符：

```text
ppt-generation
xiaohongshu-writer
product-research
```

不要优先使用中文、空格、下划线或大写字母。系统现在能兼容部分外部 Skill 格式，但你自己维护时用英文 slug 最稳定。

## 新建 Skill 步骤

1. 在 `content/skills/` 下新建英文 slug 目录，例如 `content/skills/ppt-generation/`。
2. 在目录中创建 `SKILL.md`。
3. 复制下面的 front matter 模板并填写。
4. 在正文里写适用场景、工作方式和使用提示。
5. 保存后运行 `npm run skills:pack` 生成下载包。
6. 刷新后台或公开 Skill 库检查是否出现。

## SKILL.md 模板

```md
---
name: PPT 生成助手
slug: ppt-generation
summary: 根据主题、结构和风格要求，生成可编辑的 PPT/PPTX 制作流程。
version: 1.0.0
category: 演示文稿
compatibility:
  - Codex
  - Markdown
author: 你的名字
license: MIT
updatedAt: "2026-07-20T00:00:00.000Z"
status: published
featured: false
---

# PPT 生成助手

## 适用场景

说明这个 Skill 适合什么时候使用。

## 工作方式

1. 第一步做什么。
2. 第二步做什么。
3. 第三步输出什么。

## 使用提示

说明使用时需要提供哪些输入，哪些事实、数字或承诺需要人工确认。
```

## 常用命令

```bash
npm run skills:pack
```

这个命令会扫描 `content/skills/`，并在 `public/downloads/` 生成每个 Skill 的 zip 下载包。

