import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { PetWidget } from '../../src/components/pet/PetWidget';
import type { SessionView } from '../../src/types/session';

const session: SessionView = {
  id: 'session-1',
  source: 'external',
  workspaceName: 'cccx',
  workspacePath: '',
  status: 'waiting_approval',
  summary: '等待你在终端确认 npm run build',
  detail: 'Codex 正在等待你确认执行 npm run build',
  startedAt: 1_712_222_222_000,
  updatedAt: 1_712_222_222_000,
  recentEvents: [{ id: '1', summary: '检测到需要审批的命令', timestamp: 1_712_222_220_000 }],
  terminalTitle: '⠴ cccx',
  terminalProcessName: 'WindowsTerminal',
  processId: 40312
};

describe('PetWidget', () => {
  test('默认只显示像素球，不在本体露出文字', () => {
    render(<PetWidget session={session} isPanelOpen={false} isHovering={false} onTogglePanel={vi.fn()} />);

    expect(screen.queryByText('等确认')).not.toBeInTheDocument();
    expect(screen.queryByText('等待终端确认')).not.toBeInTheDocument();
  });

  test('悬停时显示预览卡片、来源和当前内容', () => {
    render(<PetWidget session={session} isPanelOpen={false} isHovering onTogglePanel={vi.fn()} />);

    expect(screen.getByText('等待你在终端确认 npm run build')).toBeInTheDocument();
    expect(screen.getByText('Codex 正在等待你确认执行 npm run build')).toBeInTheDocument();
    expect(screen.getByText('外部终端会话')).toBeInTheDocument();
  });

  test('多会话时显示数量角标和额外提示', () => {
    render(
      <PetWidget
        session={session}
        sessionCount={3}
        isPanelOpen={false}
        isHovering
        onTogglePanel={vi.fn()}
      />
    );

    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByTestId('pet-preview')).toHaveTextContent('还有 2 个会话正在排队。');
  });

  test('不同状态下像素动画会切换帧', () => {
    vi.useFakeTimers();
    render(
      <PetWidget
        session={{ ...session, status: 'analyzing', summary: '正在分析任务', detail: '准备整理修复步骤' }}
        isPanelOpen={false}
        isHovering={false}
        onTogglePanel={vi.fn()}
      />
    );

    const sprite = screen.getByTestId('pet-sprite');
    expect(sprite).toHaveAttribute('data-frame', '0');

    act(() => {
      vi.advanceTimersByTime(900);
    });

    expect(sprite).toHaveAttribute('data-frame', '1');
    vi.useRealTimers();
  });

  test('点击桌宠会触发面板开关', () => {
    const onTogglePanel = vi.fn();
    render(<PetWidget session={session} isPanelOpen={false} isHovering={false} onTogglePanel={onTogglePanel} />);

    fireEvent.click(screen.getByRole('button', { name: 'Codex 像素球' }));

    expect(onTogglePanel).toHaveBeenCalledTimes(1);
  });
  test('同时存在内部和外部会话时，角标优先显示外部 Codex 数量', () => {
    render(
      <PetWidget
        session={session}
        sessionCount={4}
        externalSessionCount={3}
        internalSessionCount={1}
        isPanelOpen={false}
        isHovering
        onTogglePanel={vi.fn()}
      />
    );

    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByTestId('pet-preview')).toHaveTextContent('外部 Codex 3 个，总会话 4 个');
  });
});
