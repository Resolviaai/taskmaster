import { describe, expect, it } from 'vitest';

import {
  layoutElementPeekSpot,
  layoutViewportEdgeSpot,
  pickNextMascotSpot,
  type MascotAnchorCandidate,
  type MascotSpotKind,
} from '@/features/notifications/components/mascot-peek-spots';

describe('peeking mascot spot planner', () => {
  const mobileViewport = { width: 375, height: 667, isDesktop: false };
  const desktopViewport = { width: 1440, height: 900, isDesktop: true };

  it('positions element-anchored peeks flush against the top edge of a card or button', () => {
    const spot = layoutElementPeekSpot(
      'card-top',
      { top: 280, left: 320, width: 420, height: 140 },
      desktopViewport,
      0.78,
    );

    expect(spot.kind).toBe('card-top');
    expect(spot.peekDirection).toBe('up');
    expect(spot.clipBottomPx).toBeGreaterThan(0);
    // Visible mascot bottom sits flush with rect.top so lower body looks tucked behind the card
    expect(spot.mascotTop + (spot.mascotSize - spot.clipBottomPx)).toBe(280);
    expect(spot.bubbleLeft).toBeGreaterThanOrEqual(272);
    expect(spot.bubbleLeft + spot.bubbleWidth).toBeLessThanOrEqual(desktopViewport.width - 12);
  });

  it('keeps thought bubbles strictly inside 375px mobile viewport for every corner and edge spot', () => {
    const edgeKinds = [
      'edge-right',
      'edge-left',
      'corner-bottom-right',
      'corner-bottom-left',
      'corner-top-right',
    ] as const;

    for (const kind of edgeKinds) {
      const spot = layoutViewportEdgeSpot(kind, mobileViewport, () => 0.5);
      expect(spot.bubbleLeft).toBeGreaterThanOrEqual(10);
      expect(spot.bubbleLeft + spot.bubbleWidth).toBeLessThanOrEqual(mobileViewport.width - 10);
      expect(spot.bubbleTop).toBeGreaterThanOrEqual(56);
    }
  });

  it('avoids repeating the same spot kind back-to-back and prefers visible cards/buttons when present', () => {
    const candidates: MascotAnchorCandidate[] = [
      { kind: 'card-top', rect: { top: 260, left: 24, width: 320, height: 120 } },
      { kind: 'button-peek', rect: { top: 220, left: 180, width: 120, height: 44 } },
    ];

    let lastKind: MascotSpotKind | null = null;
    const seenKinds = new Set<MascotSpotKind>();
    let seed = 0;
    const deterministicRng = () => {
      seed = (seed + 0.19) % 1;
      return seed;
    };

    for (let i = 0; i < 16; i++) {
      const next = pickNextMascotSpot(candidates, mobileViewport, lastKind, deterministicRng);
      expect(next.kind).not.toBe(lastKind);
      seenKinds.add(next.kind);
      lastKind = next.kind;
    }

    expect(seenKinds.has('card-top')).toBe(true);
    expect(seenKinds.has('button-peek')).toBe(true);
    expect(seenKinds.size).toBeGreaterThanOrEqual(4);
  });
});
