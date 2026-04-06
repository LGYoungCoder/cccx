import { act, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { PetSprite } from '../../src/components/pet/PetSprite';
import type { SessionStatus } from '../../src/types/session';

describe('PetSprite', () => {
  test.each<[SessionStatus, string]>([
    ['analyzing', 'scan'],
    ['editing', 'type'],
    ['executing', 'dash'],
    ['waiting_approval', 'approve'],
    ['waiting_input', 'question'],
    ['completed', 'celebrate'],
    ['failed', 'panic']
  ])('状态 %s 会暴露明确动作语义 %s', (status, motion) => {
    render(<PetSprite status={status} />);

    expect(screen.getByTestId('pet-sprite')).toHaveAttribute('data-motion', motion);
  });

  test('执行状态会按帧循环，不会停在单帧', () => {
    vi.useFakeTimers();
    render(<PetSprite status="executing" />);

    const sprite = screen.getByTestId('pet-sprite');

    expect(sprite).toHaveAttribute('data-frame', '0');

    act(() => {
      vi.advanceTimersByTime(530);
    });

    expect(sprite).toHaveAttribute('data-frame', '1');

    act(() => {
      vi.advanceTimersByTime(530);
    });

    expect(sprite).toHaveAttribute('data-frame', '2');
    vi.useRealTimers();
  });
});
