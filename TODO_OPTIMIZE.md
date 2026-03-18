# 可优化项

> 开发过程中发现的性能、体验、架构等方面的优化点。优先级不紧急，后续迭代时参考。

---

## 索引

| # | 类别 | 状态 | 简述 |
|---|------|------|------|
| 1 | 性能 | 已调整 | afterTurn 改回 await（记录写入必须同步），仅 flushBubbles fire-and-forget |
| 2 | 体验 | 已优化 | 框架生成的 memory/scope 内容过于冗长 |

---

## Opt #1：afterTurn / flushBubbles 阻塞 chat 响应

- **文件**：`server/stello.ts` — `chat()` 方法
- **发现日期**：2026-03-18
- **类别**：性能
- **状态**：已调整（afterTurn await + flushBubbles fire-and-forget）

### 问题

`lifecycle.afterTurn()` 内部包含两部分：
1. **对话记录写入**（appendRecord）— 必须同步完成，否则用户切换节点后 fetchMessages 读不到
2. **memory/core 更新**（调 LLM 提炼）— 耗时但不紧急

最初全部 await → 响应慢。改成全部 fire-and-forget → 对话记录丢失（切换节点后历史消息消失）。

### 当前处理

afterTurn 改回 await（确保记录写入），仅 flushBubbles 异步：

```typescript
await this.lifecycle.afterTurn(sessionId, userMsg, assistantMsg);
this.lifecycle.flushBubbles().catch((err) => console.error('[Stello flushBubbles]', err));
```

### 潜在风险

- afterTurn 内部的 memory LLM 调用仍然会阻塞响应（主要耗时来源）
- 用户体感会比纯 fire-and-forget 慢

### 进一步优化方向

- 可以加 SSE/WebSocket 通知前端 "memory 已更新"，前端再刷新
- 或者前端 chat 后延迟 2-3 秒再 fetch files，给后台处理留时间

---

## Opt #2：框架生成的 memory / scope 内容过于冗长

- **文件**：`server/stello.ts` — 构造 `LifecycleManager` 时的 `callLLM` 配置
- **发现日期**：2026-03-18
- **类别**：体验
- **状态**：已优化（包装 callLLM 加简洁指令）

### 问题

Stello 框架内部用 `callLLM` 生成 memory.md（对话记忆摘要）和 scope.md（子 Session 边界说明）。框架内置的 prompt 没有约束篇幅，LLM 默认生成大段内容，导致：
- memory.md 过长，用户在 Files 面板看到一大堆文字
- scope.md 过长，影响上下文注入的 token 消耗
- 整体体验不够简洁

### 当前处理

在传给 `LifecycleManager` 的 `callLLM` 上包一层，给每个框架内部 prompt 注入简洁化指令：

```typescript
callLLM: (prompt: string) => callLLM(
  `请极度简洁地回答，用最少的字数表达关键信息，不要废话和修饰语。\n\n${prompt}`
),
```

### 潜在风险

- 过度简洁可能丢失对话中的重要细节
- 框架 prompt 要求输出 JSON 时，前缀指令不会干扰（JSON prompt 本身有格式约束）

### 进一步优化方向

- 主仓库给 `LifecycleManager` 的内置 prompt 加 `maxTokens` 或 `style` 配置项
- 或者开放自定义 prompt 模板，让应用层完全控制 memory/scope 的生成方式

---

<!-- 新优化项追加在这里 -->
