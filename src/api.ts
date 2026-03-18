import type { SessionData, ChatMessage, SessionFiles } from '@stello-ai/visualizer';

/** 后端返回的 VisualizerNode 格式（缺少 index 字段） */
interface RawSession {
  id: string;
  parentId: string | null;
  children: string[];
  refs: string[];
  label: string;
  depth: number;
  turnCount: number;
  status: 'active' | 'archived';
  lastActiveAt: string;
}

/** 获取所有 Session，补全 visualizer 需要的 index 字段 */
export async function fetchSessions(): Promise<SessionData[]> {
  const res = await fetch('/api/sessions');
  if (!res.ok) throw new Error(`fetchSessions failed: ${res.status}`);
  const raw: RawSession[] = await res.json();
  return raw.map((s, i) => ({ ...s, index: i }));
}

/** 获取某 Session 的对话记录 */
export async function fetchMessages(id: string): Promise<ChatMessage[]> {
  const res = await fetch(`/api/sessions/${id}/messages`);
  if (!res.ok) throw new Error(`fetchMessages failed: ${res.status}`);
  return res.json();
}

/** 获取某 Session 的文件内容 */
export async function fetchFiles(id: string): Promise<SessionFiles> {
  const res = await fetch(`/api/sessions/${id}/files`);
  if (!res.ok) throw new Error(`fetchFiles failed: ${res.status}`);
  return res.json();
}

/** sendMessage 返回类型 */
export interface SendMessageResult {
  reply: string;
  newSessions?: Array<{ id: string; label: string; parentId: string }>;
}

/** 发消息，返回 AI 回复（可能包含新创建的子 Session） */
export async function sendMessage(id: string, text: string): Promise<SendMessageResult> {
  const res = await fetch(`/api/sessions/${id}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`sendMessage failed: ${res.status}`);
  return res.json();
}

/** 流式发消息（SSE），逐 token 回调 */
export async function sendMessageStream(
  id: string,
  text: string,
  onToken: (token: string) => void,
  onToolCall?: (info: { label: string; id: string }) => void,
): Promise<SendMessageResult> {
  const res = await fetch(`/api/sessions/${id}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });

  if (!res.ok) throw new Error(`sendMessageStream failed: ${res.status}`);
  if (!res.body) throw new Error('Response body is null');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result: SendMessageResult = { reply: '' };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n\n');
    buffer = lines.pop()!;

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = JSON.parse(line.slice(6));

      if (data.type === 'token') {
        onToken(data.content);
      } else if (data.type === 'tool_call') {
        onToolCall?.(data);
      } else if (data.type === 'done') {
        result = { reply: data.reply, newSessions: data.newSessions };
      } else if (data.type === 'error') {
        throw new Error(data.message);
      }
    }
  }

  return result;
}

/** 获取旅行者画像 */
export async function fetchCoreProfile(): Promise<Record<string, unknown>> {
  const res = await fetch('/api/core');
  if (!res.ok) throw new Error(`fetchCoreProfile failed: ${res.status}`);
  return res.json();
}
