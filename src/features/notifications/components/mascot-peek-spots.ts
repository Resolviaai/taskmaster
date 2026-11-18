import type { PoseSlug } from '@/lib/mascots';

export type MascotCorner =
  | 'corner-bottom-right'
  | 'corner-bottom-left'
  | 'corner-top-right'
  | 'corner-top-left';

export const MASCOT_CORNERS: readonly MascotCorner[] = [
  'corner-bottom-right',
  'corner-bottom-left',
  'corner-top-right',
  'corner-top-left',
] as const;

export interface MascotCornerSpec {
  corner: MascotCorner;
  /** Which horizontal edge the mascot sits on (`left` or `right`). */
  mascotSide: 'left' | 'right';
  /** Which vertical edge the container anchors to (`top` or `bottom`). */
  verticalEdge: 'top' | 'bottom';
  /** Entrance animation direction for the peeking mascot. */
  peekDirection: 'up' | 'down';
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
 * Triggers an immediate random-corner co-founder mascot peek (used by the
 * "Preview peek" button in Notifications so founders can test & enjoy it on demand).
 */
export function triggerMascotPeekPreview(detail?: MascotPeekPreviewEventDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<MascotPeekPreviewEventDetail>(MASCOT_PEEK_PREVIEW_EVENT, { detail }),
  );
}

export function getMascotCornerSpec(corner: MascotCorner): MascotCornerSpec {
  switch (corner) {
    case 'corner-bottom-left':
      return {
        corner,
        mascotSide: 'left',
        verticalEdge: 'bottom',
        peekDirection: 'up',
      };
    case 'corner-top-right':
      return {
        corner,
        mascotSide: 'right',
        verticalEdge: 'top',
        peekDirection: 'down',
      };
    case 'corner-top-left':
      return {
        corner,
        mascotSide: 'left',
        verticalEdge: 'top',
        peekDirection: 'down',
      };
    case 'corner-bottom-right':
    default:
      return {
        corner: 'corner-bottom-right',
        mascotSide: 'right',
        verticalEdge: 'bottom',
        peekDirection: 'up',
      };
  }
}

/**
 * Picks a random screen corner for the peeking co-founder mascot, never
 * repeating `lastCorner` twice in a row.
 */
export function pickNextMascotCorner(
  lastCorner: MascotCorner | null,
  rng: () => number = Math.random,
): MascotCornerSpec {
  const pool = MASCOT_CORNERS.filter((c) => c !== lastCorner);
  const chosen = pool[Math.floor(rng() * pool.length)] ?? 'corner-bottom-right';
  return getMascotCornerSpec(chosen);
}

export function hasOpenModalOrDialog(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.querySelector('[role="dialog"], [aria-modal="true"]'));
}
