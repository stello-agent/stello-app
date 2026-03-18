import 'dotenv/config';
import OpenAI from 'openai';
import type {
  ChatCompletionMessageParam,
  ChatCompletionTool,
  ChatCompletionMessage,
} from 'openai/resources/chat/completions';
import type { Stream } from 'openai/streaming';
import type { ChatCompletionChunk } from 'openai/resources/chat/completions';

// 灵活适配：优先读 LLM_API_KEY，兼容 OPENAI_API_KEY 和 RIGHT_CODES_API_KEY
const apiKey = process.env.LLM_API_KEY
  || process.env.OPENAI_API_KEY
  || process.env.RIGHT_CODES_API_KEY;

if (!apiKey) {
  console.error(
    '[LLM] 未找到 API Key！请在 .env 中设置 LLM_API_KEY（推荐）、OPENAI_API_KEY 或 RIGHT_CODES_API_KEY',
  );
  process.exit(1);
}

const client = new OpenAI({
  apiKey,
  baseURL: process.env.LLM_BASE_URL || 'https://api.openai.com/v1',
});

const model = process.env.LLM_MODEL || 'gpt-4o';

/** Stello 框架内部用：单轮 prompt → string */
export async function callLLM(prompt: string): Promise<string> {
  const res = await client.chat.completions.create({
    model,
    messages: [{ role: 'user', content: prompt }],
  });
  return res.choices[0]?.message?.content ?? '';
}

/** 对话消息格式 */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** 对话用：多轮 messages → string */
export async function chatCompletion(messages: ChatMessage[]): Promise<string> {
  const res = await client.chat.completions.create({
    model,
    messages,
  });
  return res.choices[0]?.message?.content ?? '';
}

/** 带 tool calling 的对话：返回完整 message（含 tool_calls） */
export async function chatCompletionWithTools(
  messages: ChatCompletionMessageParam[],
  tools?: ChatCompletionTool[],
): Promise<ChatCompletionMessage> {
  const res = await client.chat.completions.create({
    model,
    messages,
    ...(tools?.length ? { tools } : {}),
  });
  return res.choices[0]!.message;
}

/** 流式对话：返回 token stream（不支持 tool calling） */
export async function chatCompletionStream(
  messages: ChatCompletionMessageParam[],
): Promise<Stream<ChatCompletionChunk>> {
  return client.chat.completions.create({
    model,
    messages,
    stream: true,
  });
}
