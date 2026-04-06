import { describe, expect, test } from 'vitest';

import {
  createEmptySnapshot,
  listSessionsByPriority,
  pickPrimarySession,
  reduceSessionEvent
} from '../../electron/state/session-store';
import type { SessionEvent } from '../../src/types/session';

function createEvent(
  type: SessionEvent['type'],
  summary: string,
  overrides: Partial<SessionEvent> = {}
): SessionEvent {
  return {
    type,
    sessionId: 'session-1',
    workspaceName: 'cccx',
    workspacePath: 'F:/04_develop/cccx',
    summary,
    detail: '',
    timestamp: 1_712_222_222_000,
    ...overrides
  };
}

describe('session store reducer', () => {
  test('starts in idle state without sessions', () => {
    const snapshot = createEmptySnapshot();

    expect(snapshot.primarySessionId).toBeNull();
    expect(snapshot.sessions).toEqual({});
  });

  test('promotes waiting approval above running work', () => {
    const base = reduceSessionEvent(createEmptySnapshot(), createEvent('task.executing', '正在执行测试'));
    const next = reduceSessionEvent(
      base,
      createEvent('task.waiting_approval', '等待批准删除命令', {
        sessionId: 'session-2',
        workspaceName: 'agent'
      })
    );

    const primary = pickPrimarySession(next);

    expect(primary?.id).toBe('session-2');
    expect(primary?.status).toBe('waiting_approval');
  });

  test('lists sessions by priority then recency', () => {
    let snapshot = createEmptySnapshot();
    snapshot = reduceSessionEvent(
      snapshot,
      createEvent('task.executing', '运行测试', {
        sessionId: 'session-1',
        workspaceName: 'alpha',
        timestamp: 10
      })
    );
    snapshot = reduceSessionEvent(
      snapshot,
      createEvent('task.waiting_input', '等待输入数据库类型', {
        sessionId: 'session-2',
        workspaceName: 'beta',
        timestamp: 20
      })
    );
    snapshot = reduceSessionEvent(
      snapshot,
      createEvent('task.executing', '执行 lint', {
        sessionId: 'session-3',
        workspaceName: 'gamma',
        timestamp: 30
      })
    );

    expect(listSessionsByPriority(snapshot).map((session) => session.id)).toEqual([
      'session-2',
      'session-3',
      'session-1'
    ]);
  });

  test('stores recent events after completion', () => {
    const snapshot = reduceSessionEvent(createEmptySnapshot(), createEvent('task.completed', '任务完成'));

    const session = pickPrimarySession(snapshot);

    expect(session?.recentEvents[0]?.summary).toBe('任务完成');
    expect(session?.status).toBe('completed');
  });

  test('creates unique recent event ids when events share the same timestamp', () => {
    let snapshot = createEmptySnapshot();
    snapshot = reduceSessionEvent(
      snapshot,
      createEvent('task.executing', '正在执行测试', {
        sessionId: 'session-1',
        timestamp: 123
      })
    );
    snapshot = reduceSessionEvent(
      snapshot,
      createEvent('task.editing', '正在修改按钮', {
        sessionId: 'session-1',
        timestamp: 123
      })
    );

    const session = pickPrimarySession(snapshot);
    const ids = session?.recentEvents.map((event) => event.id) ?? [];

    expect(new Set(ids).size).toBe(ids.length);
  });
});
