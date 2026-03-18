# 开发心得 — Stello App

> 从零用 Stello 框架搭建一个完整 AI 对话应用的实践记录。
> 记录踩过的坑、做过的取舍、以及对框架的改进建议。

---

## 开发历程

整个项目分三个阶段，4 天完成：

| 阶段 | 日期 | 内容 |
|------|------|------|
| Phase 1 | 2026-03-16 | 项目初始化、LLM 接入、Stello 引擎封装、基础 UI |
| Phase 2 | 2026-03-17 | Agent 驱动的 Session 分裂、记忆继承与冒泡 |
| Phase 3 | 2026-03-18~19 | SSE 流式响应、Markdown 渲染、画像面板、UI 打磨 |

---

## 踩过的坑

### 1. 节点点击事件完全不触发（P0）

**现象**：点击星空图节点，什么也不发生。

**根因**：`InteractionHandler` 把所有节点上的 mouseDown → mouseUp 都当作"拖拽结束"处理，`onNodeClick` 的代码路径永远不可达。原因是 mouseUp 中 `if (this.draggedNode)` 分支无条件 return，没有判断位移距离。

**修复**：在 mouseDown 重置 `dragTotalDist=0`，在 mouseMove 累积位移，在 mouseUp 判断 `dragTotalDist < CLICK_THRESHOLD` 来区分点击和拖拽。

**教训**：这是一个导致核心交互完全不可用的 P0 bug，应该在发包前有基本的交互测试覆盖。

### 2. 侧边栏白底白字（P1）

**现象**：侧边栏弹出后一片空白。

**根因**：组件设计为毛玻璃效果（白色半透明背景 + 白色文字），但侧边栏在 DOM 中是 flex 布局的兄弟元素，背后是浏览器默认白色 body，不是 Canvas 的深色背景。`backdropFilter` 模糊的是 body 的白色。

**修复**：宿主页面设深色 body 背景。

**建议**：组件库应该提供一个 fallback 的不透明深色背景，或者在文档里说明必须搭配深色背景使用。

### 3. ChatPanel 输入框被裁切（P1）

**现象**：侧边栏能看到对话气泡，但底部输入框消失了。

**根因**：ChatPanel 根 div 用了 `height: 100%`，在 flex 列布局中这指的是父容器完整高度，加上 Header 和 TabSwitcher 后总高度超出，底部被 `overflow: hidden` 裁切。

**修复**：改为 `flex: 1; minHeight: 0`。

**教训**：flex 容器中用 `height: 100%` 几乎总是错的，应该用 `flex: 1` 让 flex 算法分配空间。

### 4. `toVisualizerFormat` 缺少 index 字段（P2）

core 包的 `toVisualizerFormat()` 返回的数据缺少 `index` 字段，但 visualizer 的 `SessionData` 类型要求 `index: number`。应用层手动补 `index: i`。

### 5. SplitGuard 冷却阻止批量创建（P1）

**现象**：AI 一轮对话中要创建两个分支，第二个被 SplitGuard 拒绝。

**根因**：`cooldownTurns=5`，第一次 `recordSplit` 后同一轮内第二次就触发冷却。

**修复**：应用层直接调 `lifecycle.prepareChildSpawn()` 绕过 guard。

**建议**：SplitGuard 应区分同一轮批量创建和跨轮创建。

### 6. Canvas 颜色格式不一致

**现象**：修改节点渲染后画面空白。

**根因**：`applyBrightness()` 返回 `rgb(r,g,b)` 格式字符串，代码里对它拼接 hex alpha 后缀（如 `+ "E0"`），得到 `rgb(123,45,67)E0` 这种无效颜色。Canvas 遇到无效颜色就不渲染。

**教训**：混用颜色格式是隐患，操作 alpha 时应统一用 `rgba()` 或确保输入是 hex。

### 7. React 状态引用导致不必要的重渲染

**现象**：切换节点后聊天气泡位置重置（滚动回顶部）。

**根因**：`setSelectedSession({ id, label })` 每次创建新对象引用 → 即使选的是同一个节点也触发重渲染 → ChatPanel 的 `useEffect([messages])` 重新执行 → 滚动到底部。

**修复**：用函数式更新 `setSelectedSession(prev => prev?.id === id ? prev : ...)`。

---

## 架构决策

### SSE 流式 vs WebSocket

选了 SSE（Server-Sent Events），原因：
- 单向就够了（服务端 → 客户端推 token）
- 用 HTTP POST + ReadableStream 实现，不需要额外的 WebSocket 服务
- 事件格式简单（`data: {json}\n\n`）
- 降级方便（保留了非流式 POST 端点作为 fallback）

### Tool call 非流式 + 最终回复流式

Stello 的 AI 可能需要调用 `stello_create_session` tool 创建分支。设计上：
1. Tool call 循环用**非流式**调用 — 因为需要完整的 `tool_calls` 结构来解析参数
2. 最终文本回复用**流式**调用 — 让用户看到逐字输出

即使第一轮就没有 tool call，也会丢弃非流式返回的文本，重新用流式调用获取回复。这保证了用户在所有场景下都能看到逐字输出。

### Token 批量更新

SSE 流式回调频率很高（每个 token 一次），直接 `setState` 会导致 React 高频重渲染。

解决方案：
```
onToken → 累积到 Ref（不触发渲染）
→ requestAnimationFrame 批量刷新到 state（~60fps）
```

### pnpm patch 管理 visualizer 修复

visualizer 有多个 bug 需要修复，但源码在 npm 包内无法直接改。用 pnpm patch 机制修改编译产物（`dist/index.js` + `dist/index.cjs`），patch 文件纳入 git，`pnpm install` 时自动应用。

**注意**：需要同时修改 ESM（index.js）和 CJS（index.cjs）两个文件，漏了一个会在不同环境下出问题。

---

## 可以优化的点

### 框架层面（建议反馈给 Stello 主仓库）

1. **InteractionHandler 缺少点击/拖拽区分** — 最基本的交互 bug，建议补充单测
2. **ChatPanel/FilePanel flex 布局问题** — `height: 100%` 在 flex 中的经典错误
3. **toVisualizerFormat 缺 index 字段** — 类型定义和实际输出不一致
4. **SplitGuard 不支持同轮批量创建** — 应该按"轮次"而非"调用次数"计算冷却
5. **Tooltip 和 Canvas label 重叠** — 两套系统同时渲染 label，应该有互斥逻辑
6. **侧边栏需要宿主深色背景** — 组件库应该自包含，不依赖宿主页面样式
7. **LifecycleManager 的 callLLM 缺少 style/maxTokens 配置** — 框架内部的 memory/scope 生成太冗长，应用层只能包装 prompt 来限制篇幅
8. **afterTurn 中的 memory LLM 调用阻塞响应** — 记录写入需要同步，但 memory 提炼可以异步，应该拆分

### 应用层面

1. **画像更新无实时通知** — 目前 chat 完成后延迟 refetch，理想情况应该用 WebSocket/SSE 通知前端 "画像已更新"
2. **节点渲染的呼吸动画用 Date.now()** — 需要手动添加 requestAnimationFrame 循环才能连续动画，框架应该内置动画支持或提供 `onAnimate` 回调
3. **pnpm patch 管理成本高** — 每次 `pnpm install` 如果包版本变了 patch 就失效，需要重新生成。建议框架尽快修复这些 bug，减少下游 patch 负担

---

## 总结

Stello 框架的核心概念（会话树、分层记忆、冒泡机制）设计得很好，用 4 天就能搭出一个功能完整的 AI 对话应用。但 visualizer 组件的完成度还不够高，6 个 bug 中有 3 个是 P0/P1 级别的交互问题，如果没有 pnpm patch 机制几乎无法使用。

建议主仓库优先修复 visualizer 的交互问题，并给 LifecycleManager 加更多配置项（callLLM 的 style/maxTokens、afterTurn 的同步/异步拆分）。这些改进能显著降低应用层的 workaround 成本。
