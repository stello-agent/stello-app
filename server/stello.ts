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
import { callLLM, chatCompletionWithTools, chatCompletionStream } from './llm';
import type { ChatCompletionMessageParam, ChatCompletionTool } from 'openai/resources/chat/completions';

/** CoreSchema：AI 自动提炼的旅行者画像 */
const schema: CoreSchema = {
  travelStyle:    { type: 'string', default: '',  bubbleable: true },
  budget:         { type: 'string', default: '',  bubbleable: true },
  interests:      { type: 'array',  default: [],  bubbleable: true },
  visitedPlaces:  { type: 'array',  default: [],  bubbleable: true },
  companions:     { type: 'string', default: '',  bubbleable: true },
};

/** System Prompt：Stello 的人设 */
const SYSTEM_PROMPT = `你是 Stello，一个经验丰富、热情洋溢的 AI 旅行规划助手。

## 初次对话：收集旅行者画像
如果旅行者档案为空（还不了解用户），你的首要任务是通过自然对话收集以下信息：
- **旅行风格**：背包客、度假休闲、文化深度游、冒险户外、还是买买买？
- **预算偏好**：穷游、中等、还是不差钱？
- **兴趣方向**：美食、历史古迹、自然风光、购物、夜生活、摄影……
- **去过哪些地方**：了解经验水平，避免推荐重复的
- **通常和谁旅行**：独自、情侣、家庭、朋友团

不要像填表一样一次全问，而是自然地聊，比如先问"你平时喜欢什么类型的旅行？"，然后根据回答追问。2-3 轮就能大致了解。

## 了解用户后：规划和推荐
- 围绕一个方向聊深，引导用户发现更多可能
- 当聊到可以独立展开的子话题时（如某个城市的美食、某条徒步路线、签证攻略等），主动创建分支话题
- 风格：热情但不啰嗦，像一个去过很多地方的朋友在跟你聊天
- 每轮结束给出 1-2 个可以深入的方向，让用户选择感兴趣的继续聊

你会根据用户的预算、旅行风格和兴趣调整推荐内容。`;

/** Session 文件内容 */
export interface SessionFiles {
  memory: string | null;
  scope: string | null;
  index: string | null;
}

/** Tool 定义：AI 可以创建子 Session */
const TOOLS: ChatCompletionTool[] = [{
  type: 'function',
  function: {
    name: 'stello_create_session',
    description: '当对话需要分支到新子话题时，创建子 Session',
    parameters: {
      type: 'object',
      properties: {
        label: { type: 'string', description: '子话题的名称' },
        scope: { type: 'string', description: '子话题的范围描述' },
      },
      required: ['label'],
    },
  },
}];

/** chat() 的返回类型 */
export interface ChatResult {
  reply: string;
  newSessions?: Array<{ id: string; label: string; parentId: string }>;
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
        callLLM: (prompt: string) => callLLM(`请极度简洁地回答，用最少的字数表达关键信息，不要废话和修饰语。\n\n${prompt}`),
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
      const root = await this.sessions.createRoot('旅行规划');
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

  /** 获取旅行者画像（core.json） */
  async getCoreProfile(): Promise<Record<string, unknown>> {
    return this.coreMemory.getAll();
  }

  /** 组装 messages（公共逻辑，chat 和 chatStream 共享） */
  private async buildMessages(sessionId: string, userText: string): Promise<ChatCompletionMessageParam[]> {
    const { context } = await this.lifecycle.bootstrap(sessionId);
    const records = await this.sessionMemory.readRecords(sessionId);

    const messages: ChatCompletionMessageParam[] = [];

    let systemContent = SYSTEM_PROMPT;
    if (Object.keys(context.core).length > 0) {
      systemContent += `\n\n旅行者档案：${JSON.stringify(context.core)}`;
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
    systemContent += `\n\n## 工具使用
你有一个工具 stello_create_session 可以创建子话题分支。
当前 Session ID: ${sessionId}
parentId 会自动填充，你只需提供 label 和可选的 scope。

### 创建分支的流程
1. 当你觉得某个话题值得展开（如某个城市的美食攻略、一条徒步路线、签证流程等），先主动向用户提议："这个话题挺值得单独聊的，要不要我帮你开一个专门的分支？"
2. 只有当用户同意后（如"好的"、"可以"、"开吧"等肯定回复），才调用工具创建分支。
3. 创建成功后告知用户"已创建，点击星空图中的新节点即可进入"。
4. 如果工具被拒绝（轮次不够或冷却中），告诉用户"暂时还不能创建新分支，我们先在这里继续聊"。

重要：不要未经询问就直接创建分支！`;

    messages.push({ role: 'system', content: systemContent });

    for (const r of records) {
      if (r.role === 'user' || r.role === 'assistant') {
        messages.push({ role: r.role, content: r.content });
      }
    }

    messages.push({ role: 'user', content: userText });
    return messages;
  }

  /** 处理 tool call 循环（公共逻辑） */
  private async processToolCalls(
    sessionId: string,
    messages: ChatCompletionMessageParam[],
    onToolCall?: (info: { label: string; id: string }) => void,
  ): Promise<{ newSessions: Array<{ id: string; label: string; parentId: string }>; hasTextReply: boolean }> {
    const newSessions: Array<{ id: string; label: string; parentId: string }> = [];
    const MAX_TOOL_ROUNDS = 3;

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await chatCompletionWithTools(messages, TOOLS);

      if (!response.tool_calls?.length) {
        // 无 tool call，不取文本（留给流式输出）
        return { newSessions, hasTextReply: false };
      }

      messages.push(response);

      const toolResults = await Promise.all(response.tool_calls.map(async (tc) => {
        try {
          const args = JSON.parse(tc.function.arguments);
          const child = await this.lifecycle.prepareChildSpawn({
            parentId: sessionId,
            label: args.label,
            scope: args.scope,
          });
          newSessions.push({ id: child.id, label: child.label, parentId: sessionId });
          onToolCall?.({ label: child.label, id: child.id });
          return { id: tc.id, content: JSON.stringify({ success: true, sessionId: child.id, label: child.label }) };
        } catch (err) {
          return { id: tc.id, content: JSON.stringify({ success: false, error: (err as Error).message }) };
        }
      }));

      for (const tr of toolResults) {
        messages.push({ role: 'tool' as const, tool_call_id: tr.id, content: tr.content });
      }
    }

    return { newSessions, hasTextReply: false };
  }

  /** 发消息 + 获取 AI 回复（非流式，保留作为 fallback） */
  async chat(sessionId: string, userText: string): Promise<ChatResult> {
    const messages = await this.buildMessages(sessionId, userText);

    const newSessions: Array<{ id: string; label: string; parentId: string }> = [];
    let finalReply = '';
    const MAX_TOOL_ROUNDS = 3;

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await chatCompletionWithTools(messages, TOOLS);

      if (!response.tool_calls?.length) {
        finalReply = response.content ?? '';
        break;
      }

      messages.push(response);

      const toolResults = await Promise.all(response.tool_calls.map(async (tc) => {
        try {
          const args = JSON.parse(tc.function.arguments);
          const child = await this.lifecycle.prepareChildSpawn({
            parentId: sessionId,
            label: args.label,
            scope: args.scope,
          });
          newSessions.push({ id: child.id, label: child.label, parentId: sessionId });
          return { id: tc.id, content: JSON.stringify({ success: true, sessionId: child.id, label: child.label }) };
        } catch (err) {
          return { id: tc.id, content: JSON.stringify({ success: false, error: (err as Error).message }) };
        }
      }));

      for (const tr of toolResults) {
        messages.push({ role: 'tool' as const, tool_call_id: tr.id, content: tr.content });
      }
    }

    if (!finalReply) {
      const lastResponse = await chatCompletionWithTools(messages);
      finalReply = lastResponse.content ?? '';
    }

    const now = new Date().toISOString();
    const userMsg: TurnRecord = { role: 'user', content: userText, timestamp: now };
    const assistantMsg: TurnRecord = { role: 'assistant', content: finalReply, timestamp: now };
    this.lifecycle.afterTurn(sessionId, userMsg, assistantMsg)
      .then(() => this.lifecycle.flushBubbles())
      .catch((err) => console.error('[Stello afterTurn]', err));

    const result: ChatResult = { reply: finalReply };
    if (newSessions.length > 0) {
      result.newSessions = newSessions;
    }
    return result;
  }

  /** 流式发消息：tool call 非流式处理，最终回复流式输出 */
  async chatStream(
    sessionId: string,
    userText: string,
    onToken: (token: string) => void,
    onToolCall?: (info: { label: string; id: string }) => void,
  ): Promise<ChatResult> {
    const messages = await this.buildMessages(sessionId, userText);

    // 1. Tool call 循环（非流式）
    const { newSessions } = await this.processToolCalls(sessionId, messages, onToolCall);

    // 2. 流式输出最终回复
    let finalReply = '';
    const stream = await chatCompletionStream(messages);
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content ?? '';
      if (delta) {
        finalReply += delta;
        onToken(delta);
      }
    }

    // 3. afterTurn（fire-and-forget）
    const now = new Date().toISOString();
    const userMsg: TurnRecord = { role: 'user', content: userText, timestamp: now };
    const assistantMsg: TurnRecord = { role: 'assistant', content: finalReply, timestamp: now };
    this.lifecycle.afterTurn(sessionId, userMsg, assistantMsg)
      .then(() => this.lifecycle.flushBubbles())
      .catch((err) => console.error('[Stello afterTurn]', err));

    const result: ChatResult = { reply: finalReply };
    if (newSessions.length > 0) {
      result.newSessions = newSessions;
    }
    return result;
  }
}
