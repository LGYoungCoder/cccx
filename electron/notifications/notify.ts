import type { SessionView } from '../../src/types/session.js';
import { getStatusLabel } from '../../src/lib/format.js';

export function shouldNotify(previous: SessionView | null, next: SessionView | null): boolean {
  if (!next) {
    return false;
  }

  if (previous?.status === next.status && previous.summary === next.summary) {
    return false;
  }

  return ['waiting_approval', 'waiting_input', 'completed', 'failed'].includes(next.status);
}

export function createNotificationPayload(session: SessionView) {
  return {
    title: `Codex · ${getStatusLabel(session.status)}`,
    body: session.summary
  };
}
