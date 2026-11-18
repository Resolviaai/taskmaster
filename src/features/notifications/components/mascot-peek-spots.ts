import type { PoseSlug } from '@/lib/mascots';

export type MascotSpotKind =
  | 'card-top'
  | 'button-peek'
  | 'edge-right'
  | 'edge-left'
  | 'corner-bottom-right'
  | 'corner-bottom-left'
  | 'corner-top-right';

export type MascotPeekDirection = 'up' | 'right' | 'left' | 'down';

export interface ViewportMetrics {
  width: number;
  height: number;
  isDesktop: boolean;
}

export interface AnchorBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface MascotAnchorCandidate {
  kind: 'card-top' | 'button-peek';
  rect: AnchorBox;
  element?: Element;
}

export interface MascotSpotLayout {
  kind: MascotSpotKind;
  peekDirection: MascotPeekDirection;
  /** Fixed viewport coordinates for the peeking mascot frame. */
  mascotLeft: number;
  mascotTop: number;
  mascotSize: number;
  /** Clips lower body cleanly against a card/button/bottom edge to create a true "peeking behind" effect. */
  clipBottomPx: number;
  /** Fixed viewport coordinates for the floating comic thought bubble. */
  bubbleLeft: number;
  bubbleTop: number;
  bubbleWidth: number;
  /** Where the mascot sits relative to the bubble (guides thought-dot placement). */
  bubbleSide: 'left' | 'right';
  /** Live DOM anchor when peeking behind a card or button (for scroll tracking). */
  anchorElement?: Element;
  /** Horizontal offset ratio along the anchor element so scroll tracking preserves position. */
  anchorRatioX?: number;
}

export interface MascotPeekPreviewEventDetail {
  title?: string;
  body?: string;
  pose?: PoseSlug;
  href?: string;
  actionLabel?: string;
}

export const MASCOT_PEEK_PREVIEW_EVENT = 'taskmaster:mascot-peek-preview';

/**
 * Triggers an immediate random-spot co-founder mascot peek (used by the
 * "Preview peek" button in Notifications so founders can test & enjoy it on demand).
 */
export function triggerMascotPeekPreview(detail?: MascotPeekPreviewEventDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<MascotPeekPreviewEventDetail>(MASCOT_PEEK_PREVIEW_EVENT, { detail }));
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Computes safe, viewport-clamped mascot + thought-bubble coordinates for an
 * element-anchored peek (`card-top` or `button-peek`).
 */
export function layoutElementPeekSpot(
  kind: 'card-top' | 'button-peek',
  rect: AnchorBox,
  viewport: ViewportMetrics,
  ratioX: number,
  anchorElement?: Element,
): MascotSpotLayout {
  const mascotSize = viewport.isDesktop ? 104 : 88;
  const visibleHeight = Math.round(mascotSize * 0.78);
  const clipBottomPx = mascotSize - visibleHeight;
  const bubbleWidth = viewport.isDesktop ? 256 : Math.min(232, Math.max(180, viewport.width - 122));
  const estimatedBubbleHeight = 128;

  const minLeft = viewport.isDesktop ? 272 : 10;
  const maxLeft = viewport.width - mascotSize - 10;
  const targetX = rect.left + rect.width * ratioX - mascotSize / 2;
  const mascotLeft = Math.round(clamp(targetX, minLeft, maxLeft));
  // Bottom of the clipped frame sits pixel-flush with rect.top so the mascot appears behind the card/button.
  const mascotTop = Math.round(clamp(rect.top - visibleHeight, 56, viewport.height - visibleHeight - 96));

  // Prefer placing the thought bubble toward whichever horizontal side has more space.
  const spaceRight = viewport.width - (mascotLeft + mascotSize);
  const spaceLeft = mascotLeft - minLeft;
  const bubbleSide: 'left' | 'right' = spaceRight >= bubbleWidth + 14 || spaceRight >= spaceLeft ? 'right' : 'left';

  const rawBubbleLeft =
    bubbleSide === 'right'
      ? mascotLeft + mascotSize - 6
      : mascotLeft - bubbleWidth + 6;
  const bubbleLeft = Math.round(clamp(rawBubbleLeft, minLeft, viewport.width - bubbleWidth - 12));

  const rawBubbleTop = mascotTop - 26;
  const bubbleTop = Math.round(
    clamp(rawBubbleTop, 66, viewport.height - estimatedBubbleHeight - (viewport.isDesktop ? 24 : 104)),
  );

  return {
    kind,
    peekDirection: 'up',
    mascotLeft,
    mascotTop,
    mascotSize,
    clipBottomPx,
    bubbleLeft,
    bubbleTop,
    bubbleWidth,
    bubbleSide,
    anchorElement,
    anchorRatioX: ratioX,
  };
}

/**
 * Computes coordinates for screen-edge and corner peeks (`edge-right`,
 * `edge-left`, `corner-bottom-right`, `corner-bottom-left`, `corner-top-right`).
 */
export function layoutViewportEdgeSpot(
  kind: Exclude<MascotSpotKind, 'card-top' | 'button-peek'>,
  viewport: ViewportMetrics,
  rng: () => number = Math.random,
): MascotSpotLayout {
  const mascotSize = viewport.isDesktop ? 108 : 90;
  const bubbleWidth = viewport.isDesktop ? 258 : Math.min(234, Math.max(182, viewport.width - 118));
  const estimatedBubbleHeight = 132;
  const minLeft = viewport.isDesktop ? 268 : 10;
  const safeBottom = viewport.isDesktop ? 6 : 86; // Above mobile bottom tab bar

  if (kind === 'edge-right') {
    const bandTop = Math.round(viewport.height * (0.24 + rng() * 0.34));
    const mascotTop = Math.round(clamp(bandTop, 88, viewport.height - mascotSize - safeBottom - 20));
    const mascotLeft = Math.round(viewport.width - mascotSize * 0.76);
    const bubbleLeft = Math.round(clamp(mascotLeft - bubbleWidth - 6, minLeft, viewport.width - bubbleWidth - 12));
    const bubbleTop = Math.round(
      clamp(mascotTop - 22, 68, viewport.height - estimatedBubbleHeight - safeBottom - 12),
    );
    return {
      kind,
      peekDirection: 'right',
      mascotLeft,
      mascotTop,
      mascotSize,
      clipBottomPx: 0,
      bubbleLeft,
      bubbleTop,
      bubbleWidth,
      bubbleSide: 'left',
    };
  }

  if (kind === 'edge-left') {
    const bandTop = Math.round(viewport.height * (0.24 + rng() * 0.34));
    const mascotTop = Math.round(clamp(bandTop, 88, viewport.height - mascotSize - safeBottom - 20));
    const leftEdge = viewport.isDesktop ? 260 : 0;
    const mascotLeft = Math.round(leftEdge - mascotSize * 0.22);
    const bubbleLeft = Math.round(
      clamp(mascotLeft + mascotSize - 4, minLeft, viewport.width - bubbleWidth - 12),
    );
    const bubbleTop = Math.round(
      clamp(mascotTop - 22, 68, viewport.height - estimatedBubbleHeight - safeBottom - 12),
    );
    return {
      kind,
      peekDirection: 'left',
      mascotLeft,
      mascotTop,
      mascotSize,
      clipBottomPx: 0,
      bubbleLeft,
      bubbleTop,
      bubbleWidth,
      bubbleSide: 'right',
    };
  }

  if (kind === 'corner-bottom-left') {
    const visibleHeight = Math.round(mascotSize * 0.84);
    const mascotLeft = Math.round(viewport.isDesktop ? 276 : 12);
    const mascotTop = Math.round(viewport.height - safeBottom - visibleHeight);
    const bubbleLeft = Math.round(
      clamp(mascotLeft + mascotSize - 10, minLeft, viewport.width - bubbleWidth - 12),
    );
    const bubbleTop = Math.round(
      clamp(mascotTop - 44, 68, viewport.height - estimatedBubbleHeight - safeBottom - 10),
    );
    return {
      kind,
      peekDirection: 'up',
      mascotLeft,
      mascotTop,
      mascotSize,
      clipBottomPx: mascotSize - visibleHeight,
      bubbleLeft,
      bubbleTop,
      bubbleWidth,
      bubbleSide: 'right',
    };
  }

  if (kind === 'corner-top-right') {
    const mascotLeft = Math.round(viewport.width - mascotSize - (viewport.isDesktop ? 18 : 6));
    const mascotTop = viewport.isDesktop ? 66 : 62;
    const bubbleLeft = Math.round(
      clamp(mascotLeft - bubbleWidth - 6, minLeft, viewport.width - bubbleWidth - 12),
    );
    const bubbleTop = Math.round(mascotTop + 6);
    return {
      kind,
      peekDirection: 'down',
      mascotLeft,
      mascotTop,
      mascotSize,
      clipBottomPx: 0,
      bubbleLeft,
      bubbleTop,
      bubbleWidth,
      bubbleSide: 'left',
    };
  }

  // Default: corner-bottom-right
  const visibleHeight = Math.round(mascotSize * 0.84);
  const mascotLeft = Math.round(viewport.width - mascotSize - (viewport.isDesktop ? 22 : 12));
  const mascotTop = Math.round(viewport.height - safeBottom - visibleHeight);
  const bubbleLeft = Math.round(
    clamp(mascotLeft - bubbleWidth + 8, minLeft, viewport.width - bubbleWidth - 12),
  );
  const bubbleTop = Math.round(
    clamp(mascotTop - 44, 68, viewport.height - estimatedBubbleHeight - safeBottom - 10),
  );
  return {
    kind: 'corner-bottom-right',
    peekDirection: 'up',
    mascotLeft,
    mascotTop,
    mascotSize,
    clipBottomPx: mascotSize - visibleHeight,
    bubbleLeft,
    bubbleTop,
    bubbleWidth,
    bubbleSide: 'left',
  };
}

/**
 * Picks a playful next peeking spot from available live UI cards/buttons plus
 * viewport edges & corners, avoiding repeating `lastKind` back-to-back.
 */
export function pickNextMascotSpot(
  candidates: readonly MascotAnchorCandidate[],
  viewport: ViewportMetrics,
  lastKind: MascotSpotKind | null,
  rng: () => number = Math.random,
): MascotSpotLayout {
  const cardCandidates = candidates.filter((c) => c.kind === 'card-top');
  const buttonCandidates = candidates.filter((c) => c.kind === 'button-peek');

  const weightedKinds: MascotSpotKind[] = [
    'edge-right',
    'corner-bottom-right',
    'corner-bottom-left',
    'corner-top-right',
  ];
  if (viewport.width >= 360) {
    weightedKinds.push('edge-left');
  }
  if (cardCandidates.length > 0) {
    // Give "behind a card" extra weight because it's the most delightful spot!
    weightedKinds.push('card-top', 'card-top', 'card-top');
  }
  if (buttonCandidates.length > 0) {
    weightedKinds.push('button-peek', 'button-peek');
  }

  const filtered = weightedKinds.filter((k) => k !== lastKind);
  const pool = filtered.length > 0 ? filtered : weightedKinds;
  const chosenKind = pool[Math.floor(rng() * pool.length)] ?? 'corner-bottom-right';

  if (chosenKind === 'card-top' && cardCandidates.length > 0) {
    const picked = cardCandidates[Math.floor(rng() * cardCandidates.length)]!;
    // Pick left-ish, center-ish, or right-ish along the top of the card
    const ratios = [0.22, 0.5, 0.78];
    const ratioX = ratios[Math.floor(rng() * ratios.length)] ?? 0.78;
    return layoutElementPeekSpot('card-top', picked.rect, viewport, ratioX, picked.element);
  }

  if (chosenKind === 'button-peek' && buttonCandidates.length > 0) {
    const picked = buttonCandidates[Math.floor(rng() * buttonCandidates.length)]!;
    return layoutElementPeekSpot('button-peek', picked.rect, viewport, 0.5, picked.element);
  }

  return layoutViewportEdgeSpot(
    chosenKind === 'card-top' || chosenKind === 'button-peek'
      ? 'corner-bottom-right'
      : chosenKind,
    viewport,
    rng,
  );
}

/**
 * Scans the currently rendered `main` viewport for visible cards and buttons
 * with enough vertical room above them for the co-founder mascot to peek out cleanly.
 */
export function scanVisibleAnchorCandidates(): MascotAnchorCandidate[] {
  if (typeof document === 'undefined' || typeof window === 'undefined') return [];

  const main = document.querySelector('main');
  if (!main) return [];

  const vh = window.innerHeight;
  const vw = window.innerWidth;
  const minTop = 148; // Leave room for mascot head + topbar
  const maxTop = vh - (vw >= 768 ? 130 : 185);
  const candidates: MascotAnchorCandidate[] = [];
  const seen = new Set<Element>();

  const cardNodes = main.querySelectorAll('.shadow-card, article, [data-mascot-anchor="card"]');
  for (const el of cardNodes) {
    if (seen.has(el)) continue;
    if (el.closest('[role="dialog"], [aria-modal="true"], [data-mascot-popup]')) continue;
    const rect = el.getBoundingClientRect();
    if (
      rect.width >= 150 &&
      rect.height >= 58 &&
      rect.top >= minTop &&
      rect.top <= maxTop &&
      rect.left >= 8 &&
      rect.right <= vw - 8
    ) {
      seen.add(el);
      candidates.push({
        kind: 'card-top',
        rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
        element: el,
      });
    }
  }

  const buttonNodes = main.querySelectorAll('button');
  for (const el of buttonNodes) {
    if (seen.has(el)) continue;
    if (el.closest('[role="dialog"], [aria-modal="true"], [data-mascot-popup]')) continue;
    const rect = el.getBoundingClientRect();
    if (
      rect.width >= 82 &&
      rect.height >= 36 &&
      rect.height <= 64 &&
      rect.top >= minTop &&
      rect.top <= maxTop &&
      rect.left >= 16 &&
      rect.right <= vw - 16
    ) {
      seen.add(el);
      candidates.push({
        kind: 'button-peek',
        rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
        element: el,
      });
    }
  }

  return candidates;
}

export function hasOpenModalOrDialog(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.querySelector('[role="dialog"], [aria-modal="true"]'));
}
