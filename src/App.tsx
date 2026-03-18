import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { StelloGraph } from '@stello-ai/visualizer';
import type { SessionData, ChatMessage, SessionFiles } from '@stello-ai/visualizer';
import { fetchSessions, fetchMessages, fetchFiles, sendMessage } from './api';

export function App() {
  const [sessions, setSessions] = useState<SessionData[]>([]);
  const [messagesMap, setMessagesMap] = useState<Map<string, ChatMessage[]>>(new Map());
  const [filesMap, setFilesMap] = useState<Map<string, SessionFiles>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /** 加载 sessions 列表 */
  const loadSessions = useCallback(async () => {
    try {
      const data = await fetchSessions();
      setSessions(data);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  /** 初始化加载 */
  useEffect(() => {
    loadSessions().then(() => setLoading(false));
  }, [loadSessions]);

  /** 点击节点：加载对话记录和文件 */
  const handleSessionClick = useCallback(async (sessionId: string) => {
    console.log('[App] onSessionClick:', sessionId);
    try {
      const [msgs, files] = await Promise.all([
        fetchMessages(sessionId),
        fetchFiles(sessionId),
      ]);
      console.log('[App] messages loaded:', msgs.length, 'files:', Object.keys(files));
      setMessagesMap((prev) => new Map(prev).set(sessionId, msgs));
      setFilesMap((prev) => new Map(prev).set(sessionId, files));
    } catch (err) {
      console.error('[App] 加载 session 数据失败:', err);
    }
  }, []);

  /** 发送消息 */
  const handleSendMessage = useCallback(async (sessionId: string, text: string) => {
    console.log('[App] onSendMessage:', sessionId, text);
    try {
      // 先乐观地加入用户消息
      const userMsg: ChatMessage = {
        role: 'user',
        content: text,
        timestamp: new Date().toISOString(),
      };
      setMessagesMap((prev) => {
        const next = new Map(prev);
        const existing = next.get(sessionId) ?? [];
        next.set(sessionId, [...existing, userMsg]);
        return next;
      });

      // 调 API 获取回复
      const { reply } = await sendMessage(sessionId, text);

      // 加入 AI 回复
      const assistantMsg: ChatMessage = {
        role: 'assistant',
        content: reply,
        timestamp: new Date().toISOString(),
      };
      setMessagesMap((prev) => {
        const next = new Map(prev);
        const existing = next.get(sessionId) ?? [];
        next.set(sessionId, [...existing, assistantMsg]);
        return next;
      });

      // 刷新 sessions（turnCount 可能变了）和文件（memory.md 更新了）
      await Promise.all([
        loadSessions(),
        fetchFiles(sessionId).then((files) => {
          setFilesMap((prev) => new Map(prev).set(sessionId, files));
        }),
      ]);
    } catch (err) {
      console.error('[App] 发送消息失败:', err);
    }
  }, [loadSessions]);

  /** sessionFiles 回调 */
  const getSessionFiles = useCallback(
    (sessionId: string): SessionFiles | null => {
      return filesMap.get(sessionId) ?? null;
    },
    [filesMap],
  );

  /** memories Map（用 useMemo 避免每次渲染创建新引用） */
  const memories = useMemo(() => {
    const m = new Map<string, string>();
    for (const [id, files] of filesMap) {
      if (files.memory) m.set(id, files.memory);
    }
    return m;
  }, [filesMap]);

  if (loading) {
    return (
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0a0a1a',
        color: 'rgba(255,255,255,0.5)',
        fontSize: 16,
      }}>
        正在连接 Stello...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0a0a1a',
        color: '#ef4444',
        fontSize: 14,
      }}>
        连接失败: {error}
      </div>
    );
  }

  return (
    <StelloGraph
      sessions={sessions}
      onSessionClick={handleSessionClick}
      onSendMessage={handleSendMessage}
      messages={messagesMap}
      memories={memories}
      sessionFiles={getSessionFiles}
    />
  );
}
