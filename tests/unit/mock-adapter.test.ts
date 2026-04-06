import { describe, expect, test } from 'vitest';

import { createMockEventSequence } from '../../electron/codex/mock-adapter';

describe('mock codex adapter', () => {
  test('emits the expected event sequence', () => {
    const events = createMockEventSequence('cccx');

    expect(events.map((event) => event.type)).toEqual([
      'session.started',
      'task.analyzing',
      'task.editing',
      'task.executing',
      'task.waiting_approval',
      'task.completed'
    ]);
  });
});
