import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { StelloApp } from './stello';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

const stello = new StelloApp();

/** GET /api/sessions — 返回所有 Session */
app.get('/api/sessions', async (_req, res) => {
  try {
    const sessions = await stello.getSessions();
    res.json(sessions);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/** GET /api/sessions/:id/messages — 返回对话记录 */
app.get('/api/sessions/:id/messages', async (req, res) => {
  try {
    const messages = await stello.getMessages(req.params.id);
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/** GET /api/sessions/:id/files — 返回文件内容 */
app.get('/api/sessions/:id/files', async (req, res) => {
  try {
    const files = await stello.getFiles(req.params.id);
    res.json(files);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/** POST /api/sessions/:id/chat — 发消息，返回 AI 回复（非流式 fallback） */
app.post('/api/sessions/:id/chat', async (req, res) => {
  try {
    const { text } = req.body as { text: string };
    if (!text) {
      res.status(400).json({ error: 'text is required' });
      return;
    }
    const result = await stello.chat(req.params.id, text);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/** POST /api/sessions/:id/chat/stream — 流式发消息（SSE） */
app.post('/api/sessions/:id/chat/stream', async (req, res) => {
  const { text } = req.body as { text: string };
  if (!text) {
    res.status(400).json({ error: 'text is required' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  try {
    const result = await stello.chatStream(
      req.params.id,
      text,
      (token) => {
        res.write(`data: ${JSON.stringify({ type: 'token', content: token })}\n\n`);
      },
      (toolInfo) => {
        res.write(`data: ${JSON.stringify({ type: 'tool_call', label: toolInfo.label, id: toolInfo.id })}\n\n`);
      },
    );

    res.write(`data: ${JSON.stringify({ type: 'done', reply: result.reply, newSessions: result.newSessions })}\n\n`);
    res.end();
  } catch (err) {
    res.write(`data: ${JSON.stringify({ type: 'error', message: (err as Error).message })}\n\n`);
    res.end();
  }
});

/** GET /api/core — 返回旅行者画像 */
app.get('/api/core', async (_req, res) => {
  try {
    const profile = await stello.getCoreProfile();
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

/** 启动服务 */
async function start() {
  await stello.init();
  app.listen(PORT, () => {
    console.log(`Server running on :${PORT}`);
  });
}

start().catch((err) => {
  console.error('启动失败:', err);
  process.exit(1);
});
