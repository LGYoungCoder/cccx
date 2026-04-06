import { describe, expect, test } from 'vitest';

import { buildTrayMenuModel } from '../../electron/tray/create-tray';
import type { SessionView } from '../../src/types/session';

const waitingApprovalSession: SessionView = {
  id: 'session-1',
  source: 'internal',
  workspaceName: 'cccx',
  workspacePath: 'F:/04_develop/cccx',
  status: 'waiting_approval',
  summary: '等待确认运行构建脚本',
  detail: '',
  startedAt: 1_712_222_222_000,
  updatedAt: 1_712_222_222_000,
  recentEvents: []
};

const executingSession: SessionView = {
  id: 'session-2',
  source: 'external',
  workspaceName: 'beta',
  workspacePath: '',
  status: 'executing',
  summary: '正在跑测试',
  detail: '',
  startedAt: 1_712_222_333_000,
  updatedAt: 1_712_222_333_000,
  recentEvents: []
};

describe('tray menu model', () => {
  test('没有会话时标题会显示连接中，而不是未连接', () => {
    const model = buildTrayMenuModel(null, []);

    expect(model.title).toBe('Codex · 正在连接');
  });

  test('等待确认状态只提供终端跳转，不暴露审批按钮', () => {
    const model = buildTrayMenuModel(waitingApprovalSession, [waitingApprovalSession]);

    expect(model.title).toContain('等确认');
    expect(model.items.map((item) => item.id)).toContain('focus-terminal');
    expect(model.items.map((item) => item.id)).not.toContain('approve');
    expect(model.items.map((item) => item.id)).not.toContain('reject');
  });

  test('多会话时会显示数量与会话查看入口', () => {
    const model = buildTrayMenuModel(waitingApprovalSession, [waitingApprovalSession, executingSession]);

    expect(model.title).toContain('2 个会话');
    expect(model.items.map((item) => item.id)).toContain('session-count');
    expect(model.items.map((item) => item.id)).toContain('inspect-session');
    expect(model.items.find((item) => item.id === 'inspect-session')?.payload).toEqual({
      sessionId: 'session-1'
    });
  });

  test('始终保留隐藏和退出入口', () => {
    const model = buildTrayMenuModel(waitingApprovalSession, [waitingApprovalSession]);

    expect(model.items.map((item) => item.id)).toContain('hide-widget');
    expect(model.items.map((item) => item.id)).toContain('quit');
  });
});
