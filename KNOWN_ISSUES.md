# 已知问题 — @stello-ai 包

> 在开发 stello-app demo 过程中发现的 npm 包问题。
> 每次发现新问题就追加到这里，用于反馈给 stello 主仓库修复。
> 临时修复通过 `pnpm patch` 机制管理，patch 文件在 `patches/` 目录。

---

## 索引

| # | 包 | 版本 | 严重度 | 状态 | 简述 |
|---|---|---|---|---|---|
| 1 | `@stello-ai/visualizer` | 0.1.1 | P0 | 已 patch | 节点点击事件不触发 |
| 2 | `@stello-ai/visualizer` | 0.1.1 | P1 | 应用层修复 | 侧边栏白底白字不可见 |
| 3 | `@stello-ai/core` | 0.1.1 | P2 | 应用层修复 | toVisualizerFormat 缺少 index 字段 |
| 4 | `@stello-ai/visualizer` | 0.1.1 | P1 | 已 patch | ChatPanel/FilePanel 输入框被裁切 |
| 5 | `@stello-ai/core` | 0.1.1 | P1 | 应用层绕过 | SplitGuard 冷却导致同一轮无法创建多个子 Session |
| 6 | `@stello-ai/visualizer` | 0.1.1 | P1 | 已 patch | Tooltip 与 Canvas label 文字重叠 |

---

## Bug #1：节点点击事件 `onNodeClick` 永远不触发

- **包**：`@stello-ai/visualizer@0.1.1`
- **源文件**：`packages/visualizer/src/interaction/interaction-handler.ts`
- **发现日期**：2026-03-18
- **严重度**：P0（核心交互完全不可用）
- **影响范围**：所有使用 `<StelloGraph>` 组件 `onSessionClick` 回调的场景
- **Patch 文件**：`patches/@stello-ai__visualizer@0.1.1.patch`

### 现象

用户点击星空图中的节点，侧边栏不弹出。浏览器控制台无报错，但 `onSessionClick` 回调从未被调用。

### 根因分析

`InteractionHandler` 类中，"节点点击"和"节点拖拽"的判定逻辑有缺陷：

**事件流（原始代码）：**

```
mouseDown（命中节点）
  → hitTest 返回节点
  → 进入 if(hit) 分支
  → 设置 this.draggedNode = hit  ← 进入"节点拖拽"模式
  → isDragging 保持 false

mouseUp
  → 检查 if(this.draggedNode)  ← true，进入此分支
  → 调用 onNodeDragEnd
  → return  ← 直接返回，不执行后续代码

  → 后续的 onNodeClick 检测代码永远不可达
```

**关键问题**：

1. `onMouseDown` 命中节点时，没有重置 `dragTotalDist = 0`
2. `onMouseMove` 的节点拖拽分支没有累积 `dragTotalDist`
3. `onMouseUp` 的 `draggedNode` 分支无条件调用 `onNodeDragEnd` 并 return，没有距离判定

因此，即使用户只是"点击"（位移为 0），也被当作"拖拽结束"处理。`onNodeClick` 只能在 canvas 空白区域的微小拖拽后触发（几乎不可能命中节点）。

### 修复方案

在 `InteractionHandler` 的三个方法中加入节点拖拽距离跟踪：

```typescript
// ═══ onMouseDown ═══
// 命中节点时，重置距离计数器
if (hit) {
  this.draggedNode = hit;
  this.dragTotalDist = 0;           // ← 新增
  this._lastClientX = e.clientX;    // ← 新增：记录起始位置
  this._lastClientY = e.clientY;    // ← 新增
  // ... 其余不变
}

// ═══ onMouseMove ═══
// 节点拖拽时，累积位移距离
if (this.draggedNode) {
  const dx = e.clientX - (this._lastClientX ?? e.clientX);  // ← 新增
  const dy = e.clientY - (this._lastClientY ?? e.clientY);  // ← 新增
  this.dragTotalDist += Math.abs(dx) + Math.abs(dy);         // ← 新增
  this._lastClientX = e.clientX;                             // ← 新增
  this._lastClientY = e.clientY;                             // ← 新增
  // ... 其余不变
}

// ═══ onMouseUp ═══
// 距离小于阈值 → 视为点击；否则 → 视为拖拽
if (this.draggedNode) {
  const node = this.draggedNode;
  this.draggedNode = null;
  this.highlightedId = null;
  if (this.dragTotalDist < CLICK_THRESHOLD) {    // ← 新增判断
    this.callbacks.onNodeClick?.(node.id);        // ← 触发点击
  } else {
    this.callbacks.onNodeDragEnd?.(node.id, node.x, node.y);
  }
  this.callbacks.onTransformChange?.(this.getTransform());
  return;
}
```

### 临时处理方式

使用 pnpm patch 机制，修改了 `dist/index.js` 和 `dist/index.cjs` 两个编译产物。

```bash
# patch 已注册到 package.json，pnpm install 时自动应用
pnpm install
```

`package.json` 中的配置：
```json
{
  "pnpm": {
    "patchedDependencies": {
      "@stello-ai/visualizer@0.1.1": "patches/@stello-ai__visualizer@0.1.1.patch"
    }
  }
}
```

### 建议的主仓库修复

在 `packages/visualizer/src/interaction/interaction-handler.ts` 中：
1. 给 class 添加 `private _lastClientX = 0;` 和 `private _lastClientY = 0;` 属性
2. 按上述三处修改逻辑
3. 补充单测：验证 mouseDown + mouseUp（无 move）在节点上触发 `onNodeClick`
4. 补充单测：验证 mouseDown + mouseMove（大位移）+ mouseUp 在节点上触发 `onNodeDragEnd`

---

## Bug #2：侧边栏白底白字，内容不可见

- **包**：`@stello-ai/visualizer@0.1.1`
- **源文件**：`packages/visualizer/src/components/StelloGraph.tsx`
- **发现日期**：2026-03-18
- **严重度**：P1（侧边栏功能完全不可用）
- **影响范围**：所有使用 `<StelloGraph>` 内置侧边栏的场景

### 现象

点击节点后侧边栏弹出，但看上去是一片空白（纯白色），看不到任何内容。

### 根因

侧边栏设计为毛玻璃效果：背景 `rgba(255,255,255,0.08)` + `backdropFilter: blur(20px)`，文字为白色 `rgba(255,255,255,0.85)`。

但侧边栏的 DOM 位置在 Canvas 元素旁边（flex 布局），背后是浏览器默认的白色 body 背景，不是 Canvas 的深色星空。因此：
- 近透明背景 + 白色 body = 看起来是白色
- 白色文字 + 白色背景 = 完全不可见

### 建议修复

在 StelloGraph 组件或文档中：
1. 要求宿主页面设置深色 body 背景（文档注明）
2. 或给侧边栏加 fallback 不透明深色背景（如 `background: rgba(10,10,26,0.95)`）

### 应用层临时修复

在 `index.html` 中给 body 加深色背景：
```css
html, body, #root { background: #0a0a1a; }
```

---

## Bug #3：`toVisualizerFormat` 缺少 `index` 字段

- **包**：`@stello-ai/core@0.1.1`
- **源文件**：`packages/core/src/utils/export.ts`
- **发现日期**：2026-03-18
- **严重度**：P2（TypeScript 类型不匹配，运行时可能影响排序）

### 现象

`toVisualizerFormat()` 返回的 `VisualizerNode` 不包含 `index` 字段，但 visualizer 的 `SessionData` 类型要求 `index: number`。

### 建议修复

在 `toVisualizerFormat` 中补上 `index: s.index`。

### 应用层临时修复

在前端 `api.ts` 中手动补全 `index` 字段：
```typescript
raw.map((s, i) => ({ ...s, index: i }))
```

---

## Bug #4：ChatPanel / FilePanel 输入框被裁切，不可见

- **包**：`@stello-ai/visualizer@0.1.1`
- **源文件**：`packages/visualizer/src/components/ChatPanel.tsx`、`FilePanel.tsx`
- **发现日期**：2026-03-18
- **严重度**：P1（对话输入框完全不可见，无法发送消息）
- **影响范围**：所有使用 `<StelloGraph>` 内置侧边栏的场景
- **Patch 文件**：`patches/@stello-ai__visualizer@0.1.1.patch`（与 Bug #1 合并在同一个 patch 中）

### 现象

点击节点后侧边栏弹出，可以看到对话气泡，但页面底部的消息输入框被截断，用户无法输入和发送消息。

### 根因分析

侧边栏内部的 DOM 结构为 flex 列布局：

```
Sidebar (flex column, height: 100vh)
  ├── Header（固定高度）
  ├── TabSwitcher（固定高度 ~40px）
  └── ChatPanel / FilePanel（height: "100%"）  ← 问题所在
        ├── 消息列表（flex: 1, overflow: auto）
        └── 输入框区域（固定高度 ~60px）
```

**关键问题**：`ChatPanel` 和 `FilePanel` 的根 `<div>` 使用了 `height: "100%"`。

在 flex 列布局中，`height: 100%` 参考的是父容器的完整高度（100vh），而不是"减去 Header 和 TabSwitcher 后的剩余空间"。这导致 ChatPanel 的实际高度 = 100vh，加上前面的 Header 和 TabSwitcher，总高度超出父容器。由于父容器有 `overflow: hidden`，底部的输入框被裁切不可见。

### 修复方案

将 `ChatPanel` 和 `FilePanel` 根 div 的样式从：

```typescript
{ display: "flex", flexDirection: "column", height: "100%" }
```

改为：

```typescript
{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }
```

- `flex: 1` — 让面板占据父 flex 容器的**剩余空间**（减去 Header 和 TabSwitcher 后）
- `minHeight: 0` — 覆盖 flex 子元素默认的 `min-height: auto`，允许内容缩小并滚动

### 临时处理方式

与 Bug #1 合并在同一个 pnpm patch 中，修改了 `dist/index.js` 和 `dist/index.cjs` 共 4 处。

**index.js 改动**：
- 第 490 行（ChatPanel）：`height: "100%"` → `flex: 1, minHeight: 0`
- 第 630 行（FilePanel）：`height: "100%"` → `flex: 1, minHeight: 0`

**index.cjs 改动**：
- 第 524 行（ChatPanel）：同上
- 第 664 行（FilePanel）：同上

### 建议的主仓库修复

在 `packages/visualizer/src/components/ChatPanel.tsx` 和 `FilePanel.tsx` 中：
1. 将根 div 的 `height: "100%"` 改为 `flex: 1; minHeight: 0`
2. 验证侧边栏在不同窗口尺寸下输入框始终可见

---

## Bug #5：SplitGuard 冷却导致同一轮无法创建多个子 Session

- **包**：`@stello-ai/core@0.1.1`
- **源文件**：`AgentTools.createSession()` → `SplitGuard.checkCanSplit()`
- **发现日期**：2026-03-18
- **严重度**：P1（AI 要求一次创建多个分支时只有第一个成功）
- **影响范围**：所有通过 `AgentTools.executeTool('stello_create_session')` 创建子 Session 的场景

### 现象

AI 在同一轮对话中调用两次 `stello_create_session`（如同时创建"商务度假玩法"和"风土人情玩法"），第一个成功，第二个被 SplitGuard 拒绝。但 AI 的最终回复可能仍然声称"已创建两个分支"，因为它在发出 tool call 时并不知道第二个会失败。

### 根因分析

`AgentTools.createSession()` 内部流程：
1. `splitGuard.checkCanSplit(parentId)` — 检查冷却
2. 执行 `lifecycle.prepareChildSpawn()`
3. `splitGuard.recordSplit(parentId, turnCount)` — 记录分裂，开始冷却

默认 `cooldownTurns=5`，第一次 `recordSplit` 后，同一轮内第二次 `checkCanSplit` 就会返回 `canSplit: false`。

### 应用层临时修复

在 `server/stello.ts` 的 `chat()` 方法中，不走 `executeTool()`（会过 SplitGuard），而是直接调 `lifecycle.prepareChildSpawn()` 创建子 Session：

```typescript
const child = await this.lifecycle.prepareChildSpawn({
  parentId: sessionId,
  label: args.label,
  scope: args.scope,
});
```

### 建议的主仓库修复

1. `SplitGuard` 应区分"同一轮批量创建"和"跨轮创建"，同一轮内的多次创建不应触发冷却
2. 或者提供 `executeTool` 的 `skipGuard` 选项
3. 或者让 `AgentTools` 支持批量创建 `stello_create_sessions`（复数）

---

## Bug #6：Tooltip 与 Canvas label 文字重叠

- **包**：`@stello-ai/visualizer@0.1.1`
- **源文件**：`packages/visualizer/src/components/Tooltip.tsx`、`canvas-renderer.ts`
- **发现日期**：2026-03-18
- **严重度**：P1（视觉严重干扰，label 重复显示）
- **Patch 文件**：`patches/@stello-ai__visualizer@0.1.1.patch`（与之前 Bug 合并）

### 现象

节点下方 Canvas 绘制了 label 文字，鼠标 hover 节点时 Tooltip 组件也显示相同的 label，两者视觉上重叠，看起来像文字出现了两遍。

### 根因分析

两个独立系统同时渲染 label：
1. **Canvas 渲染器**（`canvas-renderer.ts` 第 212 行）：`ctx.fillText(node.label, ...)` 在 canvas 上直接画 label
2. **Tooltip 组件**（`Tooltip.tsx`）：hover 时显示 `label` + 可选的 `memoryExcerpt`

当 `showLabels: true`（默认值）时，两者同时出现，造成重叠。

### 修复方案

修改 `Tooltip` 组件，没有 `memoryExcerpt` 时不显示 tooltip（canvas 上已经有 label 了）：

```typescript
// 修改前
if (!visible) return null;

// 修改后
if (!visible || !memoryExcerpt) return null;
```

### 临时处理方式

与之前 Bug 合并在同一个 pnpm patch 中，修改了 `dist/index.js`（第 419 行）和 `dist/index.cjs`（第 453 行）。

### 建议的主仓库修复

1. `Tooltip` 组件在 `showLabels: true` 时不重复显示 label，只显示 memoryExcerpt
2. 或者给 Tooltip 添加 `showLabel` prop 控制是否显示标题

---

<!-- 新 Bug 追加在这里，格式参考 Bug #1 -->
