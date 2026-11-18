import { describe, expect, it } from 'vitest';

import {
  getMascotCornerSpec,
  MASCOT_CORNERS,
  pickNextMascotCorner,
  type MascotCorner,
} from '@/features/notifications/components/mascot-peek-spots';

describe('corner-peeking mascot planner', () => {
  it('maps each of the 4 screen corners to consistent side, edge, and peek direction', () => {
    expect(getMascotCornerSpec('corner-bottom-right')).toEqual({
      corner: 'corner-bottom-right',
      mascotSide: 'right',
      verticalEdge: 'bottom',
      peekDirection: 'up',
    });
    expect(getMascotCornerSpec('corner-bottom-left')).toEqual({
      corner: 'corner-bottom-left',
      mascotSide: 'left',
      verticalEdge: 'bottom',
      peekDirection: 'up',
    });
    expect(getMascotCornerSpec('corner-top-right')).toEqual({
      corner: 'corner-top-right',
      mascotSide: 'right',
      verticalEdge: 'top',
      peekDirection: 'down',
    });
    expect(getMascotCornerSpec('corner-top-left')).toEqual({
      corner: 'corner-top-left',
      mascotSide: 'left',
      verticalEdge: 'top',
      peekDirection: 'down',
    });
  });

  it('cycles across all 4 corners and never repeats the previous corner back-to-back', () => {
    let last: MascotCorner | null = null;
    const seen = new Set<MascotCorner>();
    let seed = 0.05;
    const rng = () => {
      seed = (seed + 0.31) % 1;
      return seed;
    };

    for (let i = 0; i < 20; i++) {
      const next = pickNextMascotCorner(last, rng);
      expect(next.corner).not.toBe(last);
      seen.add(next.corner);
      last = next.corner;
    }

    expect(seen.size).toBe(MASCOT_CORNERS.length);
  });
});
