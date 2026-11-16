/**
 * Mascot pose assets — one transparent PNG per founder pose, sliced from the
 * owners' spritesheets by `scripts/process-assets.mjs`.
 *
 * URLs resolve lazily per use (Vite turns the dynamic `new URL` pattern into
 * per-file asset URLs), so a screen only loads the poses it renders.
 */
export type Founder = 'rohit' | 'adarsh';

export type PoseSlug =
  | '01-wave'
  | '02-point'
  | '03-thumbs-up'
  | '04-ok'
  | '05-thinking'
  | '06-confident'
  | '07-excited'
  | '08-focused'
  | '09-working'
  | '10-idea'
  | '11-happy-done'
  | '12-celebration'
  | '13-surprised'
  | '14-confused'
  | '15-tired'
  | '16-overwhelmed'
  | '17-reminder'
  | '18-deadline'
  | '19-progress'
  | '20-relaxing';

export const POSE_SLUGS: readonly PoseSlug[] = [
  '01-wave',
  '02-point',
  '03-thumbs-up',
  '04-ok',
  '05-thinking',
  '06-confident',
  '07-excited',
  '08-focused',
  '09-working',
  '10-idea',
  '11-happy-done',
  '12-celebration',
  '13-surprised',
  '14-confused',
  '15-tired',
  '16-overwhelmed',
  '17-reminder',
  '18-deadline',
  '19-progress',
  '20-relaxing',
] as const;

/** Resolves the asset URL for one founder pose. */
export function mascotUrl(founder: Founder, pose: PoseSlug): string {
  return new URL(`../assets/mascots/${founder}/pose-${pose}.png`, import.meta.url).href;
}
