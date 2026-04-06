import type { SessionEvent, SessionSnapshot } from './session';

declare global {
  interface Window {
    codexCompanion?: {
      getSnapshot: () => Promise<SessionSnapshot>;
      subscribeSession: (listener: (event: SessionEvent) => void) => () => void;
      subscribeSnapshot: (listener: (snapshot: SessionSnapshot) => void) => () => void;
      subscribeSelection: (listener: (sessionId: string) => void) => () => void;
      sendCommand: (command: string, payload?: Record<string, unknown>) => void;
    };
  }
}

export {};
