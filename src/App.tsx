import { useEffect, useState } from 'react';

import { MicroPanel } from './components/micro-panel/MicroPanel';
import { PetWidget } from './components/pet/PetWidget';
import { useSessionStore } from './state/session-store';
import type { SessionEvent, SessionSnapshot, SessionView } from './types/session';

function createFallbackSession(): SessionView {
  const now = Date.now();

  return {
    id: 'connecting',
    source: 'internal',
    workspaceName: 'Codex',
    workspacePath: '',
    status: 'connecting',
    summary: '正在连接本地 Codex',
    detail: '桌宠会自动接入当前项目里的本地 Codex，连上后会立刻刷新工作状态。',
    startedAt: now,
    updatedAt: now,
    recentEvents: []
  };
}

function isAttentionStatus(session: SessionView | null): boolean {
  return session?.status === 'waiting_approval' || session?.status === 'waiting_input';
}

export function App() {
  const sessions = useSessionStore((state) => state.sessions);
  const primarySession = useSessionStore((state) => state.primarySession);
  const inspectedSession = useSessionStore((state) => state.inspectedSession);
  const selectedSessionId = useSessionStore((state) => state.selectedSessionId);
  const selectSession = useSessionStore((state) => state.selectSession);
  const applyEvent = useSessionStore((state) => state.applyEvent);
  const hydrateSnapshot = useSessionStore((state) => state.hydrateSnapshot);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [isHovering, setIsHovering] = useState(false);

  useEffect(() => {
    let active = true;

    window.codexCompanion
      ?.getSnapshot()
      .then((currentSnapshot) => {
        if (!active) {
          return;
        }

        hydrateSnapshot(currentSnapshot as SessionSnapshot);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [hydrateSnapshot]);

  useEffect(() => {
    if (!window.codexCompanion) {
      return undefined;
    }

    return window.codexCompanion.subscribeSnapshot((nextSnapshot) => {
      hydrateSnapshot(nextSnapshot as SessionSnapshot);
    });
  }, [hydrateSnapshot]);

  useEffect(() => {
    if (!window.codexCompanion) {
      return undefined;
    }

    return window.codexCompanion.subscribeSession((event) => {
      applyEvent(event as SessionEvent);
    });
  }, [applyEvent]);

  useEffect(() => {
    if (!window.codexCompanion) {
      return undefined;
    }

    return window.codexCompanion.subscribeSelection((sessionId) => {
      selectSession(sessionId);
      setIsPanelOpen(true);
    });
  }, [selectSession]);

  const petSession = primarySession ?? createFallbackSession();
  const panelSession = inspectedSession ?? petSession;
  const visibleSessions = sessions.length > 0 ? sessions : [petSession];
  const sessionCount = Math.max(visibleSessions.length, 1);
  const externalSessionCount = visibleSessions.filter((session) => session.source === 'external').length;
  const internalSessionCount = visibleSessions.filter((session) => session.source === 'internal').length;
  const attentionSessions = visibleSessions.filter((session) => isAttentionStatus(session));

  const handleCommand = (command: string, payload?: Record<string, unknown>) => {
    window.codexCompanion?.sendCommand(command, {
      sessionId: panelSession.id,
      ...payload
    });
  };

  const handlePetInteraction = () => {
    if (isAttentionStatus(petSession)) {
      if (attentionSessions.length <= 1) {
        handleCommand('focus-terminal', { sessionId: petSession.id });
        return;
      }

      setIsPanelOpen(true);
      return;
    }

    setIsPanelOpen((current) => !current);
  };

  return (
    <main className="app-shell">
      <div className="widget-stack">
        {isPanelOpen && (
          <MicroPanel
            session={panelSession}
            primarySession={petSession}
            sessions={visibleSessions}
            selectedSessionId={selectedSessionId ?? panelSession.id}
            attentionCount={attentionSessions.length}
            externalSessionCount={externalSessionCount}
            internalSessionCount={internalSessionCount}
            onSelectSession={selectSession}
            onAction={handleCommand}
          />
        )}
        <PetWidget
          session={petSession}
          sessionCount={sessionCount}
          externalSessionCount={externalSessionCount}
          internalSessionCount={internalSessionCount}
          isPanelOpen={isPanelOpen}
          isHovering={isHovering}
          onTogglePanel={handlePetInteraction}
          onHoverStart={() => setIsHovering(true)}
          onHoverEnd={() => setIsHovering(false)}
        />
      </div>
    </main>
  );
}
