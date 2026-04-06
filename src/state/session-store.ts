import { create } from 'zustand';

import {
  createEmptySnapshot,
  listSessionsByPriority,
  pickPrimarySession,
  reduceSessionEvent
} from '../../electron/state/session-store';
import type { SessionEvent, SessionSnapshot, SessionView } from '../types/session';

interface SessionStore {
  snapshot: SessionSnapshot;
  sessions: SessionView[];
  primarySession: SessionView | null;
  inspectedSession: SessionView | null;
  selectedSessionId: string | null;
  applyEvent: (event: SessionEvent) => void;
  hydrateSnapshot: (snapshot: SessionSnapshot) => void;
  selectSession: (sessionId: string) => void;
}

function deriveViewState(snapshot: SessionSnapshot, selectedSessionId: string | null) {
  const sessions = listSessionsByPriority(snapshot);
  const primarySession = pickPrimarySession(snapshot);
  const safeSelectedId =
    selectedSessionId && snapshot.sessions[selectedSessionId] ? selectedSessionId : null;
  const inspectedSession =
    (safeSelectedId ? snapshot.sessions[safeSelectedId] : null) ?? primarySession;

  return {
    snapshot,
    sessions,
    primarySession,
    inspectedSession,
    selectedSessionId: safeSelectedId
  };
}

export const useSessionStore = create<SessionStore>((set) => ({
  ...deriveViewState(createEmptySnapshot(), null),
  applyEvent: (event) =>
    set((state) => {
      const snapshot = reduceSessionEvent(state.snapshot, event);
      return deriveViewState(snapshot, state.selectedSessionId);
    }),
  hydrateSnapshot: (snapshot) =>
    set((state) => deriveViewState(snapshot, state.selectedSessionId)),
  selectSession: (sessionId) =>
    set((state) => deriveViewState(state.snapshot, sessionId))
}));
