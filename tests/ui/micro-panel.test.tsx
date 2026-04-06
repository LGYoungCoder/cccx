import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { MicroPanel } from '../../src/components/micro-panel/MicroPanel';
import type { SessionView } from '../../src/types/session';

const session: SessionView = {
  id: 'session-1',
  source: 'external',
  workspaceName: 'cccx',
  workspacePath: '',
  status: 'waiting_input',
  summary: '等待你补充数据库类型',
  detail: '请在终端里回答 sqlite 或 postgres',
  startedAt: 1_712_222_222_000,
  updatedAt: 1_712_222_282_000,
  recentEvents: [
    { id: '1', summary: '收到项目结构扫描结果', timestamp: 1_712_222_222_000 },
    { id: '2', summary: '分析了 4 个入口文件', timestamp: 1_712_222_252_000 },
    { id: '3', summary: '等待你补充数据库类型', timestamp: 1_712_222_282_000 },
    { id: '4', summary: '这个事件不应该展示', timestamp: 1_712_222_292_000 }
  ],
  terminalTitle: '⠴ cccx',
  terminalProcessName: 'WindowsTerminal',
  processId: 40312
};

const otherSession: SessionView = {
  id: 'session-2',
  source: 'internal',
  workspaceName: 'agent-beta',
  workspacePath: 'F:/04_develop/agent-beta',
  status: 'executing',
  summary: '正在跑测试',
  detail: 'npm test',
  startedAt: 1_712_222_111_000,
  updatedAt: 1_712_222_300_000,
  recentEvents: [{ id: 'x', summary: '跑了 18 个测试', timestamp: 1_712_222_300_000 }]
};

describe('MicroPanel', () => {
  test('渲染当前工作区、任务摘要与会话来源', () => {
    render(
      <MicroPanel
        session={session}
        primarySession={session}
        sessions={[session]}
        selectedSessionId={session.id}
      />
    );

    expect(screen.getByText('cccx')).toBeInTheDocument();
    expect(screen.getByText('正在做什么')).toBeInTheDocument();
    expect(screen.getAllByText('等待你补充数据库类型')).toHaveLength(2);
    expect(screen.getAllByText('外部终端会话')).toHaveLength(2);
  });

  test('外部会话只保留终端跳转与复制说明动作，并且只显示三条最近事件', () => {
    render(
      <MicroPanel
        session={session}
        primarySession={session}
        sessions={[session]}
        selectedSessionId={session.id}
      />
    );

    expect(screen.getByRole('button', { name: '前往终端' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '复制问题' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '打开终端' })).not.toBeInTheDocument();
    expect(screen.queryByText('这个事件不应该展示')).not.toBeInTheDocument();
  });

  test('多会话时渲染切换条与焦点摘要', () => {
    const onSelectSession = vi.fn();
    render(
      <MicroPanel
        session={session}
        primarySession={otherSession}
        sessions={[session, otherSession]}
        selectedSessionId={session.id}
        onSelectSession={onSelectSession}
      />
    );

    expect(screen.getByText('2 个会话')).toBeInTheDocument();
    expect(screen.getByText('当前查看 cccx')).toBeInTheDocument();
    expect(screen.getByText('主会话 agent-beta')).toBeInTheDocument();
    expect(screen.getByText('你正在查看非主会话')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '切换到 agent-beta' }));

    expect(onSelectSession).toHaveBeenCalledWith('session-2');
  });

  test('顶部提供隐藏和退出入口', () => {
    const onAction = vi.fn();
    render(
      <MicroPanel
        session={session}
        primarySession={session}
        sessions={[session]}
        selectedSessionId={session.id}
        onAction={onAction}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '隐藏桌宠' }));
    fireEvent.click(screen.getByRole('button', { name: '退出桌宠' }));

    expect(onAction).toHaveBeenNthCalledWith(1, 'hide-widget', { sessionId: 'session-1' });
    expect(onAction).toHaveBeenNthCalledWith(2, 'quit', { sessionId: 'session-1' });
  });
  test('多会话时会明确显示外部和内部会话数量拆分', () => {
    render(
      <MicroPanel
        session={session}
        primarySession={otherSession}
        sessions={[session, { ...session, id: 'session-3', processId: 40712 }, { ...session, id: 'session-4', processId: 56220 }, otherSession]}
        selectedSessionId={session.id}
        externalSessionCount={3}
        internalSessionCount={1}
      />
    );

    expect(screen.getByText('4 个会话')).toBeInTheDocument();
    expect(screen.getByText('外部 3 个')).toBeInTheDocument();
    expect(screen.getByText('内部 1 个')).toBeInTheDocument();
  });
});
