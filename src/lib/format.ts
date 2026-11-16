/**
 * Presentation-only formatting helpers shared by the shell and pages.
 *
 * Money rule (AGENTS.md + DESIGN-SYSTEM.md §15): aggregation NEVER happens in
 * JS. These helpers format NUMERIC values that SQL already aggregated; the
 * string is parsed to a number purely for locale rendering and is never
 * re-combined arithmetically (no sums, deltas or percentages client-side).
 */

/** Formats a NUMERIC value (string from supabase) as INR, e.g. ₹1,23,450. */
export function formatInr(amount: string | number, opts: { decimals?: 0 | 2 } = {}): string {
  const value = typeof amount === 'number' ? amount : Number.parseFloat(amount);
  if (!Number.isFinite(value)) return '₹—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: opts.decimals ?? 0,
    maximumFractionDigits: opts.decimals ?? 0,
  }).format(value);
}

/** Initials for monogram avatars: "Rohit Bag" → "RB", falls back to email. */
export function initialsOf(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.split('@')[0] || '';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '—';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0]! + parts[parts.length - 1]![0]!).toUpperCase();
}
