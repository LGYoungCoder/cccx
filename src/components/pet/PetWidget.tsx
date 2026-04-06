import { getActionLabel, getSessionSourceLabel, getStatusLabel } from '../../lib/format';
import type { SessionView } from '../../types/session';
import { PetSprite } from './PetSprite';

interface PetWidgetProps {
  session: SessionView;
  sessionCount?: number;
  externalSessionCount?: number;
  internalSessionCount?: number;
  isPanelOpen: boolean;
  isHovering: boolean;
  onTogglePanel: () => void;
  onHoverStart?: () => void;
  onHoverEnd?: () => void;
}

export function PetWidget(props: PetWidgetProps) {
  const {
    session,
    sessionCount = 1,
    externalSessionCount = 0,
    internalSessionCount = 0,
    isPanelOpen,
    isHovering,
    onTogglePanel,
    onHoverStart,
    onHoverEnd
  } = props;

  const latestEvent = session.recentEvents[0]?.summary ?? null;
  const detailText = session.detail || session.summary;
  const showPreview = isHovering && !isPanelOpen;
  const badgeCount = externalSessionCount > 0 ? externalSessionCount : sessionCount;
  const showSessionBreakdown = externalSessionCount > 0 && sessionCount > externalSessionCount;

  return (
    <button
      type="button"
      className={`pet-widget pet-${session.status} ${isPanelOpen ? 'panel-open' : ''} ${
        isHovering ? 'is-hovering' : ''
      }`}
      aria-label="Codex 像素球"
      onClick={onTogglePanel}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
    >
      {showPreview && (
        <div className="pet-preview" data-testid="pet-preview">
          <p className="pet-preview-kicker">
            {getStatusLabel(session.status)} · {getActionLabel(session.status)}
          </p>
          <p className="pet-preview-source">{getSessionSourceLabel(session.source)}</p>
          <p className="pet-preview-summary">{session.summary}</p>
          <p className="pet-preview-detail">{detailText}</p>
          {session.terminalTitle && <p className="pet-preview-recent">窗口：{session.terminalTitle}</p>}
          {showSessionBreakdown && (
            <p className="pet-preview-recent">外部 Codex {externalSessionCount} 个，总会话 {sessionCount} 个</p>
          )}
          {!showSessionBreakdown && sessionCount > 1 && (
            <p className="pet-preview-recent">还有 {sessionCount - 1} 个会话正在排队。</p>
          )}
          {showSessionBreakdown && internalSessionCount > 0 && (
            <p className="pet-preview-recent">其中内部桌宠会话 {internalSessionCount} 个</p>
          )}
          {latestEvent && <p className="pet-preview-recent">最近动态：{latestEvent}</p>}
        </div>
      )}

      <div className="pet-widget-inner">
        <div className="pet-sprite-shell" aria-hidden="true">
          <div className="pet-sprite-aura" />
          <PetSprite status={session.status} />
          {badgeCount > 1 && <span className="pet-session-badge">{badgeCount}</span>}
        </div>
      </div>
    </button>
  );
}
