import { addDaysKey } from '@/hooks/use-dashboard-day';

/** Shared styled `<select>` class matching Input tokens (DESIGN-SYSTEM.md §7). */
export const FINANCE_SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-secondary/40 px-3.5 text-body text-foreground transition-colors duration-150 focus:bg-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

/** Compact filter select class with ≥44px touch height. */
export const FINANCE_FILTER_SELECT_CLASS =
  'h-11 rounded-full border border-input bg-secondary/40 px-4 text-[13px] font-medium text-foreground shadow-card transition-colors duration-150 focus:bg-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring';

/** Shared styled `<textarea>` class matching Input tokens. */
export const FINANCE_TEXTAREA_CLASS =
  'flex min-h-[88px] w-full rounded-sm border border-input bg-secondary/40 px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:bg-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

/** Formats a YYYY-MM-DD wall date cleanly: "Today", "Yesterday", or "13 Nov". */
export function formatFinanceDateLabel(dateKey: string | null | undefined, todayKey: string): string {
  if (!dateKey) return '—';
  if (dateKey === todayKey) return 'Today';
  if (dateKey === addDaysKey(todayKey, -1)) return 'Yesterday';
  const instant = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(instant.getTime())) return dateKey;
  const currentYear = todayKey.slice(0, 4);
  const sameYear = dateKey.slice(0, 4) === currentYear;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(instant);
}

/** Formats a full readable date like "13 Nov 2026". */
export function formatFullDate(dateKey: string | null | undefined): string {
  if (!dateKey) return '—';
  const instant = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(instant.getTime())) return dateKey;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(instant);
}

/** Formats a raw numeric string with Indian grouping preview while typing. */
export function formatAmountGroupingHint(raw: string, currency: string): string | null {
  const clean = raw.trim();
  if (!clean || !/^\d+(?:\.\d{1,4})?$/.test(clean)) return null;
  const num = Number.parseFloat(clean);
  if (!Number.isFinite(num) || num <= 0) return null;
  const code = (currency || 'INR').trim().toUpperCase();
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  const hasFraction = clean.includes('.');
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: hasFraction ? 2 : 0,
    }).format(num);
  } catch {
    return `${code} ${clean}`;
  }
}
