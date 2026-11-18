import * as React from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Skeleton } from '@/components/ui/skeleton';
import { monthLabel, monthEndKey, isValidMonthKey } from '@/hooks/use-finance-shared';
import type { MonthSummary, IncomeSeriesPoint } from '@/hooks/use-finance-summary';
import { formatInr } from '@/lib/format';
import { SectionError } from './primitives';

/**
 * IncomeHero (finance.md §2/§4) — deep green-900→green-950 gradient card,
 * radius-lg: "Income received" + the month, the large white total (the RPC's
 * income_received NUMERIC string via formatInr — never recomputed) and a
 * hand-rolled SVG area chart of the SQL cumulative series.
 *
 * Chart rules: the `cumulative` column is plotted AS-IS (values are parsed
 * only for pixel geometry, never re-combined or displayed); the x scale is the
 * day of month, so gaps between income days render flat. One point and an
 * empty series are both safe — empty renders a calm "no income yet" line while
 * the (legitimate) ₹0 total stays visible.
 */
export function IncomeHero({
  month,
  summary,
  series,
  onRetry,
}: {
  month: string;
  summary: UseQueryResult<MonthSummary, Error>;
  series: UseQueryResult<IncomeSeriesPoint[], Error>;
  onRetry: () => void;
}) {
  if (summary.isPending || series.isPending) {
    return (
      <div
        role="status"
        className="relative min-h-[196px] overflow-hidden rounded-lg bg-gradient-to-br from-green-900 to-green-950 p-5 shadow-card"
      >
        <div className="flex items-start justify-between gap-3">
          <Skeleton className="h-4 w-28 bg-white/30" />
          <Skeleton className="h-6 w-24 rounded-full bg-white/30" />
        </div>
        <Skeleton className="mt-4 h-10 w-48 bg-white/30" />
        <Skeleton className="mt-5 h-16 w-full bg-white/20" />
        <span className="sr-only">Loading income received…</span>
      </div>
    );
  }

  if (summary.isError || series.isError) {
    // A failed aggregate is an error card with Retry — NEVER ₹0 (§7).
    return (
      <SectionError
        message="Income received for this month couldn't be loaded."
        onRetry={onRetry}
      />
    );
  }

  const amount = summary.data.incomeReceived;
  const points = series.data;
  const ariaSummary = `Area chart of cumulative income received in ${monthLabel(
    month,
  )}. Total ${formatInr(amount)}.`;

  return (
    <section
      aria-label={`Income received for ${monthLabel(month)}`}
      className="relative overflow-hidden rounded-lg bg-gradient-to-br from-green-900 to-green-950 p-5 shadow-card"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-caption text-white/70">Income received</p>
        <span className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-caption text-white">
          {monthLabel(month)}
        </span>
      </div>
      <p className="mt-1 text-hero text-white tabular-nums">{formatInr(amount)}</p>
      <div className="mt-4">
        {points.length === 0 ? (
          <p
            role="img"
            aria-label={ariaSummary}
            className="flex h-20 items-center justify-center rounded-sm border-b border-dashed border-white/25 text-meta text-white/70"
          >
            No income yet this month
          </p>
        ) : (
          <IncomeAreaChart points={points} month={month} ariaLabel={ariaSummary} />
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Area chart — hand-rolled SVG (no chart library)                      */
/* ------------------------------------------------------------------ */

const CHART_WIDTH = 300;
const CHART_HEIGHT = 80;
const CHART_TOP = 8;
const CHART_BASELINE = CHART_HEIGHT - 8;

function IncomeAreaChart({
  points,
  month,
  ariaLabel,
}: {
  points: IncomeSeriesPoint[];
  month: string;
  ariaLabel: string;
}) {
  const gradientId = useChartGradientId();

  // X = day of month across the full month width (sparse days stay in place).
  const daysInMonth = isValidMonthKey(month)
    ? Number(monthEndKey(month).slice(8, 10))
    : 30;
  const xFor = (day: number): number =>
    ((day - 1) / Math.max(daysInMonth - 1, 1)) * CHART_WIDTH;

  // Y scale from the data max (pixel geometry only — never shown as money).
  let yMax = 0;
  for (const point of points) {
    const value = Number.parseFloat(point.cumulative);
    if (Number.isFinite(value) && value > yMax) yMax = value;
  }
  const yFor = (value: number): number => {
    if (!Number.isFinite(value) || value < 0 || yMax <= 0) return CHART_BASELINE;
    return CHART_BASELINE - (value / yMax) * (CHART_BASELINE - CHART_TOP);
  };

  const coords = points.map((point) => ({
    x: xFor(Number(point.day.slice(8, 10))),
    y: yFor(Number.parseFloat(point.cumulative)),
  }));
  // Cumulative is 0 before the first income day — draw the flat baseline in.
  if (coords.length > 0 && coords[0]!.x > 0) {
    coords.unshift({ x: 0, y: CHART_BASELINE });
  }

  const last = coords[coords.length - 1]!;
  const line = coords.map((coord) => `${coord.x.toFixed(2)},${coord.y.toFixed(2)}`).join(' ');
  const area = `M 0,${CHART_BASELINE} L ${line} L ${last.x.toFixed(2)},${CHART_BASELINE} Z`;

  return (
    <svg
      viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={ariaLabel}
      className="h-20 w-full"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4CA964" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#C9E4C5" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      {/* flat baseline for orientation */}
      <line
        x1="0"
        x2={CHART_WIDTH}
        y1={CHART_BASELINE}
        y2={CHART_BASELINE}
        stroke="rgba(255,255,255,0.25)"
        strokeWidth={1}
        strokeDasharray="3 4"
        vectorEffect="non-scaling-stroke"
      />
      <path d={area} fill={`url(#${gradientId})`} stroke="none" />
      <polyline
        points={line}
        fill="none"
        stroke="#A5D1A0"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Stable per-mount gradient id (two heroes must not share a gradient def). */
function useChartGradientId(): string {
  const [id] = React.useState(
    () => `income-hero-gradient-${Math.random().toString(36).slice(2, 10)}`,
  );
  return id;
}
