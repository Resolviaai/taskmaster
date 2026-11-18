import { useMemo } from 'react';

/**
 * Organization-timezone day boundaries for the Dashboard
 * (docs/design/pages/dashboard.md §8 — "Today"/"this month" boundaries are
 * computed in the org timezone, never the device timezone).
 *
 * Approach:
 * 1. The org-local calendar day ("today") is read with `Intl.DateTimeFormat`
 *    in `en-CA` (yields YYYY-MM-DD wall dates in the given timezone).
 * 2. The UTC instant of an org-local midnight is derived by parsing the wall
 *    date as-if-UTC, then subtracting the timezone's offset at that instant
 *    (Intl `longOffset`), refined in two passes so DST transitions land on the
 *    correct offset. Asia/Kolkata is a fixed +05:30 (no DST), but the helper
 *    stays general for other org timezones.
 * 3. Boundaries are plain UTC-milliseconds numbers compared directly against
 *    `timestamptz` values; they are handed to PostgREST as ISO strings.
 */

/** Returns the timezone to use; falls back to UTC on unknown/invalid values. */
export function safeTimeZone(timeZone: string | null | undefined): string {
  if (!timeZone) return 'UTC';
  try {
    // Throws RangeError when the identifier is not a valid IANA zone.
    new Intl.DateTimeFormat('en-CA', { timeZone });
    return timeZone;
  } catch {
    return 'UTC';
  }
}

/** Org-local calendar day of an instant as 'YYYY-MM-DD' (en-CA is ISO-ordered). */
export function orgDateKey(timeZone: string, instant: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

/** Offset in ms of `timeZone` at `instant` — local wall time = UTC + offset. */
function tzOffsetMs(timeZone: string, instant: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'longOffset',
  }).formatToParts(instant);
  const name = parts.find((part) => part.type === 'timeZoneName')?.value ?? 'GMT';
  const match = /GMT([+-])(\d{1,2}):(\d{2})/.exec(name);
  if (!match) return 0; // plain "GMT" (±00:00)
  const sign = match[1] === '-' ? -1 : 1;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  return sign * (hours * 60 + minutes) * 60_000;
}

/** UTC instant (ms) of local midnight in `timeZone` for the wall date `dateKey`. */
export function orgMidnightMs(timeZone: string, dateKey: string): number {
  const naive = Date.parse(`${dateKey}T00:00:00Z`); // wall time as-if-UTC
  if (!Number.isFinite(naive)) return 0;
  let instant = naive;
  // Two refinement passes: the offset must be evaluated at (near) the actual
  // instant, which shifts once the first estimate applies the real offset —
  // this keeps DST-transition days correct.
  for (let pass = 0; pass < 2; pass += 1) {
    instant = naive - tzOffsetMs(timeZone, new Date(instant));
  }
  return instant;
}

/** Wall-date key shifted by whole days (handles month/year rollover). */
export function addDaysKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) return dateKey;
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Current hour (0–23) in `timeZone` — drives the time-aware greeting. */
export function orgHourOfDay(timeZone: string, instant: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const hour = parts.find((part) => part.type === 'hour')?.value;
  const parsed = hour === undefined ? Number.NaN : Number(hour);
  return Number.isFinite(parsed) ? parsed % 24 : 0;
}

export interface DashboardDay {
  /** Resolved (validated) IANA timezone actually used. */
  timeZone: string;
  /** Org-local wall dates. */
  todayKey: string;
  tomorrowKey: string;
  /** ISO instants of org-local midnight boundaries, for timestamptz filters. */
  todayStartIso: string;
  tomorrowStartIso: string;
  /** End of the 7-day window: midnight of today + 7 days (org-local). */
  weekEndIso: string;
}

export function useDashboardDay(timeZone: string | null | undefined): DashboardDay {
  return useMemo(() => {
    const resolved = safeTimeZone(timeZone);
    const todayKey = orgDateKey(resolved);
    const tomorrowKey = addDaysKey(todayKey, 1);
    const weekEndKey = addDaysKey(todayKey, 7);
    return {
      timeZone: resolved,
      todayKey,
      tomorrowKey,
      todayStartIso: new Date(orgMidnightMs(resolved, todayKey)).toISOString(),
      tomorrowStartIso: new Date(orgMidnightMs(resolved, tomorrowKey)).toISOString(),
      weekEndIso: new Date(orgMidnightMs(resolved, weekEndKey)).toISOString(),
    };
  }, [timeZone]);
}
