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
