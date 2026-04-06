import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { createEmptySnapshot, reduceSessionEvent } from '../../electron/state/session-store';
import { App } from '../../src/App';
import { useSessionStore } from '../../src/state/session-store';
import type { SessionEvent, SessionSnapshot, SessionView } from '../../src/types/session';

function resetStore() {
  const snapshot = createEmptySnapshot();
  useSessionStore.setState({
    snapshot,
    sessions: [],
    primarySession: null,
    inspectedSession: null,
    selectedSessionId: null
  });
}

function emit(
  listener: ((event: SessionEvent) => void) | undefined,
  event: Partial<SessionEvent> & Pick<SessionEvent, 'type' | 'sessionId'>
) {
  listener?.({
    source: 'internal',
    workspaceName: 'cccx',
    workspacePath: 'F:/04_develop/cccx',
    summary: '默认摘要',
    detail: '默认详情',
    timestamp: 1_712_222_222_000,
    ...event
  });
}

function buildSnapshot(...events: SessionEvent[]) {
  return events.reduce((snapshot, event) => reduceSessionEvent(snapshot, event), createEmptySnapshot());
}

function buildExternalSession(overrides: Partial<SessionView> = {}): SessionView {
  return {
    id: 'external:40312',
    source: 'external',
    workspaceName: 'beta',
    workspacePath: '',
    status: 'executing',
    summary: '外部 Codex 正在工作',
    detail: '窗口：⠴ beta',
    startedAt: 1_712_222_300_000,
    updatedAt: 1_712_222_333_000,
    recentEvents: [],
    terminalWindowId: '8842',
    terminalTitle: '⠴ beta',
    terminalProcessName: 'WindowsTerminal',
    processId: 40312,
    ...overrides
  };
}

function mountWithCompanion(options?: {
  snapshot?: SessionSnapshot;
  sendCommand?: ReturnType<typeof vi.fn>;
  onSessionListener?: (listener: (event: SessionEvent) => void) => void;
  onSnapshotListener?: (listener: (snapshot: SessionSnapshot) => void) => void;
  onSelectionListener?: (listener: (sessionId: string) => void) => void;
}) {
  const sendCommand = options?.sendCommand ?? vi.fn();

  window.codexCompanion = {
    getSnapshot: vi.fn().mockResolvedValue(options?.snapshot ?? createEmptySnapshot()),
    subscribeSession: (listener) => {
      options?.onSessionListener?.(listener);
      return () => undefined;
    },
    subscribeSnapshot: (listener) => {
      options?.onSnapshotListener?.(listener);
      return () => undefined;
    },
    subscribeSelection: (listener) => {
      options?.onSelectionListener?.(listener);
      return () => undefined;
    },
    sendCommand
  };

  render(<App />);
  return { sendCommand };
}

describe('App shell', () => {
  test('启动后在没有快照前会显示连接中', async () => {
    resetStore();

    mountWithCompanion();
    await act(async () => undefined);

    fireEvent.click(screen.getByRole('button', { name: 'Codex 像素球' }));

    expect(screen.getByText('正在连接本地 Codex')).toBeInTheDocument();
    expect(screen.queryByText('等待连接本地 Codex')).not.toBeInTheDocument();
  });

  test('启动时会先读取主进程快照，避免错过初始连接状态', async () => {
    resetStore();

    const snapshot = buildSnapshot({
      type: 'session.started',
      sessionId: 'codex-local',
      source: 'internal',
      workspaceName: 'cccx',
      workspacePath: 'F:/04_develop/cccx',
      summary: '已连接本地 Codex',
      detail: '本地 Codex 连接已经建立。',
      timestamp: 1_712_222_222_000
    });

    mountWithCompanion({ snapshot });

    fireEvent.click(await screen.findByRole('button', { name: 'Codex 像素球' }));

    expect(await screen.findAllByText('已连接本地 Codex')).toHaveLength(2);
    expect(screen.queryByText('正在连接本地 Codex')).not.toBeInTheDocument();
  });

  test('收到外部会话快照时会切到外部终端视图', async () => {
    resetStore();

    let snapshotListener: ((snapshot: SessionSnapshot) => void) | undefined;
    mountWithCompanion({
      onSnapshotListener: (next) => {
        snapshotListener = next;
      }
    });

    await act(async () => undefined);

    act(() => {
      snapshotListener?.({
        sessions: {
          'external:40312': buildExternalSession()
        },
        primarySessionId: 'external:40312'
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Codex 像素球' }));

    expect(screen.getByRole('heading', { name: 'beta' })).toBeInTheDocument();
    expect(screen.getAllByText('外部终端会话')).toHaveLength(2);
    expect(screen.getByText('外部 Codex 正在工作')).toBeInTheDocument();
  });

  test('悬停桌宠时可以直接看到正在工作的内容', async () => {
    resetStore();

    let listener: ((event: SessionEvent) => void) | undefined;
    mountWithCompanion({
      onSessionListener: (next) => {
        listener = next;
      }
    });

    await act(async () => undefined);

    act(() => {
      emit(listener, {
        type: 'task.executing',
        sessionId: 'session-1',
        summary: '正在执行测试',
        detail: 'vitest --run'
      });
    });

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Codex 像素球' }));

    expect(screen.getByText('正在执行测试')).toBeInTheDocument();
    expect(screen.getByText('vitest --run')).toBeInTheDocument();
  });

  test('只有一个待确认会话时，点击桌宠会直接聚焦终端', async () => {
    resetStore();

    let listener: ((event: SessionEvent) => void) | undefined;
    const sendCommand = vi.fn();
    mountWithCompanion({
      sendCommand,
      onSessionListener: (next) => {
        listener = next;
      }
    });

    await act(async () => undefined);

    act(() => {
      emit(listener, {
        type: 'task.waiting_approval',
        sessionId: 'session-1',
        summary: '等待你在终端确认删除 dist',
        detail: 'rm -rf dist'
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Codex 像素球' }));

    expect(sendCommand).toHaveBeenCalledWith('focus-terminal', { sessionId: 'session-1' });
    expect(screen.queryByText('等待你在终端确认删除 dist')).not.toBeInTheDocument();
  });
});
