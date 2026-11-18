import { orgDateKey } from '@/hooks/use-dashboard-day';

/**
 * Formats an ISO date (`YYYY-MM-DD`) or ISO timestamp for display in the org
 * timezone (e.g., `"Nov 18"` or `"Nov 18, 2027"` if in another year).
 */
export function formatProjectDate(
  value: string | null | undefined,
  timeZone: string,
  todayKey?: string,
): string {
  if (!value) return 'No due date';
  const dateOnly = value.length === 10 ? value : orgDateKey(timeZone, new Date(value));
  const parsed = Date.parse(`${dateOnly}T12:00:00Z`);
  if (!Number.isFinite(parsed)) return value;

  const currentYear = (todayKey ?? orgDateKey(timeZone)).slice(0, 4);
  const targetYear = dateOnly.slice(0, 4);

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(targetYear !== currentYear ? { year: 'numeric' } : {}),
  }).format(new Date(parsed));
}

/** Formats a `timestamptz` value in the org timezone (e.g. `"Nov 18, 3:45 PM"`). */
export function formatProjectDateTime(
  value: string | null | undefined,
  timeZone: string,
): string {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;

  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(parsed);
}

/** Converts an ISO timestamp into a `YYYY-MM-DDTHH:mm` value for `<input type="datetime-local">`. */
export function toDateTimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Converts a `<input type="datetime-local">` value to UTC ISO string (or `null` when empty). */
export function fromDateTimeLocalValue(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}
