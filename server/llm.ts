import 'dotenv/config';
import OpenAI from 'openai';
import type {
  ChatCompletionMessageParam,
  ChatCompletionTool,
  ChatCompletionMessage,
} from 'openai/resources/chat/completions';

const client = new OpenAI({
  apiKey: process.env.RIGHT_CODES_API_KEY,
  baseURL: process.env.LLM_BASE_URL || 'https://www.right.codes/codex/v1',
});

const model = process.env.LLM_MODEL || 'gpt-5.4-high';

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
