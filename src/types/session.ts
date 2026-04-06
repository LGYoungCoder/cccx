export type SessionSource = 'internal' | 'external';

export type SessionStatus =
  | 'connecting'
  | 'offline'
  | 'idle'
  | 'analyzing'
  | 'editing'
  | 'executing'
  | 'waiting_approval'
  | 'waiting_input'
  | 'completed'
  | 'failed';

export type SessionEventType =
  | 'session.started'
  | 'session.idle'
  | 'task.analyzing'
  | 'task.editing'
  | 'task.executing'
  | 'task.waiting_approval'
  | 'task.waiting_input'
  | 'task.completed'
  | 'task.failed';

export interface SessionEvent {
  type: SessionEventType;
  sessionId: string;
  source?: SessionSource;
  workspaceName: string;
  workspacePath: string;
  summary: string;
  detail: string;
  timestamp: number;
}

export interface SessionRecentEvent {
  id: string;
  summary: string;
  timestamp: number;
}

export interface SessionView {
  id: string;
  source: SessionSource;
  workspaceName: string;
  workspacePath: string;
  status: SessionStatus;
  summary: string;
  detail: string;
  startedAt: number;
  updatedAt: number;
  recentEvents: SessionRecentEvent[];
  terminalWindowId?: string;
  terminalTitle?: string;
  terminalProcessName?: string;
  processId?: number;
  activityAt?: number;
  cpuTotalSeconds?: number;
}

export interface SessionSnapshot {
  sessions: Record<string, SessionView>;
  primarySessionId: string | null;
}

export interface TrayMenuAction {
  id: string;
  label: string;
  enabled?: boolean;
  payload?: Record<string, unknown>;
}

export interface TrayMenuModel {
  title: string;
  items: TrayMenuAction[];
}
