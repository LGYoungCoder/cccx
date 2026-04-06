import path from 'node:path';

import type { SessionEvent } from '../../src/types/session.js';

type JsonRpcMessage = {
  id?: string | number;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: {
    code: number;
    message: string;
  };
};

type PermissionRequestProfile = {
  network?: { enabled?: boolean | null } | null;
  fileSystem?: {
    read?: string[] | null;
    write?: string[] | null;
  } | null;
};

export interface CodexThreadContext {
  threadId: string;
  workspaceName: string;
  workspacePath: string;
}

export function buildInitializeRequest(id: string): JsonRpcMessage {
  return {
    id,
    method: 'initialize',
    params: {
      clientInfo: {
        name: 'codex-desktop-companion',
        title: 'Codex Pixel Companion',
        version: '0.1.0'
      },
      capabilities: {
        experimentalApi: true,
        optOutNotificationMethods: []
      }
    }
  };
}

export function buildInitializedNotification(): JsonRpcMessage {
  return { method: 'initialized' };
}

export function buildThreadStartRequest(id: string, cwd: string): JsonRpcMessage {
  return {
    id,
    method: 'thread/start',
    params: {
      cwd,
      approvalPolicy: 'on-request',
      ephemeral: false,
      experimentalRawEvents: false,
      persistExtendedHistory: false
    }
  };
}

export function buildTurnStartRequest(id: string, threadId: string, prompt: string): JsonRpcMessage {
  return {
    id,
    method: 'turn/start',
    params: {
      threadId,
      input: [
        {
          type: 'text',
          text: prompt,
          text_elements: []
        }
      ],
      approvalPolicy: 'on-request'
    }
  };
}

function extractRequestedPermissions(params?: Record<string, unknown>): PermissionRequestProfile {
  const permissions = params?.permissions as PermissionRequestProfile | undefined;
  return permissions ?? {};
}

function buildPermissionsApprovalResult(
  request: { params?: Record<string, unknown> },
  approved: boolean
): { permissions: PermissionRequestProfile; scope: 'turn' } {
  if (!approved) {
    return {
      permissions: {},
      scope: 'turn'
    };
  }

  const requested = extractRequestedPermissions(request.params);

  return {
    permissions: {
      ...(requested.network ? { network: requested.network } : {}),
      ...(requested.fileSystem ? { fileSystem: requested.fileSystem } : {})
    },
    scope: 'turn'
  };
}

export function buildApprovalResponse(
  request: { method: string; id: string | number; params?: Record<string, unknown> },
  approved: boolean
): JsonRpcMessage {
  const decision = approved ? 'accept' : 'decline';

  switch (request.method) {
    case 'item/commandExecution/requestApproval':
    case 'item/fileChange/requestApproval':
      return { id: request.id, result: { decision } };
    case 'item/permissions/requestApproval':
      return {
        id: request.id,
        result: buildPermissionsApprovalResult(request, approved)
      };
    default:
      return { id: request.id, result: { decision: 'cancel' } };
  }
}

export function buildUserInputResponse(
  request: { id: string | number; params?: Record<string, unknown> },
  answer: string
): JsonRpcMessage {
  const questions = Array.isArray(request.params?.questions) ? request.params.questions : [];
  const firstQuestion = questions[0] as { id?: string } | undefined;
  const questionId = firstQuestion?.id ?? 'q-1';

  return {
    id: request.id,
    result: {
      answers: {
        [questionId]: {
          answers: [answer]
        }
      }
    }
  };
}

export function extractThreadContext(message: JsonRpcMessage): CodexThreadContext | null {
  if (message.method !== 'thread/started') {
    return null;
  }

  const thread = message.params?.thread as
    | { id: string; cwd: string; name?: string | null }
    | undefined;

  if (!thread) {
    return null;
  }

  const workspacePath = thread.cwd;
  return {
    threadId: thread.id,
    workspacePath,
    workspaceName: thread.name ?? (path.basename(workspacePath) || 'workspace')
  };
}

function describePermissionRequest(params?: Record<string, unknown>): string {
  const reason =
    typeof params?.reason === 'string' && params.reason.trim() ? params.reason.trim() : null;
  const permissions = extractRequestedPermissions(params);
  const details: string[] = [];

  if (permissions.network?.enabled) {
    details.push('需要联网');
  }

  const readCount = permissions.fileSystem?.read?.length ?? 0;
  if (readCount > 0) {
    details.push(`读取 ${readCount} 个路径`);
  }

  const writeCount = permissions.fileSystem?.write?.length ?? 0;
  if (writeCount > 0) {
    details.push(`写入 ${writeCount} 个路径`);
  }

  const permissionSummary = details.length > 0 ? details.join('，') : '需要额外权限';
  return reason ? `${reason}，${permissionSummary}` : permissionSummary;
}

export function mapServerNotificationToSessionEvent(
  message: JsonRpcMessage,
  context: CodexThreadContext
): SessionEvent | null {
  switch (message.method) {
    case 'thread/started':
      return {
        type: 'session.started',
        sessionId: context.threadId,
        workspaceName: context.workspaceName,
        workspacePath: context.workspacePath,
        summary: '已连接本地 Codex',
        detail: '本地 app-server 已连接，桌宠会继续监听这条本地会话。',
        timestamp: Date.now()
      };
    case 'thread/status/changed': {
      const status = message.params?.status as
        | { type: 'idle' | 'systemError' | 'notLoaded' | 'active'; activeFlags?: string[] }
        | undefined;
      if (!status) {
        return null;
      }

      if (status.type === 'idle') {
        return {
          type: 'session.idle',
          sessionId: context.threadId,
          workspaceName: context.workspaceName,
          workspacePath: context.workspacePath,
          summary: 'Codex 正在待命',
          detail: '当前没有正在运行的任务。',
          timestamp: Date.now()
        };
      }

      if (status.type === 'systemError') {
        return {
          type: 'task.failed',
          sessionId: context.threadId,
          workspaceName: context.workspaceName,
          workspacePath: context.workspacePath,
          summary: 'Codex 服务异常',
          detail: 'app-server 返回了系统级错误。',
          timestamp: Date.now()
        };
      }

      if (status.type === 'active' && status.activeFlags?.includes('waitingOnApproval')) {
        return {
          type: 'task.waiting_approval',
          sessionId: context.threadId,
          workspaceName: context.workspaceName,
          workspacePath: context.workspacePath,
          summary: '等待你在终端确认',
          detail: '请切到对应终端窗口完成确认，桌宠只负责提醒和聚焦。',
          timestamp: Date.now()
        };
      }

      if (status.type === 'active' && status.activeFlags?.includes('waitingOnUserInput')) {
        return {
          type: 'task.waiting_input',
          sessionId: context.threadId,
          workspaceName: context.workspaceName,
          workspacePath: context.workspacePath,
          summary: '等待你在终端输入',
          detail: '请切到对应终端窗口继续回答问题。',
          timestamp: Date.now()
        };
      }

      return {
        type: 'task.executing',
        sessionId: context.threadId,
        workspaceName: context.workspaceName,
        workspacePath: context.workspacePath,
        summary: 'Codex 正在工作',
        detail: '任务已经启动，正在处理当前请求。',
        timestamp: Date.now()
      };
    }
    case 'item/started':
    case 'item/completed': {
      const item = message.params?.item as
        | { type: string; command?: string; text?: string; phase?: string | null }
        | undefined;
      if (!item) {
        return null;
      }

      if (item.type === 'commandExecution') {
        return {
          type: 'task.executing',
          sessionId: context.threadId,
          workspaceName: context.workspaceName,
          workspacePath: context.workspacePath,
          summary: `正在执行 ${item.command ?? '命令'}`,
          detail: 'Codex 正在终端里运行命令。',
          timestamp: Date.now()
        };
      }

      if (item.type === 'fileChange') {
        return {
          type: 'task.editing',
          sessionId: context.threadId,
          workspaceName: context.workspaceName,
          workspacePath: context.workspacePath,
          summary: '正在修改文件',
          detail: 'Codex 正在写入或调整项目文件。',
          timestamp: Date.now()
        };
      }

      if (item.type === 'reasoning' || item.type === 'plan') {
        return {
          type: 'task.analyzing',
          sessionId: context.threadId,
          workspaceName: context.workspaceName,
          workspacePath: context.workspacePath,
          summary: '正在分析任务',
          detail: 'Codex 正在梳理方案和执行步骤。',
          timestamp: Date.now()
        };
      }

      if (
        item.type === 'agentMessage' &&
        message.method === 'item/completed' &&
        item.phase === 'final_answer'
      ) {
        return {
          type: 'task.completed',
          sessionId: context.threadId,
          workspaceName: context.workspaceName,
          workspacePath: context.workspacePath,
          summary: item.text?.slice(0, 80) || '任务已完成',
          detail: 'Codex 已输出最终结果。',
          timestamp: Date.now()
        };
      }

      return null;
    }
    case 'turn/completed': {
      const turn = message.params?.turn as
        | { status?: string; error?: { message?: string } | null }
        | undefined;
      if (!turn) {
        return null;
      }

      if (turn.status === 'failed') {
        return {
          type: 'task.failed',
          sessionId: context.threadId,
          workspaceName: context.workspaceName,
          workspacePath: context.workspacePath,
          summary: '任务执行失败',
          detail: turn.error?.message ?? 'Codex 没能完成这次任务。',
          timestamp: Date.now()
        };
      }

      return {
        type: 'task.completed',
        sessionId: context.threadId,
        workspaceName: context.workspaceName,
        workspacePath: context.workspacePath,
        summary: '任务已完成',
        detail: 'Codex 已完成这一轮任务。',
        timestamp: Date.now()
      };
    }
    default:
      return null;
  }
}

export function mapServerRequestToSessionEvent(
  message: JsonRpcMessage,
  context: CodexThreadContext
): SessionEvent | null {
  switch (message.method) {
    case 'item/commandExecution/requestApproval':
    case 'item/fileChange/requestApproval':
      return {
        type: 'task.waiting_approval',
        sessionId: context.threadId,
        workspaceName: context.workspaceName,
        workspacePath: context.workspacePath,
        summary: '等待你在终端确认',
        detail: String(message.params?.command ?? message.params?.reason ?? 'Codex 请求执行受限操作。'),
        timestamp: Date.now()
      };
    case 'item/permissions/requestApproval':
      return {
        type: 'task.waiting_approval',
        sessionId: context.threadId,
        workspaceName: context.workspaceName,
        workspacePath: context.workspacePath,
        summary: '等待你授权权限',
        detail: describePermissionRequest(message.params),
        timestamp: Date.now()
      };
    case 'item/tool/requestUserInput': {
      const firstQuestion = Array.isArray(message.params?.questions)
        ? (message.params?.questions[0] as { question?: string } | undefined)
        : undefined;

      return {
        type: 'task.waiting_input',
        sessionId: context.threadId,
        workspaceName: context.workspaceName,
        workspacePath: context.workspacePath,
        summary: '等待你在终端输入',
        detail: firstQuestion?.question ?? 'Codex 需要你提供额外信息。',
        timestamp: Date.now()
      };
    }
    default:
      return null;
  }
}
