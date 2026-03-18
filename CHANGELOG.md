# Changelog

## Phase 3 — 体验优化 + 功能增强 (2026-03-18)

### Wave 1: SSE 流式响应

从"发送 → 等 5 秒 → 一次性显示"变成"发送 → 逐字输出"。

**改动文件：**

| 文件 | 说明 |
|------|------|
| `server/llm.ts` | 新增 `chatCompletionStream()` — 流式 LLM 调用（不传 tools，仅用于最终文本） |
| `server/stello.ts` | 提取 `buildMessages()` / `processToolCalls()` 私有方法；新增 `chatStream()` 方法（tool call 轮次非流式，最终回复流式）；新增 `getCoreProfile()` |
| `server/index.ts` | 新增 `POST /api/sessions/:id/chat/stream`（SSE 端点）和 `GET /api/core`（画像端点） |
| `src/api.ts` | 新增 `sendMessageStream()` — fetch + ReadableStream 解析 SSE；新增 `fetchCoreProfile()` |
| `src/App.tsx` | 流式状态管理 — `requestAnimationFrame` 节流 token 更新，避免高频 setState |

**SSE 事件格式：**
```
data: {"type":"token","content":"..."}       // 文本 delta
data: {"type":"tool_call","label":"..."}     // 创建了分支
data: {"type":"done","reply":"...","newSessions":[...]}  // 完成
data: {"type":"error","message":"..."}       // 出错
```

**架构决策：** tool call 轮次保持非流式（需要完整 message 解析 function call），最终回复用流式输出。即使第一轮就无 tool call，也重新用流式调用，确保所有场景用户都能看到逐字输出。

---

### Wave 2: Markdown 渲染 + Apple Liquid Glass UI

**新增依赖：** `react-markdown@^10.1.0`, `remark-gfm@^4.0.1`

**改动文件：**

| 文件 | 说明 |
|------|------|
| `src/App.tsx` | 新增 `renderMessage` 回调，使用 ReactMarkdown + remarkGfm 渲染 AI 回复 |
| `src/markdown.css` | **新建** — Markdown 内容样式（标题、列表、代码块、引用、表格），适配深色主题 |
| `src/visualizer-augment.d.ts` | **新建** — TypeScript 类型扩展，声明 `renderMessage` 和 `renderProfileTab` props |
| `index.html` | 背景色改为 `#050510`；新增呼吸光晕动画（三色径向渐变 + 8s 缓动循环） |
| `patches/...patch` | 重大更新（见下方） |

**Visualizer Patch 改动：**

| # | 改动 | 目的 |
|---|------|------|
| 1 | Theme 对象全量更新 | Apple Liquid Glass 风格：更透（0.05）、更强毛玻璃（blur 40px）、内发光、三段渐变背景、更大节点光晕 |
| 2 | Tooltip 空值守卫 | `memoryExcerpt` 为空时不显示 tooltip |
| 3 | ChatPanel `renderMessage` prop | 支持自定义消息渲染（Markdown 等） |
| 4 | ChatPanel/FilePanel flex 修复 | `height: 100%` → `flex: 1, minHeight: 0`，修复内容溢出 |
| 5 | InteractionHandler 点击检测 | 区分 click vs drag（累积距离 < 阈值 = 点击），修复节点无法点击的 bug |
| 6 | StelloGraph 新增 props | `renderMessage` + `renderProfileTab` 透传 |

---

### Wave 3: 旅行者画像面板

侧边栏新增第三个 Tab「画像」，展示 AI 从对话中提炼的旅行者信息。

**改动文件：**

| 文件 | 说明 |
|------|------|
| `src/ProfilePanel.tsx` | **新建** — 画像面板组件，卡片式布局展示 CoreSchema 字段（旅行风格、预算、兴趣、去过的地方、同行伙伴），空值显示"(待了解)" |
| `src/App.tsx` | 集成 ProfilePanel，通过 `renderProfileTab` prop 传入 StelloGraph |
| `patches/...patch` | TabSwitcher 新增第三个 tab「画像」；Sidebar 条件渲染支持 3 tabs |

**数据流：**
```
GET /api/core → fetchCoreProfile() → ProfilePanel 展示
```

画像会随对话自动更新（通过 CoreMemory 的 bubbleable 机制）。

---

### 项目结构（Phase 3 后）

```
~/Desktop/stello-app/
├── server/
│   ├── index.ts              ← REST API + SSE 流式端点 + 画像端点
│   ├── stello.ts             ← Stello 引擎（chat / chatStream / getCoreProfile）
│   └── llm.ts                ← LLM 调用（普通 + tool calling + 流式）
├── src/
│   ├── App.tsx               ← 主组件（流式状态管理 + Markdown + 画像集成）
│   ├── ProfilePanel.tsx      ← 旅行者画像面板
│   ├── api.ts                ← fetch 封装（含 SSE 流式 + 画像）
│   ├── main.tsx              ← React 入口
│   ├── markdown.css          ← Markdown 渲染样式
│   └── visualizer-augment.d.ts ← 类型扩展
├── patches/
│   └── @stello-ai__visualizer@0.1.1.patch  ← 9 项改动
├── index.html                ← 呼吸光晕动画
├── package.json
├── tsconfig.json
├── tsconfig.server.json
├── vite.config.ts
├── .env
├── .gitignore
├── CLAUDE.md                 ← 协作开发计划
└── CHANGELOG.md              ← 本文件
```

---

## Phase 2 — Agent 驱动的 Session 分裂 (2026-03-17)

- AI 主动创建子 Session（话题分支），用 `stello_create_session` tool
- 用户在星空图上看到新节点并可独立对话
- 记忆继承 + 冒泡机制
- 分裂保护（minTurns / cooldownTurns）

---

## Phase 1 — 基础搭建 (2026-03-16)

- 项目初始化（Vite + React + Express + TypeScript）
- LLM 适配层（Right Codes API）
- Stello 引擎封装（CoreMemory / SessionTree / Lifecycle / AgentTools）
- REST API（sessions / messages / files / chat）
- 星空图前端（StelloGraph + 侧边栏对话 + 文件浏览）
- 一键启动（`pnpm dev`）
