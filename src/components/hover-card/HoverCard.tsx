import { formatDuration } from '../../lib/format';
import type { SessionView } from '../../types/session';
import { StatusBadge } from '../shared/StatusBadge';

type HoverAction = {
  id: string;
  label: string;
};

const ACTIONS: HoverAction[] = [
  { id: 'view-details', label: '查看详情' },
  { id: 'open-terminal', label: '打开终端' },
  { id: 'mute', label: '暂停提醒' }
];

interface HoverCardProps {
  session: SessionView;
  onAction?: (command: string) => void;
}

export function HoverCard({ session, onAction }: HoverCardProps) {
  const recentEvents = session.recentEvents
    .filter((event) => event.summary !== session.summary)
    .slice(0, 2);

  return (
    <div className={`hover-card hover-card-${session.status}`}>
      <div className="hover-card-header">
        <div>
          <p className="hover-card-kicker">Codex 正在工作</p>
          <strong>{session.workspaceName}</strong>
        </div>
        <StatusBadge status={session.status} />
      </div>

      <div className="hover-card-body">
        <p className="hover-card-summary">{session.summary}</p>
        <p className="hover-card-detail">{session.detail || '等待下一步处理'}</p>
      </div>

      <div className="hover-card-meta">
        <p className="hover-card-duration">耗时：{formatDuration(session.updatedAt - session.startedAt)}</p>
        {recentEvents.map((event) => (
          <span key={event.id} className="hover-card-event">
            {event.summary}
          </span>
        ))}
      </div>

      <div className="hover-card-actions">
        {ACTIONS.map((action) => (
          <button
            key={action.id}
            type="button"
            onClick={() => onAction?.(action.id)}
          >
            {action.label}
          </button>
        ))}
      </div>
    </div>
  );
}
