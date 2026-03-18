# CLAUDE.md — Stello Demo App 协作开发计划

> 本文件是 Claude Code 和开发者的协作蓝图。每一步列清楚谁做什么、验收标准是什么。

---

## 项目概述

用 Stello 框架（`@stello-ai/core` + `@stello-ai/visualizer`）搭建一个完整的 **AI 对话应用 Demo**。

用户打开网页 → 看到星空图 → 点击节点 → 在侧边栏对话 → AI 回复 → 自动生成 memory → 后续支持 Session 分裂、记忆继承、文件浏览等。

---

## ⚙️ 开发者配置清单（开始前必读）

> **以下所有配置项都需要开发者确认或填写。** Claude 不会自作主张替你决定。
> 标记 `🔴 必填` 的项目必须在对应 Step 之前提供，`🟡 可选` 有默认值但你可以改。

### 1. LLM 配置 `🔴 必填`（Step 2 前需要）

| 配置项 | 说明 | 默认值 / 示例 |
|--------|------|---------------|
| `RIGHT_CODES_API_KEY` | API 密钥，填入 `.env` | `🔴 你提供` |
| `LLM_BASE_URL` | API 地址 | `https://www.right.codes/codex/v1` |
| `LLM_MODEL` | 模型名称 | `gpt-5.4-high` |

### 2. 应用场景 `🔴 必填`（Step 3 前需要）

> 场景决定了 CoreSchema（AI 记住用户什么信息）和 System Prompt（AI 扮演什么角色）。

| 配置项 | 说明 | 示例 |
|--------|------|------|
| **应用场景** | 这个 Demo 做什么用？ | AI 学习助手 / AI 心理咨询 / 编程助手 / 通用聊天 / … |
| **AI 角色名** | AI 在对话中叫什么 | "Stello" / "小星" / 自定义 |
| **AI 人设描述** | AI 的性格和行为风格 | "友好、专业、擅长引导" |

### 3. CoreSchema 用户画像字段 `🔴 必填`（Step 3 前需要）

> 这些字段定义了 AI 在对话中自动提炼并全局记忆的用户信息。
> `bubbleable: true` 表示子 Session 聊到的信息会冒泡到全局 core.json。
> `requireConfirm: true` 表示修改前需要用户确认。

**根据场景选择，以下是各场景的推荐字段：**

<details>
<summary>🎓 AI 学习助手</summary>

```typescript
const schema: CoreSchema = {
  name:       { type: 'string',  default: '',  bubbleable: true },
  grade:      { type: 'string',  default: '',  bubbleable: true },
  subjects:   { type: 'array',   default: [],  bubbleable: true },
  weakPoints: { type: 'array',   default: [],  bubbleable: true },
  goals:      { type: 'array',   default: [],  bubbleable: true, requireConfirm: true },
  summary:    { type: 'string',  default: '',  bubbleable: true },
};
```
</details>

<details>
<summary>💻 AI 编程助手</summary>

```typescript
const schema: CoreSchema = {
  name:       { type: 'string',  default: '',  bubbleable: true },
  techStack:  { type: 'array',   default: [],  bubbleable: true },
  project:    { type: 'string',  default: '',  bubbleable: true },
  codeStyle:  { type: 'string',  default: '',  bubbleable: true },
  summary:    { type: 'string',  default: '',  bubbleable: true },
};
```
</details>

<details>
<summary>💬 通用聊天</summary>

```typescript
const schema: CoreSchema = {
  name:        { type: 'string',  default: '',  bubbleable: true },
  language:    { type: 'string',  default: '',  bubbleable: true },
  interests:   { type: 'array',   default: [],  bubbleable: true },
  preferences: { type: 'string',  default: '',  bubbleable: true },
  summary:     { type: 'string',  default: '',  bubbleable: true },
};
```
</details>

<details>
<summary>🧩 完全自定义</summary>

告诉 Claude 你想记住哪些信息，Claude 帮你生成 schema。
</details>

### 4. 根 Session 配置 `🟡 可选`（Step 3）

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| **根节点名称** | 星空图中心节点的标签 | `"Root"` |
| **根节点 scope** | 根 Session 的对话边界描述 | `null`（不限制） |

### 5. 网络端口 `🟡 可选`（Step 1）

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| 后端端口 | Express 服务 | `3001` |
| 前端端口 | Vite 开发服务器 | `5173`（Vite 默认） |

### 6. 数据存储路径 `🟡 可选`（Step 3）

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `dataDir` | Stello 数据目录（Session、记忆、记录） | `./stello-data` |

### 7. Stello 引擎参数 `🟡 可选`（Step 3）

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `inheritancePolicy` | 记忆继承策略 | `'summary'`（只继承父 Session 记忆） |
| `minTurns` | 最少多少轮才能分裂 | `3` |
| `cooldownTurns` | 两次分裂之间的冷却轮数 | `5` |
| `bubbleDebounceMs` | 冒泡写入去抖时间 | `500` ms |

### 8. 可视化定制 `🟡 可选`（Step 6）

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `ringSpacing` | 星空图环间距（px） | `100` |
| `minNodeSize` | 节点最小半径 | `4` |
| `maxNodeSize` | 节点最大半径 | `24` |
| `defaultColor` | 节点默认颜色 | `'#7EC8E3'`（蓝色） |
| `sidebarWidth` | 侧边栏宽度（px） | `360` |
| 自定义配色函数 | 根据 Session 属性着色 | 无（全部默认蓝色） |

---

## 技术选型

| 层 | 选择 | 版本 |
|---|---|---|
| 前端 | Vite + React + TypeScript | Vite 6, React 19 |
| 后端 | Express + TypeScript (tsx 运行) | Express 4 |
| LLM | Right Codes API (`gpt-5.4-high`) | OpenAI SDK 兼容 |
| 框架 | `@stello-ai/core` + `@stello-ai/visualizer` | 0.1.1 |
| 包管理 | pnpm | |

---

## 最终项目结构

```
~/Desktop/stello-app/
├── server/
│   ├── index.ts              ← Express 入口（REST API）
│   ├── stello.ts             ← Stello 引擎封装
│   └── llm.ts                ← Right Codes API 适配
├── src/
│   ├── App.tsx               ← 主组件（StelloGraph + 状态管理）
│   ├── main.tsx              ← React 入口
│   └── api.ts                ← fetch 封装
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.server.json
├── vite.config.ts
├── .env                      ← API Key（已 gitignore）
├── .gitignore
└── CLAUDE.md                 ← 本文件
```

---

## 分步计划

### Step 1：项目初始化 + 依赖安装

**目标**：创建项目骨架，安装所有依赖，确保 TypeScript 编译通过。

#### ⚙️ 需要开发者确认的配置：
- **端口号**：后端 `3001`，前端 `5173`（用默认值还是要改？）

#### 你（开发者）需要做的：
1. 确认网络环境能访问 npm registry
2. 确认端口号配置

#### Claude 会做的：
1. 创建 `package.json`，配置所有 dependencies 和 devDependencies
2. 创建 `tsconfig.json`（前端）和 `tsconfig.server.json`（后端）
3. 创建 `vite.config.ts`（配置 proxy /api → :后端端口）
4. 创建 `index.html`（React 挂载点）
5. 创建 `.gitignore` 和 `.env` 模板（Key 留空）
6. 创建空的源文件占位（保证 TS 编译通过）
7. 运行 `pnpm install` 安装依赖

#### 验收：
- [ ] `pnpm install` 成功
- [ ] `npx tsc --noEmit` 无报错

---

### Step 2：后端 LLM 适配层

**目标**：封装 Right Codes API 调用，验证 LLM 连通性。

#### ⚙️ 需要开发者确认/提供的配置：
- 🔴 **API Key**：填入 `.env` 的 `RIGHT_CODES_API_KEY=`
- 🟡 **API 地址**：默认 `https://www.right.codes/codex/v1`（要改吗？）
- 🟡 **模型名称**：默认 `gpt-5.4-high`（要改吗？）

#### 你需要做的：
1. 将 API Key 填入 `.env` 文件
2. 确认 API 地址和模型名称
3. 运行测试命令验证 LLM 连通

#### Claude 会做的：
1. 实现 `server/llm.ts`：
   - `callLLM(prompt)` — Stello 框架内部用（单轮 prompt → string）
   - `chatCompletion(messages)` — 对话用（多轮 messages → string）
   - 使用 `openai` SDK
2. 写一个简单的测试脚本 `server/test-llm.ts`

#### 验收：
- [ ] 运行 `npx tsx server/test-llm.ts` 能收到 LLM 回复并打印到终端
- [ ] 删除测试脚本（或保留做调试用）

---

### Step 3：后端 Stello 引擎封装

**目标**：初始化 Stello 全套模块，封装成 `StelloApp` 类，创建根 Session。

#### ⚙️ 需要开发者确认/提供的配置：
- 🔴 **应用场景**：这个 Demo 做什么用？（决定 CoreSchema 和 System Prompt）
- 🔴 **AI 角色名**：AI 叫什么？（如 "Stello"、"小星"）
- 🔴 **AI 人设描述**：AI 的性格和行为风格（如 "友好、专业、擅长引导"）
- 🔴 **CoreSchema 字段**：AI 要记住用户的哪些信息？（参考上方配置清单的场景模板）
- 🟡 **根节点名称**：星空图中心节点的标签，默认 `"Root"`
- 🟡 **数据目录**：默认 `./stello-data`
- 🟡 **记忆继承策略**：默认 `'summary'`
- 🟡 **分裂保护参数**：minTurns 默认 `3`，cooldownTurns 默认 `5`

#### 你需要做的：
1. 确认 Step 2 的 LLM 连通没问题
2. **告诉 Claude 上述 🔴 配置**
3. Review Claude 写的代码逻辑

#### Claude 会做的：
1. 根据你确认的场景和字段，实现 `server/stello.ts`：
   - 初始化所有 Stello 模块
   - 定义 CoreSchema（根据你选的字段）
   - 编写 System Prompt（根据你定的 AI 角色和人设）
   - 封装 `StelloApp` 类，提供 4 个业务方法：
     - `getSessions()` — 列出所有 Session（转 visualizer 格式）
     - `getMessages(sessionId)` — 读取对话记录
     - `getFiles(sessionId)` — 读取 memory.md / scope.md / index.md
     - `chat(sessionId, userText)` — 发消息 + 获取 AI 回复 + afterTurn 处理
   - `init()` 方法中自动创建根 Session（如果不存在）

#### 验收：
- [ ] 可以写个小脚本实例化 StelloApp，调用 init() 不报错
- [ ] `./stello-data/sessions/` 下生成了根 Session 的目录

---

### Step 4：后端 Express API

**目标**：暴露 4 个 REST 端点，前端可以调用。

#### 你需要做的：
1. 用 curl 或 Postman 测试 API 端点

#### Claude 会做的：
1. 实现 `server/index.ts`：
   - `GET  /api/sessions` — 返回所有 Session
   - `GET  /api/sessions/:id/messages` — 返回对话记录
   - `GET  /api/sessions/:id/files` — 返回文件内容
   - `POST /api/sessions/:id/chat` — 发消息，返回 AI 回复
   - 启动时自动调用 `stelloApp.init()`
   - 端口 3001

#### 验收：
- [ ] `npx tsx server/index.ts` 启动成功，日志输出 "Server running on :3001"
- [ ] `curl http://localhost:3001/api/sessions` 返回 JSON 数组（包含根 Session）
- [ ] `curl -X POST http://localhost:3001/api/sessions/<root-id>/chat -H 'Content-Type: application/json' -d '{"text":"hello"}'` 返回 AI 回复

---

### Step 5：前端 API 层

**目标**：封装前端 fetch 调用，为 UI 组件提供数据接口。

#### 你需要做的：
1. 无需操作，Claude 直接写

#### Claude 会做的：
1. 实现 `src/api.ts`：
   - `fetchSessions()` — GET /api/sessions
   - `fetchMessages(id)` — GET /api/sessions/:id/messages
   - `fetchFiles(id)` — GET /api/sessions/:id/files
   - `sendMessage(id, text)` — POST /api/sessions/:id/chat

#### 验收：
- [ ] TypeScript 编译通过

---

### Step 6：前端 UI 组件

**目标**：用 `<StelloGraph>` 渲染星空图，接入侧边栏对话和文件浏览。

#### ⚙️ 需要开发者确认的配置：
- 🟡 **侧边栏宽度**：默认 `360` px
- 🟡 **节点配色**：默认蓝色 `#7EC8E3`，要自定义配色方案吗？
- 🟡 **星空图间距**：环间距默认 `100` px，节点大小 `4~24` px
- 🟡 **页面标题**：浏览器 tab 标题，默认 `"Stello App"`

#### 你需要做的：
1. 确认上述可视化配置（或用默认值）
2. 打开浏览器 `http://localhost:5173` 验证效果
3. 反馈 UI 问题（布局、样式、交互等）

#### Claude 会做的：
1. 实现 `src/main.tsx`（React 入口，挂载到 #root）
2. 实现 `src/App.tsx`：
   - 启动时 `fetchSessions()` 加载数据
   - `<StelloGraph>` 全屏渲染星空图
   - `onSessionClick` → 加载对话记录 + 打开侧边栏
   - `onSendMessage` → 发消息 → 刷新消息列表 + Session 列表
   - `sessionFiles` → 加载文件内容
   - Loading 状态处理

#### 验收：
- [ ] 浏览器看到深色星空背景 + 一个发光节点（根 Session）
- [ ] 点击节点 → 侧边栏弹出（Chat tab）
- [ ] 输入消息 → 发送 → 收到 AI 回复 → 消息气泡显示
- [ ] 切到 Files tab → 显示 memory.md 内容

---

### Step 7：启动脚本 + 联调

**目标**：配置 `pnpm dev` 一键启动前后端，端到端联调。

#### 你需要做的：
1. 确保 `.env` 里填好了 API Key
2. 运行 `pnpm dev`
3. 打开浏览器测试完整流程

#### Claude 会做的：
1. 在 `package.json` 添加 scripts：
   ```json
   {
     "dev": "concurrently \"tsx watch server/index.ts\" \"vite\"",
     "dev:server": "tsx watch server/index.ts",
     "dev:client": "vite"
   }
   ```
2. 修复联调中发现的所有问题

#### 验收：
- [ ] `pnpm dev` 一键启动，无报错
- [ ] 完整流程：打开页面 → 看到星空图 → 点击节点 → 发消息 → 收到回复 → 看到 memory.md

---

### Step 8：Git 初始化 + 首次提交

**目标**：初始化 Git 仓库，提交 Step 1 完整代码。

#### 你需要做的：
1. 确认代码没问题，同意提交

#### Claude 会做的：
1. `git init`
2. 确认 `.gitignore` 覆盖了 `node_modules/`、`.env`、`stello-data/`
3. 首次 commit

#### 验收：
- [ ] `git log` 看到首次提交
- [ ] `.env` 和 `stello-data/` 没有被提交

---

## 后续步骤预览（Step 2+，不在本轮实现）

| Step | 功能 | 说明 |
|------|------|------|
| 2-1 | Agent 主动分 Session | LLM 调用 `stello_create_session` tool |
| 2-2 | 记忆更新展示 | afterTurn 后前端实时刷新 memory.md |
| 2-3 | 切换 Session 对话 | 点击不同节点切换对话上下文 |
| 2-4 | 完整文件浏览 | scope.md / index.md / core.json 全部展示 |
| 2-5 | 确认协议 UI | Session 分裂确认弹窗 |
| 2-6 | 样式优化 | 自定义颜色、动画、响应式 |

---

## 开发约定

### Claude 的行为规范：
- **不自作主张**：每一步完成后等待用户确认再进入下一步
- **解释清楚**：每次改动都说明改了什么、为什么这么改
- **出错时主动说明**：遇到问题先分析原因，再提出解决方案
- **不过度工程**：只做当前步骤需要的事，不提前优化

### 用户的参与方式：
- **填写配置**：API Key 等敏感信息由用户手动填写
- **运行命令**：Claude 会给出命令，用户可以选择自己跑或让 Claude 代劳
- **验收确认**：每步完成后按验收清单检查，确认通过再继续
- **反馈问题**：发现任何问题直接描述，Claude 会修复

---

## 环境要求

- Node.js >= 18
- pnpm >= 8
- 网络能访问 npm registry 和 Right Codes API

---

## 关键依赖版本

```json
{
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "@stello-ai/core": "^0.1.1",
    "@stello-ai/visualizer": "^0.1.1",
    "express": "^4.21.0",
    "cors": "^2.8.5",
    "openai": "^4.70.0",
    "dotenv": "^16.4.0"
  },
  "devDependencies": {
    "typescript": "^5.6.0",
    "tsx": "^4.19.0",
    "vite": "^6.0.0",
    "@vitejs/plugin-react": "^4.3.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@types/express": "^5.0.0",
    "@types/cors": "^2.8.0",
    "concurrently": "^9.0.0"
  }
}
```

---

## Stello 框架 API 速查

> 详细 API 见 Stello 仓库的 CLAUDE.md，这里只列本项目用到的。

### Core 初始化链
```typescript
const fs = new NodeFileSystemAdapter('./stello-data');
const core = new CoreMemory(fs, schema);
const sessions = new SessionTreeImpl(fs);
const sessionMem = new SessionMemory(fs);
const lifecycle = new LifecycleManager(core, sessionMem, sessions, config);
const guard = new SplitGuard(sessions);
const tools = new AgentTools(sessions, core, sessionMem, lifecycle, guard);

await core.init();
const root = await sessions.createRoot('Root');
```

### 对话流程
```typescript
// 1. bootstrap（进入 Session）
const { context } = await lifecycle.bootstrap(sessionId);

// 2. 组装 messages → 调 LLM → 得到回复

// 3. afterTurn（后处理：L1/L2/L3 写入）
await lifecycle.afterTurn(sessionId, userMsg, assistantMsg);
await lifecycle.flushBubbles();
```

### Visualizer 使用
```tsx
import { StelloGraph } from '@stello-ai/visualizer';
import type { SessionData, ChatMessage, SessionFiles } from '@stello-ai/visualizer';

<StelloGraph
  sessions={sessions}
  onSessionClick={(id) => { /* 加载对话 */ }}
  onSendMessage={(id, text) => { /* 发消息 */ }}
  messages={messagesMap}
  sessionFiles={(id) => files[id] || null}
/>
```

### 数据格式转换
```typescript
import { toVisualizerFormat } from '@stello-ai/core';
const vizSessions = toVisualizerFormat(await sessions.listAll());
```
