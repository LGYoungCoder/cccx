import { formatDuration, getSessionSourceLabel, getStatusLabel } from '../../lib/format';
import type { SessionStatus, SessionView } from '../../types/session';
import { StatusBadge } from '../shared/StatusBadge';

type PanelAction = {
  id: string;
  label: string;
};

const INTERNAL_ACTIONS: Record<SessionStatus, PanelAction[]> = {
  connecting: [{ id: 'open-terminal', label: '打开终端' }],
  offline: [{ id: 'open-terminal', label: '打开终端' }],
  idle: [{ id: 'open-terminal', label: '打开终端' }],
  analyzing: [
    { id: 'open-terminal', label: '打开终端' },
    { id: 'copy-detail', label: '复制详情' }
  ],
  editing: [
    { id: 'open-terminal', label: '打开终端' },
    { id: 'copy-detail', label: '复制详情' }
  ],
  executing: [
    { id: 'open-terminal', label: '打开终端' },
    { id: 'copy-detail', label: '复制详情' }
  ],
  waiting_approval: [
    { id: 'focus-terminal', label: '前往终端' },
    { id: 'copy-detail', label: '复制详情' }
  ],
  waiting_input: [
    { id: 'focus-terminal', label: '前往终端' },
    { id: 'copy-detail', label: '复制问题' }
  ],
  completed: [
    { id: 'open-workspace', label: '打开工作区' },
    { id: 'open-terminal', label: '打开终端' }
  ],
  failed: [
    { id: 'focus-terminal', label: '前往终端' },
    { id: 'copy-detail', label: '复制错误' }
  ]
};

const EXTERNAL_ACTIONS: Record<SessionStatus, PanelAction[]> = {
  connecting: [{ id: 'focus-terminal', label: '前往终端' }],
  offline: [{ id: 'focus-terminal', label: '前往终端' }],
  idle: [{ id: 'focus-terminal', label: '前往终端' }],
  analyzing: [
    { id: 'focus-terminal', label: '前往终端' },
    { id: 'copy-detail', label: '复制详情' }
  ],
  editing: [
    { id: 'focus-terminal', label: '前往终端' },
    { id: 'copy-detail', label: '复制详情' }
  ],
  executing: [
    { id: 'focus-terminal', label: '前往终端' },
    { id: 'copy-detail', label: '复制详情' }
  ],
  waiting_approval: [
    { id: 'focus-terminal', label: '前往终端' },
    { id: 'copy-detail', label: '复制详情' }
  ],
  waiting_input: [
    { id: 'focus-terminal', label: '前往终端' },
    { id: 'copy-detail', label: '复制问题' }
  ],
  completed: [
    { id: 'focus-terminal', label: '前往终端' },
    { id: 'copy-detail', label: '复制结果' }
  ],
  failed: [
    { id: 'focus-terminal', label: '前往终端' },
    { id: 'copy-detail', label: '复制错误' }
  ]
};

function getActions(session: SessionView): PanelAction[] {
  return session.source === 'external' ? EXTERNAL_ACTIONS[session.status] : INTERNAL_ACTIONS[session.status];
}

interface MicroPanelProps {
  session: SessionView;
  primarySession: SessionView;
  sessions: SessionView[];
  selectedSessionId: string;
  attentionCount?: number;
  externalSessionCount?: number;
  internalSessionCount?: number;
  onSelectSession?: (sessionId: string) => void;
  onAction?: (command: string, payload?: Record<string, unknown>) => void;
}

export function MicroPanel({
  session,
  primarySession,
  sessions,
  selectedSessionId,
  attentionCount = 0,
  externalSessionCount = 0,
  internalSessionCount = 0,
  onSelectSession,
  onAction
}: MicroPanelProps) {
  const recentEvents = session.recentEvents.slice(0, 3);
  const isInspectingPrimary = session.id === primarySession.id;
  const actions = getActions(session);
  const showSessionBreakdown =
    sessions.length > 1 && externalSessionCount > 0 && internalSessionCount > 0;

  return (
    <section className="micro-panel">
      <div className="panel-header">
        <div className="panel-heading">
          <p className="panel-title">{getSessionSourceLabel(session.source)}</p>
          <h2>{session.workspaceName}</h2>
        </div>
        <div className="panel-header-actions">
          <StatusBadge status={session.status} />
          <button
            type="button"
            className="panel-icon-button"
            aria-label="隐藏桌宠"
            onClick={() => onAction?.('hide-widget', { sessionId: session.id })}
          >
            隐藏
          </button>
          <button
            type="button"
            className="panel-icon-button is-danger"
            aria-label="退出桌宠"
            onClick={() => onAction?.('quit', { sessionId: session.id })}
          >
            退出
          </button>
        </div>
      </div>

      <div className="panel-source-meta">
        <span>{getSessionSourceLabel(session.source)}</span>
        {session.terminalTitle && <span>{session.terminalTitle}</span>}
        {typeof session.processId === 'number' && <span>PID {session.processId}</span>}
      </div>

      {attentionCount > 1 && <p className="panel-attention-summary">{attentionCount} 个会话正在等你处理</p>}

      {sessions.length > 1 && (
        <div className="panel-session-strip">
          <div className="session-strip-header">
            <p className="session-strip-title">{sessions.length} 个会话</p>
            <p className="session-strip-hint">点击即可切换当前查看对象</p>
          </div>
          {showSessionBreakdown && (
            <div className="panel-session-breakdown">
              <span>外部 {externalSessionCount} 个</span>
              <span>内部 {internalSessionCount} 个</span>
            </div>
          )}
          <div className="panel-focus-summary">
            <span>当前查看 {session.workspaceName}</span>
            <span>主会话 {primarySession.workspaceName}</span>
            {!isInspectingPrimary && <span className="focus-indicator">你正在查看非主会话</span>}
          </div>
          <div className="session-chip-row">
            {sessions.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`session-chip ${item.id === selectedSessionId ? 'is-selected' : ''}`}
                aria-label={`切换到 ${item.workspaceName}`}
                onClick={() => onSelectSession?.(item.id)}
              >
                <span className="session-chip-name">{item.workspaceName}</span>
                <span className="session-chip-status">
                  {getSessionSourceLabel(item.source)} · {getStatusLabel(item.status)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="panel-summary">
        <p className="summary-label">正在做什么</p>
        <p className="summary-text">{session.summary}</p>
        <p className="summary-detail">{session.detail || '暂时没有更多细节。'}</p>
        <p className="summary-duration">已持续 {formatDuration(session.updatedAt - session.startedAt)}</p>
      </div>

      <div className="panel-actions">
        {actions.map((action) => (
          <button
            key={action.id}
            type="button"
            aria-label={action.label}
            onClick={() => onAction?.(action.id, { sessionId: session.id })}
          >
            {action.label}
          </button>
        ))}
      </div>

      <div className="panel-events">
        <p className="events-title">最近动态</p>
        <ul>
          {recentEvents.map((event) => (
            <li key={event.id}>{event.summary}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
