import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { StelloGraph } from '@stello-ai/visualizer';
import type { SessionData, ChatMessage, SessionFiles } from '@stello-ai/visualizer';
import { fetchSessions, fetchMessages, fetchFiles, sendMessageStream } from './api';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ProfilePanel } from './ProfilePanel';
import './markdown.css';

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

  /** 已加载过的 session（避免重复 fetch 导致气泡重排） */
  const loadedSessions = useRef<Set<string>>(new Set());

  /** 点击节点：仅首次加载对话记录和文件 */
  const handleSessionClick = useCallback(async (sessionId: string) => {
    if (loadedSessions.current.has(sessionId)) return;
    loadedSessions.current.add(sessionId);
    console.log('[App] onSessionClick:', sessionId);
    try {
      const [msgs, files] = await Promise.all([
        fetchMessages(sessionId),
        fetchFiles(sessionId),
      ]);
      console.log('[App] messages loaded:', msgs.length, 'files:', Object.keys(files));
      setMessagesMap((prev) => {
        const next = new Map(prev);
        const cached = next.get(sessionId) ?? [];
        next.set(sessionId, msgs.length >= cached.length ? msgs : cached);
        return next;
      });
      setFilesMap((prev) => new Map(prev).set(sessionId, files));
    } catch (err) {
      console.error('[App] 加载 session 数据失败:', err);
    }
  }, []);

  /** 用 ref 累积 token，通过 rAF 批量更新 state，避免高频 setState */
  const pendingTokens = useRef<Map<string, string>>(new Map());
  const rafHandle = useRef<number | null>(null);

  const flushTokens = useCallback(() => {
    rafHandle.current = null;
    const pending = pendingTokens.current;
    if (pending.size === 0) return;

    setMessagesMap((prev) => {
      const next = new Map(prev);
      for (const [sid, accumulated] of pending) {
        const msgs = [...(next.get(sid) ?? [])];
        const last = msgs[msgs.length - 1];
        if (last?.role === 'assistant') {
          msgs[msgs.length - 1] = { ...last, content: accumulated };
          next.set(sid, msgs);
        }
      }
      return next;
    });
    // 不清空 pending —— 下次 token 到来会继续追加
  }, []);

  /** 发送消息（流式） */
  const handleSendMessage = useCallback(async (sessionId: string, text: string) => {
    console.log('[App] onSendMessage:', sessionId, text);
    try {
      // 1. 乐观加入用户消息 + 空的 AI 消息占位
      const userMsg: ChatMessage = {
        role: 'user',
        content: text,
        timestamp: new Date().toISOString(),
      };
      const placeholderMsg: ChatMessage = {
        role: 'assistant',
        content: '',
        timestamp: new Date().toISOString(),
      };
      setMessagesMap((prev) => {
        const next = new Map(prev);
        const existing = next.get(sessionId) ?? [];
        next.set(sessionId, [...existing, userMsg, placeholderMsg]);
        return next;
      });

      // 初始化 token 累积器
      pendingTokens.current.set(sessionId, '');

      // 2. 流式调用
      const result = await sendMessageStream(
        sessionId,
        text,
        (token) => {
          // 累积 token
          const current = pendingTokens.current.get(sessionId) ?? '';
          pendingTokens.current.set(sessionId, current + token);
          // 用 rAF 节流 state 更新
          if (!rafHandle.current) {
            rafHandle.current = requestAnimationFrame(flushTokens);
          }
        },
        (toolInfo) => {
          console.log('[App] tool_call:', toolInfo.label);
        },
      );

      // 3. 流结束，最终刷新确保内容完整
      pendingTokens.current.delete(sessionId);
      if (rafHandle.current) {
        cancelAnimationFrame(rafHandle.current);
        rafHandle.current = null;
      }
      setMessagesMap((prev) => {
        const next = new Map(prev);
        const msgs = [...(next.get(sessionId) ?? [])];
        const last = msgs[msgs.length - 1];
        if (last?.role === 'assistant') {
          msgs[msgs.length - 1] = { ...last, content: result.reply };
          next.set(sessionId, msgs);
        }
        return next;
      });

      // 4. 刷新 sessions + files
      await Promise.all([
        loadSessions(),
        fetchFiles(sessionId).then((files) => {
          setFilesMap((prev) => new Map(prev).set(sessionId, files));
        }),
      ]);

      if (result.newSessions?.length) {
        for (const ns of result.newSessions) {
          const files = await fetchFiles(ns.id);
          setFilesMap((prev) => new Map(prev).set(ns.id, files));
        }
      }
    } catch (err) {
      console.error('[App] 发送消息失败:', err);
    }
  }, [loadSessions, flushTokens]);

  /** sessionFiles 回调 */
  const getSessionFiles = useCallback(
    (sessionId: string): SessionFiles | null => {
      return filesMap.get(sessionId) ?? null;
    },
    [filesMap],
  );

  /** Markdown 渲染器 */
  const renderMessage = useCallback((msg: ChatMessage) => (
    <div className="stello-markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
    </div>
  ), []);

  /** 画像面板渲染器 */
  const renderProfileTab = useCallback((_sessionId: string) => (
    <ProfilePanel />
  ), []);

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
        background: '#F5F5F7',
        color: 'rgba(0,0,0,0.4)',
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
        background: '#F5F5F7',
        color: '#FF3B30',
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
      layoutConfig={{ minNodeSize: 18, maxNodeSize: 30 }}
      renderConfig={{ showLabels: true }}
      sessionFiles={getSessionFiles}
      renderMessage={renderMessage}
      renderProfileTab={renderProfileTab}
    />
  );
}
