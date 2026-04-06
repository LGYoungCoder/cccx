import type { SessionEvent, SessionSnapshot, SessionStatus, SessionView } from '../../src/types/session.js';

const EVENT_STATUS_MAP: Record<SessionEvent['type'], SessionStatus> = {
  'session.started': 'idle',
  'session.idle': 'idle',
  'task.analyzing': 'analyzing',
  'task.editing': 'editing',
  'task.executing': 'executing',
  'task.waiting_approval': 'waiting_approval',
  'task.waiting_input': 'waiting_input',
  'task.completed': 'completed',
  'task.failed': 'failed'
};

const STATUS_PRIORITY: Record<SessionStatus, number> = {
  connecting: 0,
  offline: 0,
  idle: 1,
  analyzing: 2,
  editing: 3,
  executing: 4,
  failed: 5,
  waiting_input: 6,
  waiting_approval: 7,
  completed: 2
};

export function createEmptySnapshot(): SessionSnapshot {
  return {
    sessions: {},
    primarySessionId: null
  };
}

function createSession(event: SessionEvent): SessionView {
  return {
    id: event.sessionId,
    source: event.source ?? 'internal',
    workspaceName: event.workspaceName,
    workspacePath: event.workspacePath,
    status: EVENT_STATUS_MAP[event.type],
    summary: event.summary,
    detail: event.detail,
    startedAt: event.timestamp,
    updatedAt: event.timestamp,
    recentEvents: []
  };
}

export function listSessionsByPriority(snapshot: SessionSnapshot): SessionView[] {
  return Object.values(snapshot.sessions).sort((left, right) => {
    const priorityGap = STATUS_PRIORITY[right.status] - STATUS_PRIORITY[left.status];
    if (priorityGap !== 0) {
      return priorityGap;
    }

    return right.updatedAt - left.updatedAt;
  });
}

export function reduceSessionEvent(snapshot: SessionSnapshot, event: SessionEvent): SessionSnapshot {
  const current = snapshot.sessions[event.sessionId] ?? createSession(event);
  const nextSession: SessionView = {
    ...current,
    source: event.source ?? current.source,
    workspaceName: event.workspaceName,
    workspacePath: event.workspacePath,
    status: EVENT_STATUS_MAP[event.type],
    summary: event.summary,
    detail: event.detail,
    updatedAt: event.timestamp,
    recentEvents: [
      {
        id: `${event.sessionId}-${event.timestamp}-${event.type}-${current.recentEvents.length}`,
        summary: event.summary,
        timestamp: event.timestamp
      },
      ...current.recentEvents
    ].slice(0, 5)
  };

  return rebuildSnapshot({
    ...snapshot.sessions,
    [event.sessionId]: nextSession
  });
}

export function rebuildSnapshot(sessions: Record<string, SessionView>): SessionSnapshot {
  const nextSnapshot = {
    sessions,
    primarySessionId: null
  };
  const entries = listSessionsByPriority(nextSnapshot);

  return {
    sessions,
    primarySessionId: entries[0]?.id ?? null
  };
}

export function mergeSessionSnapshots(
  internalSnapshot: SessionSnapshot,
  externalSessions: SessionView[] = []
): SessionSnapshot {
  const sessions = {
    ...internalSnapshot.sessions
  };

  for (const session of externalSessions) {
    sessions[session.id] = session;
  }

  return rebuildSnapshot(sessions);
}

export function pickPrimarySession(snapshot: SessionSnapshot): SessionView | null {
  if (!snapshot.primarySessionId) {
    return null;
  }

  return snapshot.sessions[snapshot.primarySessionId] ?? null;
}
