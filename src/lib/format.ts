import type { SessionSource, SessionStatus } from '../types/session.js';

const STATUS_LABELS: Record<SessionStatus, string> = {
  connecting: '连接中',
  offline: '离线',
  idle: '待命',
  analyzing: '思考中',
  editing: '改代码',
  executing: '跑命令',
  waiting_approval: '等确认',
  waiting_input: '等输入',
  completed: '已完成',
  failed: '出错'
};

const ACTION_LABELS: Record<SessionStatus, string> = {
  connecting: '正在连接本地 Codex',
  offline: '暂未连接',
  idle: '守候中',
  analyzing: '分析任务',
  editing: '修改文件',
  executing: '执行命令',
  waiting_approval: '等待终端确认',
  waiting_input: '等待终端输入',
  completed: '已经完成',
  failed: '需要处理'
};

const SOURCE_LABELS: Record<SessionSource, string> = {
  internal: '内部桌宠会话',
  external: '外部终端会话'
};

export function formatDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');

  return `${minutes}:${seconds}`;
}

export function getStatusLabel(status: SessionStatus): string {
  return STATUS_LABELS[status];
}

export function getActionLabel(status: SessionStatus): string {
  return ACTION_LABELS[status];
}

export function getSessionSourceLabel(source: SessionSource): string {
  return SOURCE_LABELS[source];
}
