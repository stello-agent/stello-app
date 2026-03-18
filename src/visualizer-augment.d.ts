import type { ChatMessage } from '@stello-ai/visualizer';
import type { ReactNode } from 'react';

declare module '@stello-ai/visualizer' {
  interface StelloGraphProps {
    /** 自定义消息渲染函数（Markdown 等） */
    renderMessage?: (msg: ChatMessage) => ReactNode;
    /** 画像面板渲染函数 */
    renderProfileTab?: (sessionId: string) => ReactNode;
  }
}
