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

/**
 * Presentation-only founder identity resolver matching the two mascot asset
 * folders (`rohit` and `adarsh`). Checks both full name and email so it works
 * even before a founder sets a display name.
 */
export function resolveFounderIdentity(
  fullName: string | null | undefined,
  email?: string | null,
): Founder {
  const haystack = `${fullName ?? ''} ${email ?? ''}`.toLowerCase();
  if (
    haystack.includes('adarsh') ||
    haystack.includes('aadarsh') ||
    haystack.includes('aakash')
  ) {
    return 'adarsh';
  }
  return 'rohit';
}

/**
 * Returns the *other* founder's mascot identity so notifications always show
 * your co-founder's mascot (Rohit sees Adarsh's mascot; Adarsh sees Rohit's).
 */
export function coFounderOf(founder: Founder): Founder {
  return founder === 'rohit' ? 'adarsh' : 'rohit';
}

/** Clean first-name label for a founder mascot identity. */
export function founderMascotLabel(founder: Founder): string {
  return founder === 'rohit' ? 'Rohit' : 'Adarsh';
}

/**
 * Maps a notification's type and priority to an expressive mascot pose.
 * Urgent/escalated alerts always pull the deadline pose; nudges scale from
 * friendly wave -> reminder -> deadline by urgency.
 */
export function poseForNotification(
  type: string | null | undefined,
  priority: string | null | undefined,
): PoseSlug {
  const normalizedType = (type ?? '').trim().toLowerCase();
  const normalizedPriority = (priority ?? '').trim().toLowerCase();

  if (normalizedType === 'task_escalated' || normalizedPriority === 'urgent') {
    return '18-deadline';
  }

  if (normalizedType === 'nudge') {
    if (normalizedPriority === 'high') return '17-reminder';
    return '01-wave';
  }

  if (normalizedType === 'task_due' || normalizedType === 'reminder') {
    return '17-reminder';
  }

  if (normalizedType === 'task_assigned' || normalizedType === 'task_update') {
    return normalizedPriority === 'high' ? '17-reminder' : '02-point';
  }

  if (normalizedType === 'finance' || normalizedType === 'payment' || normalizedType === 'payment_alert') {
    return '19-progress';
  }

  if (normalizedType === 'client' || normalizedType === 'client_update') {
    return '07-excited';
  }

  if (normalizedType === 'project' || normalizedType === 'project_update') {
    return '09-working';
  }

  if (normalizedType === 'workflow' || normalizedType === 'workflow_alert') {
    return '08-focused';
  }

  if (normalizedType === 'inbox') {
    return '10-idea';
  }

  if (normalizedType === 'editor') {
    return '06-confident';
  }

  if (normalizedPriority === 'high') {
    return '17-reminder';
  }

  return '05-thinking';
}
