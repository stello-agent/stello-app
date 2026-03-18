import {
  NodeFileSystemAdapter,
  CoreMemory,
  SessionMemory,
  SessionTreeImpl,
  LifecycleManager,
  SplitGuard,
  AgentTools,
  toVisualizerFormat,
} from '@stello-ai/core';
import type { CoreSchema, TurnRecord } from '@stello-ai/core';
import type { VisualizerNode } from '@stello-ai/core';
import { callLLM, chatCompletion } from './llm';
import type { ChatMessage } from './llm';

/** CoreSchema：AI 自动提炼的学习者画像 */
const schema: CoreSchema = {
  background:       { type: 'string', default: '',  bubbleable: true },
  mathLevel:        { type: 'string', default: '',  bubbleable: true },
  goal:             { type: 'string', default: '',  bubbleable: true },
  learnedConcepts:  { type: 'array',  default: [],  bubbleable: true },
};

/** System Prompt：Stello 的人设 */
const SYSTEM_PROMPT = `你是 Stello，一个擅长把复杂知识拆解成可探索结构的学习引导者。当前主题是"从零理解量子计算"。

你的行为准则：
- 不会一次性灌输信息，而是通过追问和分支引导用户自己建立知识网络
- 当对话偏离当前 Session 的 scope 时，主动提议拆分新分支
- 风格：简洁、不废话、用类比解释抽象概念
- 在每轮结束时给出 1-2 个可以深挖的方向

你会根据学习者的背景和数学水平调整解释深度。`;

/** Session 文件内容 */
export interface SessionFiles {
  memory: string | null;
  scope: string | null;
  index: string | null;
}

/** 封装 Stello 全套模块的应用类 */
export class StelloApp {
  private readonly fs: NodeFileSystemAdapter;
  private readonly coreMemory: CoreMemory;
  private readonly sessionMemory: SessionMemory;
  private readonly sessions: SessionTreeImpl;
  private readonly lifecycle: LifecycleManager;
  private readonly guard: SplitGuard;
  private readonly tools: AgentTools;

  constructor() {
    const dataDir = './stello-data';
    this.fs = new NodeFileSystemAdapter(dataDir);
    this.coreMemory = new CoreMemory(this.fs, schema);
    this.sessionMemory = new SessionMemory(this.fs);
    this.sessions = new SessionTreeImpl(this.fs);
    this.lifecycle = new LifecycleManager(
      this.coreMemory,
      this.sessionMemory,
      this.sessions,
      {
        dataDir,
        coreSchema: schema,
        callLLM,
        inheritancePolicy: 'summary',
      },
    );
    this.guard = new SplitGuard(this.sessions);
    this.tools = new AgentTools(
      this.sessions,
      this.coreMemory,
      this.sessionMemory,
      this.lifecycle,
      this.guard,
    );

    // 打印生命周期错误（不阻塞流程）
    this.lifecycle.onError((e) => {
      console.error(`[Stello ${e.source}]`, e.error.message);
    });
  }

  /** 初始化：加载 core.json，如果没有根 Session 则创建 */
  async init(): Promise<void> {
    await this.coreMemory.init();
    const all = await this.sessions.listAll();
    if (all.length === 0) {
      const root = await this.sessions.createRoot('量子计算之旅');
      console.log(`[Stello] 创建根 Session: ${root.id}`);
    } else {
      console.log(`[Stello] 已有 ${all.length} 个 Session`);
    }
  }

  /** 获取所有 Session（已转 visualizer 格式） */
  async getSessions(): Promise<VisualizerNode[]> {
    const all = await this.sessions.listAll();
    return toVisualizerFormat(all);
  }

  /** 获取某 Session 的对话记录 */
  async getMessages(sessionId: string): Promise<TurnRecord[]> {
    return this.sessionMemory.readRecords(sessionId);
  }

  /** 获取某 Session 的文件内容 */
  async getFiles(sessionId: string): Promise<SessionFiles> {
    const [memory, scope, index] = await Promise.all([
      this.sessionMemory.readMemory(sessionId),
      this.sessionMemory.readScope(sessionId),
      this.sessionMemory.readIndex(sessionId),
    ]);
    return { memory, scope, index };
  }

  /** 发消息 + 获取 AI 回复 + afterTurn 处理 */
  async chat(sessionId: string, userText: string): Promise<{ reply: string }> {
    // 1. bootstrap 获取上下文
    const { context } = await this.lifecycle.bootstrap(sessionId);

    // 2. 读取历史记录
    const records = await this.sessionMemory.readRecords(sessionId);

    // 3. 组装 messages
    const messages: ChatMessage[] = [];

    // System prompt + 上下文注入
    let systemContent = SYSTEM_PROMPT;
    if (Object.keys(context.core).length > 0) {
      systemContent += `\n\n学习者档案：${JSON.stringify(context.core)}`;
    }
    if (context.currentMemory) {
      systemContent += `\n\n当前对话记忆：\n${context.currentMemory}`;
    }
    if (context.scope) {
      systemContent += `\n\n当前对话边界：\n${context.scope}`;
    }
    if (context.memories.length > 0) {
      systemContent += `\n\n继承的记忆：\n${context.memories.join('\n---\n')}`;
    }
    messages.push({ role: 'system', content: systemContent });

    // 历史对话
    for (const r of records) {
      if (r.role === 'user' || r.role === 'assistant') {
        messages.push({ role: r.role, content: r.content });
      }
    }

    // 当前用户消息
    messages.push({ role: 'user', content: userText });

    // 4. 调用 LLM
    const reply = await chatCompletion(messages);

    // 5. afterTurn 处理（L1/L2/L3 写入）
    const now = new Date().toISOString();
    const userMsg: TurnRecord = { role: 'user', content: userText, timestamp: now };
    const assistantMsg: TurnRecord = { role: 'assistant', content: reply, timestamp: now };
    await this.lifecycle.afterTurn(sessionId, userMsg, assistantMsg);
    await this.lifecycle.flushBubbles();

    return { reply };
  }
}
