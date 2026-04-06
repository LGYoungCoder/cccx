import { useEffect, useState } from 'react';

import type { SessionStatus } from '../../types/session';

type SpriteFrame = string[];
type SpriteDefinition = {
  motion: string;
  frames: SpriteFrame[];
};
type Overlay = {
  pattern: string[];
  x: number;
  y: number;
};

const CANVAS_WIDTH = 12;
const CANVAS_HEIGHT = 12;

const BASE_PET = [
  '.a....a.',
  'abbbbbba',
  'bcddddcb',
  'bdefgfeb',
  'bdhhhhdb',
  'bdijjidb',
  '.bkkkkb.',
  '.l....l.'
];

const SLEEPY_PET = [
  '.a....a.',
  'abbbbbba',
  'bcddddcb',
  'bdA..Adb',
  'bdhhhhdb',
  'bdijjidb',
  '.bkkkkb.',
  '.l....l.'
];

const SIGNAL_SMALL = ['.r.', 'rsr', '.r.'];
const SIGNAL_WIDE = ['r.r', 'rsr', 'r.r'];
const SIGNAL_PULSE = ['r.r', 'sss', 'r.r'];
const MAGNIFIER = ['tt.', 'tst', '.u.'];
const KEYBOARD_LEFT = ['vvvvvv', 'vwwvvv'];
const KEYBOARD_MIDDLE = ['vvvvvv', 'vvwwvv'];
const KEYBOARD_RIGHT = ['vvvvvv', 'vvvwww'];
const PENCIL_UP = ['u.', 'tu', 'u.'];
const PENCIL_DOWN = ['.u', 'ut', '.u'];
const APPROVAL_CARD = ['yyyy', 'yzzy', 'yzpy', 'yyyy'];
const QUESTION_BUBBLE = ['.n.', 'ono', '.n.'];
const CHECK_MARK = ['..p', '.p.', 'p..'];
const ERROR_MARK = ['m.m', '.m.', 'm.m'];
const SLEEP_Z_RIGHT = ['CC.', '.C.', 'CC.'];
const SLEEP_Z_LEFT = ['.CC', '.C.', '.CC'];
const SPEED_SHORT = ['xx..', 'x...', 'xx..'];
const SPEED_LONG = ['xxxx', 'xx..', 'xxxx'];
const SPARK = ['.q.', 'q.q', '.q.'];
const CONFETTI_LEFT = ['q..', '.p.', '..q'];
const CONFETTI_RIGHT = ['..q', '.p.', 'q..'];

function createCanvas(): string[][] {
  return Array.from({ length: CANVAS_HEIGHT }, () => Array.from({ length: CANVAS_WIDTH }, () => '.'));
}

function paint(canvas: string[][], pattern: string[], offsetX: number, offsetY: number) {
  pattern.forEach((row, rowIndex) => {
    row.split('').forEach((pixel, columnIndex) => {
      const targetX = offsetX + columnIndex;
      const targetY = offsetY + rowIndex;

      if (pixel === '.') {
        return;
      }

      if (targetX < 0 || targetX >= CANVAS_WIDTH || targetY < 0 || targetY >= CANVAS_HEIGHT) {
        return;
      }

      canvas[targetY][targetX] = pixel;
    });
  });
}

function buildFrame(options: {
  body?: string[];
  bodyX?: number;
  bodyY?: number;
  background?: Overlay[];
  foreground?: Overlay[];
}): SpriteFrame {
  const canvas = createCanvas();
  const body = options.body ?? BASE_PET;
  const bodyX = options.bodyX ?? 2;
  const bodyY = options.bodyY ?? 3;

  options.background?.forEach((overlay) => paint(canvas, overlay.pattern, overlay.x, overlay.y));
  paint(canvas, body, bodyX, bodyY);
  options.foreground?.forEach((overlay) => paint(canvas, overlay.pattern, overlay.x, overlay.y));

  return canvas.map((row) => row.join(''));
}

const SPRITES: Record<SessionStatus, SpriteDefinition> = {
  connecting: {
    motion: 'link',
    frames: [
      buildFrame({ foreground: [{ pattern: SIGNAL_SMALL, x: 4, y: 0 }] }),
      buildFrame({ foreground: [{ pattern: SIGNAL_WIDE, x: 4, y: 0 }] }),
      buildFrame({ foreground: [{ pattern: SIGNAL_PULSE, x: 4, y: 0 }] })
    ]
  },
  offline: {
    motion: 'sleep',
    frames: [
      buildFrame({
        body: SLEEPY_PET,
        bodyY: 4,
        foreground: [{ pattern: SLEEP_Z_RIGHT, x: 8, y: 1 }]
      }),
      buildFrame({
        body: SLEEPY_PET,
        bodyY: 5,
        foreground: [{ pattern: SLEEP_Z_LEFT, x: 7, y: 0 }]
      })
    ]
  },
  idle: {
    motion: 'breathe',
    frames: [buildFrame({ bodyY: 3 }), buildFrame({ bodyY: 4 })]
  },
  analyzing: {
    motion: 'scan',
    frames: [
      buildFrame({
        bodyY: 3,
        foreground: [
          { pattern: MAGNIFIER, x: 0, y: 6 },
          { pattern: SPARK, x: 10, y: 1 }
        ]
      }),
      buildFrame({
        bodyY: 3,
        foreground: [
          { pattern: MAGNIFIER, x: 0, y: 5 },
          { pattern: SPARK, x: 9, y: 2 }
        ]
      }),
      buildFrame({
        bodyY: 3,
        foreground: [
          { pattern: MAGNIFIER, x: 4, y: 4 },
          { pattern: SPARK, x: 0, y: 2 }
        ]
      }),
      buildFrame({
        bodyY: 3,
        foreground: [
          { pattern: MAGNIFIER, x: 8, y: 5 },
          { pattern: SPARK, x: 1, y: 2 }
        ]
      }),
      buildFrame({
        bodyY: 2,
        foreground: [
          { pattern: MAGNIFIER, x: 4, y: 3 },
          { pattern: SPARK, x: 10, y: 1 },
          { pattern: SPARK, x: 0, y: 3 }
        ]
      }),
      buildFrame({
        bodyY: 3,
        foreground: [
          { pattern: MAGNIFIER, x: 9, y: 6 },
          { pattern: SPARK, x: 1, y: 1 }
        ]
      })
    ]
  },
  editing: {
    motion: 'type',
    frames: [
      buildFrame({
        bodyY: 2,
        foreground: [
          { pattern: KEYBOARD_LEFT, x: 3, y: 10 },
          { pattern: PENCIL_DOWN, x: 7, y: 6 }
        ]
      }),
      buildFrame({
        bodyY: 2,
        foreground: [
          { pattern: KEYBOARD_LEFT, x: 3, y: 10 },
          { pattern: PENCIL_UP, x: 9, y: 4 }
        ]
      }),
      buildFrame({
        bodyY: 2,
        foreground: [
          { pattern: KEYBOARD_MIDDLE, x: 3, y: 10 },
          { pattern: PENCIL_DOWN, x: 9, y: 5 }
        ]
      }),
      buildFrame({
        bodyY: 2,
        foreground: [
          { pattern: KEYBOARD_RIGHT, x: 3, y: 10 },
          { pattern: PENCIL_UP, x: 8, y: 4 }
        ]
      }),
      buildFrame({
        bodyY: 1,
        foreground: [
          { pattern: KEYBOARD_MIDDLE, x: 3, y: 10 },
          { pattern: PENCIL_DOWN, x: 8, y: 6 }
        ]
      }),
      buildFrame({
        bodyY: 2,
        foreground: [
          { pattern: KEYBOARD_LEFT, x: 3, y: 10 },
          { pattern: PENCIL_UP, x: 10, y: 3 }
        ]
      })
    ]
  },
  executing: {
    motion: 'dash',
    frames: [
      buildFrame({
        bodyX: 1,
        bodyY: 5,
        background: [{ pattern: SPEED_SHORT, x: 0, y: 7 }]
      }),
      buildFrame({
        bodyX: 2,
        bodyY: 4,
        background: [{ pattern: SPEED_SHORT, x: 0, y: 6 }]
      }),
      buildFrame({
        bodyX: 3,
        bodyY: 4,
        background: [{ pattern: SPEED_LONG, x: 0, y: 6 }]
      }),
      buildFrame({
        bodyX: 4,
        bodyY: 4,
        background: [{ pattern: SPEED_SHORT, x: 1, y: 6 }]
      }),
      buildFrame({
        bodyX: 5,
        bodyY: 3,
        background: [{ pattern: SPEED_LONG, x: 0, y: 5 }]
      }),
      buildFrame({
        bodyX: 4,
        bodyY: 4,
        background: [{ pattern: SPEED_LONG, x: 1, y: 6 }]
      })
    ]
  },
  waiting_approval: {
    motion: 'approve',
    frames: [
      buildFrame({
        bodyY: 4,
        foreground: [{ pattern: APPROVAL_CARD, x: 3, y: 2 }]
      }),
      buildFrame({
        foreground: [{ pattern: APPROVAL_CARD, x: 4, y: 0 }]
      }),
      buildFrame({
        bodyY: 4,
        foreground: [{ pattern: APPROVAL_CARD, x: 4, y: 1 }]
      }),
      buildFrame({
        foreground: [
          { pattern: APPROVAL_CARD, x: 4, y: 0 },
          { pattern: CHECK_MARK, x: 8, y: 1 }
        ]
      }),
      buildFrame({
        bodyY: 2,
        foreground: [
          { pattern: APPROVAL_CARD, x: 3, y: 0 },
          { pattern: CHECK_MARK, x: 8, y: 0 }
        ]
      }),
      buildFrame({
        bodyY: 3,
        foreground: [
          { pattern: APPROVAL_CARD, x: 5, y: 1 },
          { pattern: CHECK_MARK, x: 9, y: 1 }
        ]
      })
    ]
  },
  waiting_input: {
    motion: 'question',
    frames: [
      buildFrame({
        bodyY: 4,
        foreground: [{ pattern: QUESTION_BUBBLE, x: 7, y: 2 }]
      }),
      buildFrame({
        foreground: [{ pattern: QUESTION_BUBBLE, x: 8, y: 0 }]
      }),
      buildFrame({
        bodyY: 4,
        foreground: [{ pattern: QUESTION_BUBBLE, x: 8, y: 1 }]
      }),
      buildFrame({
        foreground: [{ pattern: QUESTION_BUBBLE, x: 7, y: 0 }]
      }),
      buildFrame({
        bodyY: 2,
        foreground: [{ pattern: QUESTION_BUBBLE, x: 9, y: 1 }]
      }),
      buildFrame({
        bodyY: 4,
        foreground: [{ pattern: QUESTION_BUBBLE, x: 6, y: 1 }]
      })
    ]
  },
  completed: {
    motion: 'celebrate',
    frames: [
      buildFrame({
        bodyY: 3,
        foreground: [
          { pattern: CHECK_MARK, x: 8, y: 2 },
          { pattern: CONFETTI_LEFT, x: 0, y: 1 },
          { pattern: CONFETTI_RIGHT, x: 9, y: 1 }
        ]
      }),
      buildFrame({
        bodyY: 2,
        foreground: [
          { pattern: CHECK_MARK, x: 9, y: 1 },
          { pattern: CONFETTI_LEFT, x: 0, y: 0 },
          { pattern: CONFETTI_RIGHT, x: 9, y: 0 }
        ]
      }),
      buildFrame({
        bodyY: 1,
        foreground: [
          { pattern: CHECK_MARK, x: 9, y: 1 },
          { pattern: CONFETTI_RIGHT, x: 0, y: 0 },
          { pattern: CONFETTI_LEFT, x: 9, y: 0 }
        ]
      }),
      buildFrame({
        bodyY: 2,
        foreground: [
          { pattern: CHECK_MARK, x: 9, y: 1 },
          { pattern: CONFETTI_LEFT, x: 1, y: 0 },
          { pattern: CONFETTI_RIGHT, x: 8, y: 0 }
        ]
      }),
      buildFrame({
        bodyY: 0,
        foreground: [
          { pattern: CHECK_MARK, x: 8, y: 0 },
          { pattern: CONFETTI_RIGHT, x: 1, y: 0 },
          { pattern: CONFETTI_LEFT, x: 9, y: 1 }
        ]
      }),
      buildFrame({
        bodyY: 1,
        foreground: [
          { pattern: CHECK_MARK, x: 9, y: 0 },
          { pattern: CONFETTI_LEFT, x: 2, y: 0 },
          { pattern: CONFETTI_RIGHT, x: 8, y: 1 }
        ]
      })
    ]
  },
  failed: {
    motion: 'panic',
    frames: [
      buildFrame({
        bodyX: 1,
        bodyY: 4,
        foreground: [{ pattern: ERROR_MARK, x: 3, y: 1 }]
      }),
      buildFrame({
        bodyX: 2,
        foreground: [{ pattern: ERROR_MARK, x: 4, y: 0 }]
      }),
      buildFrame({
        bodyX: 3,
        foreground: [{ pattern: ERROR_MARK, x: 5, y: 0 }]
      }),
      buildFrame({
        bodyX: 2,
        bodyY: 4,
        foreground: [{ pattern: ERROR_MARK, x: 4, y: 1 }]
      }),
      buildFrame({
        bodyX: 3,
        bodyY: 5,
        foreground: [{ pattern: ERROR_MARK, x: 5, y: 2 }]
      }),
      buildFrame({
        bodyX: 4,
        bodyY: 4,
        foreground: [{ pattern: ERROR_MARK, x: 6, y: 1 }]
      })
    ]
  }
};

const FRAME_DURATION: Record<SessionStatus, number> = {
  connecting: 560,
  offline: 1100,
  idle: 980,
  analyzing: 680,
  editing: 420,
  executing: 480,
  waiting_approval: 720,
  waiting_input: 760,
  completed: 560,
  failed: 340
};

const COLORS: Record<string, string> = {
  a: '#0f172a',
  b: '#67e8f9',
  c: '#164e63',
  d: '#cffafe',
  e: '#f8fafc',
  f: '#0f172a',
  g: '#fb7185',
  h: '#e0f2fe',
  i: '#7dd3fc',
  j: '#bae6fd',
  k: '#94a3b8',
  l: '#334155',
  A: '#0f172a',
  r: '#38bdf8',
  s: '#e0f2fe',
  t: '#fde68a',
  u: '#f59e0b',
  v: '#475569',
  w: '#bfdbfe',
  x: '#a3e635',
  y: '#fb923c',
  z: '#ffedd5',
  n: '#60a5fa',
  o: '#dbeafe',
  p: '#22c55e',
  q: '#86efac',
  m: '#ef4444',
  C: '#cbd5e1'
};

export function PetSprite({ status }: { status: SessionStatus }) {
  const definition = SPRITES[status];
  const frames = definition.frames;
  const [frameIndex, setFrameIndex] = useState(0);

  useEffect(() => {
    setFrameIndex(0);

    if (frames.length <= 1) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      setFrameIndex((current) => (current + 1) % frames.length);
    }, FRAME_DURATION[status]);

    return () => {
      window.clearInterval(timer);
    };
  }, [frames, status]);

  const sprite = frames[frameIndex] ?? frames[0];
  const columnCount = sprite[0]?.length ?? 0;
  const rowCount = sprite.length;

  return (
    <div
      className={`pet-sprite pet-sprite-${status}`}
      aria-hidden="true"
      data-testid="pet-sprite"
      data-frame={String(frameIndex)}
      data-frame-count={String(frames.length)}
      data-motion={definition.motion}
      style={{
        gridTemplateColumns: `repeat(${columnCount}, 1fr)`,
        gridTemplateRows: `repeat(${rowCount}, 1fr)`
      }}
    >
      {sprite.flatMap((row, rowIndex) =>
        row.split('').map((pixel, columnIndex) => (
          <span
            key={`${status}-${frameIndex}-${rowIndex}-${columnIndex}`}
            className="pet-pixel"
            style={{ backgroundColor: pixel === '.' ? 'transparent' : COLORS[pixel] }}
          />
        ))
      )}
    </div>
  );
}
