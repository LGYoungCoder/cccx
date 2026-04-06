import { describe, expect, test } from 'vitest';

import {
  buildApprovalResponse,
  buildInitializeRequest,
  buildThreadStartRequest,
  buildTurnStartRequest,
  mapServerNotificationToSessionEvent,
  mapServerRequestToSessionEvent
} from '../../electron/codex/app-server-protocol';

describe('codex app-server 协议辅助函数', () => {
  test('初始化请求会携带当前 app-server 需要的能力字段', () => {
    const request = buildInitializeRequest('1') as {
      method: string;
      params: {
        clientInfo: { name: string; title: string };
        capabilities: { experimentalApi: boolean; optOutNotificationMethods?: string[] };
      };
    };

    expect(request.method).toBe('initialize');
    expect(request.params.clientInfo.name).toBe('codex-desktop-companion');
    expect(request.params.clientInfo.title).toBe('Codex Pixel Companion');
    expect(request.params.capabilities.experimentalApi).toBe(true);
    expect(request.params.capabilities.optOutNotificationMethods).toEqual([]);
  });

  test('thread/start 与 turn/start 会补齐当前协议要求的字段', () => {
    const threadRequest = buildThreadStartRequest('2', 'F:/04_develop/cccx') as {
      method: string;
      params: {
        cwd: string;
        experimentalRawEvents: boolean;
        persistExtendedHistory: boolean;
      };
    };
    const turnRequest = buildTurnStartRequest('3', 'thread-1', '把 sqlite 改成 postgres') as {
      params: {
        threadId: string;
        input: Array<{ type: string; text: string; text_elements: unknown[] }>;
      };
    };

    expect(threadRequest.method).toBe('thread/start');
    expect(threadRequest.params.cwd).toBe('F:/04_develop/cccx');
    expect(threadRequest.params.experimentalRawEvents).toBe(false);
    expect(threadRequest.params.persistExtendedHistory).toBe(false);
    expect(turnRequest.params.threadId).toBe('thread-1');
    expect(turnRequest.params.input[0]).toMatchObject({
      type: 'text',
      text: '把 sqlite 改成 postgres',
      text_elements: []
    });
  });

  test('等待审批状态会映射为会话事件', () => {
    const event = mapServerNotificationToSessionEvent(
      {
        method: 'thread/status/changed',
        params: {
          threadId: 'thread-1',
          status: {
            type: 'active',
            activeFlags: ['waitingOnApproval']
          }
        }
      },
      {
        threadId: 'thread-1',
        workspaceName: 'cccx',
        workspacePath: 'F:/04_develop/cccx'
      }
    );

    expect(event?.type).toBe('task.waiting_approval');
    expect(event?.summary).toBe('等待你在终端确认');
  });

  test('命令执行条目会映射为执行中事件', () => {
    const event = mapServerNotificationToSessionEvent(
      {
        method: 'item/started',
        params: {
          threadId: 'thread-1',
          turnId: 'turn-1',
          item: {
            type: 'commandExecution',
            id: 'item-1',
            command: 'npm test',
            cwd: 'F:/04_develop/cccx',
            processId: null,
            source: 'agent',
            status: 'inProgress',
            commandActions: [],
            aggregatedOutput: null,
            exitCode: null,
            durationMs: null
          }
        }
      },
      {
        threadId: 'thread-1',
        workspaceName: 'cccx',
        workspacePath: 'F:/04_develop/cccx'
      }
    );

    expect(event?.type).toBe('task.executing');
    expect(event?.summary).toContain('npm test');
  });

  test('用户输入请求会映射为等待输入事件', () => {
    const event = mapServerRequestToSessionEvent(
      {
        method: 'item/tool/requestUserInput',
        id: 'req-1',
        params: {
          threadId: 'thread-1',
          turnId: 'turn-1',
          itemId: 'item-1',
          questions: [
            {
              id: 'q-1',
              header: '数据库',
              question: '你想把 sqlite 改成 postgres 吗？',
              isOther: false,
              isSecret: false,
              options: null
            }
          ]
        }
      },
      {
        threadId: 'thread-1',
        workspaceName: 'cccx',
        workspacePath: 'F:/04_develop/cccx'
      }
    );

    expect(event?.type).toBe('task.waiting_input');
    expect(event?.detail).toContain('sqlite');
  });

  test('权限请求会映射为可读审批文案', () => {
    const event = mapServerRequestToSessionEvent(
      {
        method: 'item/permissions/requestApproval',
        id: 'req-2',
        params: {
          threadId: 'thread-1',
          turnId: 'turn-1',
          itemId: 'item-2',
          reason: '需要联网下载依赖并写入构建目录',
          permissions: {
            network: {
              enabled: true
            },
            fileSystem: {
              read: ['F:/04_develop/cccx/package.json'],
              write: ['F:/04_develop/cccx/dist']
            }
          }
        }
      },
      {
        threadId: 'thread-1',
        workspaceName: 'cccx',
        workspacePath: 'F:/04_develop/cccx'
      }
    );

    expect(event?.type).toBe('task.waiting_approval');
    expect(event?.summary).toContain('授权');
    expect(event?.detail).toContain('需要联网');
    expect(event?.detail).toContain('写入 1 个路径');
  });

  test('通过权限审批时会按请求范围返回授权结果', () => {
    const approval = buildApprovalResponse(
      {
        id: 'req-2',
        method: 'item/permissions/requestApproval',
        params: {
          permissions: {
            network: {
              enabled: true
            },
            fileSystem: {
              read: ['F:/04_develop/cccx/package.json'],
              write: ['F:/04_develop/cccx/dist']
            }
          }
        }
      },
      true
    ) as {
      id: string;
      result: {
        permissions: {
          network?: { enabled: boolean | null };
          fileSystem?: { read: string[] | null; write: string[] | null };
        };
        scope: string;
      };
    };

    expect(approval).toEqual({
      id: 'req-2',
      result: {
        permissions: {
          network: {
            enabled: true
          },
          fileSystem: {
            read: ['F:/04_develop/cccx/package.json'],
            write: ['F:/04_develop/cccx/dist']
          }
        },
        scope: 'turn'
      }
    });
  });

  test('拒绝权限时不会返回任何授权结果', () => {
    const approval = buildApprovalResponse(
      {
        id: 'req-3',
        method: 'item/permissions/requestApproval',
        params: {
          permissions: {
            network: {
              enabled: true
            },
            fileSystem: {
              read: ['F:/04_develop/cccx/package.json'],
              write: ['F:/04_develop/cccx/dist']
            }
          }
        }
      },
      false
    ) as {
      id: string;
      result: {
        permissions: {
          network?: { enabled: boolean | null };
          fileSystem?: { read: string[] | null; write: string[] | null };
        };
        scope: string;
      };
    };

    expect(approval).toEqual({
      id: 'req-3',
      result: {
        permissions: {},
        scope: 'turn'
      }
    });
  });
});
