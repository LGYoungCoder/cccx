import { ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import path from 'node:path';

import type { SessionEvent } from '../../src/types/session.js';
import { debugLog } from '../debug-log.js';
import {
  buildApprovalResponse,
  buildInitializeRequest,
  buildInitializedNotification,
  buildThreadStartRequest,
  buildTurnStartRequest,
  buildUserInputResponse,
  extractThreadContext,
  mapServerNotificationToSessionEvent,
  mapServerRequestToSessionEvent,
  type CodexThreadContext
} from './app-server-protocol.js';

type PendingRequest = {
  id: string | number;
  method: string;
  params?: Record<string, unknown>;
};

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

interface CodexAppServerClientOptions {
  cwd: string;
  onSessionEvent: (event: SessionEvent) => void;
}

const REQUEST_TIMEOUT_MS = 15_000;

export function getCodexAppServerSpawnConfig(platform: NodeJS.Platform = process.platform): {
  command: string;
  args: string[];
} {
  if (platform === 'win32') {
    return {
      command: 'cmd.exe',
      args: ['/d', '/c', 'codex.cmd', 'app-server']
    };
  }

  return {
    command: 'codex',
    args: ['app-server']
  };
}

export class CodexAppServerClient {
  private readonly cwd: string;
  private readonly onSessionEvent: (event: SessionEvent) => void;
  private process: ChildProcessWithoutNullStreams | null = null;
  private nextId = 1;
  private buffer = '';
  private requestResolvers = new Map<
    string | number,
    {
      resolve: (value: unknown) => void;
      reject: (error: Error) => void;
      timer: NodeJS.Timeout;
      method?: string;
    }
  >();
  private context: CodexThreadContext | null = null;
  private pendingRequest: PendingRequest | null = null;
  private initializing = false;
  private ensureThreadPromise: Promise<CodexThreadContext> | null = null;
  private stopping = false;
  private lastDiagnostic: string | null = null;

  constructor(options: CodexAppServerClientOptions) {
    this.cwd = options.cwd;
    this.onSessionEvent = options.onSessionEvent;
  }

  async start(): Promise<void> {
    if (this.process || this.initializing) {
      return;
    }

    this.initializing = true;
    this.stopping = false;
    this.lastDiagnostic = null;
    const spawnConfig = getCodexAppServerSpawnConfig();
    debugLog('app-server', 'start:spawnConfig', spawnConfig);

    try {
      this.process = spawn(spawnConfig.command, spawnConfig.args, {
        cwd: this.cwd,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true
      });
      debugLog('app-server', 'start:spawned', { cwd: this.cwd });

      this.process.stdout.setEncoding('utf8');
      this.process.stderr.setEncoding('utf8');
      this.process.stdout.on('data', (chunk) => this.handleStdout(chunk));
      this.process.stderr.on('data', (chunk) => this.handleStderr(chunk));
      this.process.on('exit', (code, signal) => {
        debugLog('app-server', 'process:exit', { code, signal, lastDiagnostic: this.lastDiagnostic });
        const detail =
          this.lastDiagnostic ??
          (signal
            ? `app-server 意外退出，signal=${signal}`
            : `app-server 意外退出，code=${code ?? 'unknown'}`);

        this.rejectAllPending(new Error(detail));
        this.process = null;
        this.initializing = false;
        this.ensureThreadPromise = null;

        if (this.stopping) {
          this.context = null;
          this.pendingRequest = null;
          return;
        }

        this.onSessionEvent({
          type: 'task.failed',
          sessionId: this.context?.threadId ?? 'codex-local',
          workspaceName: this.context?.workspaceName ?? (path.basename(this.cwd) || 'workspace'),
          workspacePath: this.context?.workspacePath ?? this.cwd,
          summary: '本地 Codex 连接已断开',
          detail,
          timestamp: Date.now()
        });

        this.context = null;
        this.pendingRequest = null;
      });
      this.process.on('error', (error) => {
        debugLog('app-server', 'process:error', {
          message: error instanceof Error ? error.message : String(error)
        });
        this.rejectAllPending(error instanceof Error ? error : new Error(String(error)));
      });

      debugLog('app-server', 'request:initialize:begin');
      await this.request(buildInitializeRequest(String(this.nextRequestId())));
      debugLog('app-server', 'request:initialize:resolved');

      this.write(buildInitializedNotification());
      debugLog('app-server', 'notify:initialized:sent');

      debugLog('app-server', 'request:thread/start:begin');
      const context = await this.ensureThread();
      debugLog('app-server', 'request:thread/start:resolved', context);
      this.emitConnected(context);
    } catch (error) {
      debugLog('app-server', 'start:failed', {
        message: error instanceof Error ? error.message : String(error)
      });
      this.stop();
      this.emitStartupFailure(error);
      throw error;
    } finally {
      this.initializing = false;
    }
  }

  async sendPrompt(prompt: string): Promise<void> {
    await this.start();
    const context = await this.ensureThread();
    await this.request(buildTurnStartRequest(String(this.nextRequestId()), context.threadId, prompt));
  }

  async approvePending(approved: boolean): Promise<void> {
    if (!this.pendingRequest) {
      return;
    }

    this.write(buildApprovalResponse(this.pendingRequest, approved));
    this.pendingRequest = null;
  }

  async answerPendingInput(answer: string): Promise<boolean> {
    if (!this.pendingRequest || this.pendingRequest.method !== 'item/tool/requestUserInput') {
      return false;
    }

    this.write(buildUserInputResponse(this.pendingRequest, answer));
    this.pendingRequest = null;
    return true;
  }

  stop(): void {
    this.stopping = true;
    this.rejectAllPending(new Error('本地 Codex 已停止'));
    this.pendingRequest = null;
    this.ensureThreadPromise = null;
    this.process?.kill();
    this.process = null;
  }

  private emitStartupFailure(error: unknown): void {
    const workspaceName = path.basename(this.cwd) || 'workspace';
    const detail = error instanceof Error ? error.message : String(error);
    this.onSessionEvent({
      type: 'task.failed',
      sessionId: this.context?.threadId ?? 'codex-local',
      workspaceName,
      workspacePath: this.cwd,
      summary: '连接本地 Codex 失败',
      detail,
      timestamp: Date.now()
    });
  }

  private emitConnected(context: CodexThreadContext): void {
    debugLog('app-server', 'emitConnected', context);
    this.onSessionEvent({
      type: 'session.started',
      sessionId: context.threadId,
      workspaceName: context.workspaceName,
      workspacePath: context.workspacePath,
      summary: '已连接本地 Codex',
      detail: '本地 Codex 连接已经建立。',
      timestamp: Date.now()
    });
  }

  private rejectAllPending(error: Error): void {
    for (const [id, pending] of this.requestResolvers) {
      clearTimeout(pending.timer);
      pending.reject(error);
      this.requestResolvers.delete(id);
    }
  }

  private async ensureThread(): Promise<CodexThreadContext> {
    if (this.context) {
      return this.context;
    }

    if (!this.ensureThreadPromise) {
      this.ensureThreadPromise = this.request(
        buildThreadStartRequest(String(this.nextRequestId()), this.cwd)
      ).then((result) => {
        const thread = (result as { thread?: { id: string; cwd: string; name?: string | null } }).thread;
        if (!thread) {
          throw new Error('thread/start 没有返回线程信息');
        }

        const context: CodexThreadContext = {
          threadId: thread.id,
          workspacePath: thread.cwd,
          workspaceName: thread.name ?? (path.basename(thread.cwd) || 'workspace')
        };
        this.context = context;
        return context;
      });
    }

    return this.ensureThreadPromise;
  }

  private nextRequestId(): number {
    const id = this.nextId;
    this.nextId += 1;
    return id;
  }

  private request(message: JsonRpcMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (message.id === undefined) {
        reject(new Error('请求缺少 id'));
        return;
      }

      const timer = setTimeout(() => {
        debugLog('app-server', 'request:timeout', {
          id: message.id,
          method: message.method
        });
        this.requestResolvers.delete(message.id as string | number);
        reject(new Error(`Codex 请求超时：${message.method ?? 'unknown'}`));
      }, REQUEST_TIMEOUT_MS);

      this.requestResolvers.set(message.id, { resolve, reject, timer, method: message.method });
      this.write(message);
    });
  }

  private write(message: JsonRpcMessage): void {
    if (!this.process) {
      throw new Error('Codex app-server 尚未启动');
    }

    debugLog('app-server', 'write', { id: message.id, method: message.method });
    this.process.stdin.write(`${JSON.stringify(message)}\n`);
  }

  private handleStdout(chunk: string): void {
    this.buffer += chunk;
    let newlineIndex = this.buffer.indexOf('\n');

    while (newlineIndex >= 0) {
      const line = this.buffer.slice(0, newlineIndex).trim();
      this.buffer = this.buffer.slice(newlineIndex + 1);
      if (line) {
        try {
          this.handleMessage(JSON.parse(line) as JsonRpcMessage);
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          debugLog('app-server', 'stdout:parseError', { detail, line });
          this.lastDiagnostic = `app-server 响应解析失败：${detail}`;
        }
      }
      newlineIndex = this.buffer.indexOf('\n');
    }
  }

  private handleMessage(message: JsonRpcMessage): void {
    debugLog('app-server', 'read', { id: message.id, method: message.method });

    if (message.id !== undefined && (message.result !== undefined || message.error)) {
      const pending = this.requestResolvers.get(message.id);
      if (pending) {
        this.requestResolvers.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) {
          debugLog('app-server', 'response:error', {
            id: message.id,
            method: pending.method,
            message: message.error.message
          });
          pending.reject(new Error(message.error.message));
        } else {
          debugLog('app-server', 'response:resolved', {
            id: message.id,
            method: pending.method
          });
          pending.resolve(message.result);
        }
      }
      return;
    }

    const newContext = extractThreadContext(message);
    if (newContext) {
      debugLog('app-server', 'context:from-notification', newContext);
      this.context = newContext;
    }

    if (message.method && message.id !== undefined) {
      this.pendingRequest = {
        id: message.id,
        method: message.method,
        params: message.params
      };

      if (this.context) {
        const event = mapServerRequestToSessionEvent(message, this.context);
        if (event) {
          this.onSessionEvent(event);
        }
      }
      return;
    }

    if (message.method && this.context) {
      const event = mapServerNotificationToSessionEvent(message, this.context);
      if (event) {
        this.onSessionEvent(event);
      }
    }
  }

  private handleStderr(chunk: string): void {
    const text = chunk.trim();
    if (!text) {
      return;
    }

    debugLog('app-server', 'stderr', text.slice(0, 240));
    this.lastDiagnostic = text.slice(0, 240);
  }
}
