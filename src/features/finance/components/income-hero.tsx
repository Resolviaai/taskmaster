import * as React from 'react';
import { ChevronDown } from 'lucide-react';

import { Money } from '@/components/common';
import { compareDecimalStrings } from '@/lib/api';
import type { CurrencyTotal, DailyIncomePoint } from '@/services/finance.service';
import type { MonthWindow } from '@/schemas/finance.schema';

export interface IncomeHeroProps {
  month: MonthWindow;
  isCurrentMonth: boolean;
  incomeReceived: string;
  defaultCurrency: string;
  incomeByCurrency: CurrencyTotal[];
  dailyPoints: DailyIncomePoint[];
  onOpenMonthPicker: () => void;
}

/**
 * Generates a smooth SVG path (Catmull-Rom → cubic Bezier) for the daily
 * cumulative income curve, using display-only normalized coordinates.
 */
function buildSmoothAreaPaths(
  points: readonly DailyIncomePoint[],
  width: number,
  height: number,
): { linePath: string; areaPath: string; peakIndex: number; hasIncome: boolean } {
  const padTop = 10;
  const padBottom = 6;
  const usableHeight = height - padTop - padBottom;

  if (points.length === 0) {
    const flatY = height - padBottom;
    return {
      linePath: `M 0 ${flatY} L ${width} ${flatY}`,
      areaPath: `M 0 ${flatY} L ${width} ${flatY} L ${width} ${height} L 0 ${height} Z`,
      peakIndex: -1,
      hasIncome: false,
    };
  }

  // Convert display coordinates (never used for money arithmetic)
  const values = points.map((p) => {
    const v = Number.parseFloat(p.cumulativeAmount);
    return Number.isFinite(v) && v > 0 ? v : 0;
  });
  const maxVal = values.reduce((acc, v) => (v > acc ? v : acc), 0);
  const hasIncome = maxVal > 0;

  // Sample down to ~14 evenly spaced control points for a clean, organic wave matching Reference Screen 4
  const step = Math.max(1, Math.floor(values.length / 12));
  const sampled: { x: number; y: number; rawIdx: number }[] = [];
  for (let i = 0; i < values.length; i += step) {
    const x = values.length === 1 ? width : (i / (values.length - 1)) * width;
    const ratio = hasIncome ? values[i]! / maxVal : 0;
    const y = padTop + usableHeight * (1 - ratio * 0.88);
    sampled.push({ x, y, rawIdx: i });
  }
  const lastIdx = values.length - 1;
  if (sampled[sampled.length - 1]?.rawIdx !== lastIdx) {
    const ratio = hasIncome ? values[lastIdx]! / maxVal : 0;
    sampled.push({
      x: width,
      y: padTop + usableHeight * (1 - ratio * 0.88),
      rawIdx: lastIdx,
    });
  }

  if (sampled.length === 1) {
    const p0 = sampled[0]!;
    return {
      linePath: `M 0 ${p0.y} L ${width} ${p0.y}`,
      areaPath: `M 0 ${p0.y} L ${width} ${p0.y} L ${width} ${height} L 0 ${height} Z`,
      peakIndex: lastIdx,
      hasIncome,
    };
  }

  // Smooth monotone-ish cubic Bezier curve
  let linePath = `M ${sampled[0]!.x.toFixed(1)} ${sampled[0]!.y.toFixed(1)}`;
  for (let i = 0; i < sampled.length - 1; i += 1) {
    const p0 = sampled[i]!;
    const p1 = sampled[i + 1]!;
    const midX = ((p0.x + p1.x) / 2).toFixed(1);
    linePath += ` C ${midX} ${p0.y.toFixed(1)}, ${midX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
  return { linePath, areaPath, peakIndex: lastIdx, hasIncome };
}

/**
 * Finance Hero Card — matches Reference Screen 4 (`reference-four-screens.jpeg`):
 * Deep forest green (#1D3B2A → #142A1E), radius-lg (24px), month selector pill,
 * large white tabular-nums Income received amount, and smooth green cumulative
 * area chart.
 */
export function IncomeHero({
  month,
  isCurrentMonth,
  incomeReceived,
  defaultCurrency,
  incomeByCurrency,
  dailyPoints,
  onOpenMonthPicker,
}: IncomeHeroProps) {
  const gradientId = React.useId();
  const chartWidth = 280;
  const chartHeight = 112;

  const { linePath, areaPath, hasIncome } = React.useMemo(
    () => buildSmoothAreaPaths(dailyPoints, chartWidth, chartHeight),
    [dailyPoints],
  );

  // Determine honest primary currency display
  const primaryTotal = React.useMemo(() => {
    if (incomeByCurrency.length === 1) {
      return {
        amount: incomeByCurrency[0]!.amount,
        currency: incomeByCurrency[0]!.currency,
      };
    }
    const matchingDefault = incomeByCurrency.find((c) => c.currency === defaultCurrency);
    if (matchingDefault) {
      return {
        amount: matchingDefault.amount,
        currency: matchingDefault.currency,
      };
    }
    return {
      amount: incomeReceived,
      currency: defaultCurrency,
    };
  }, [incomeByCurrency, defaultCurrency, incomeReceived]);

  const extraCurrencies = incomeByCurrency.filter(
    (c) => c.currency !== primaryTotal.currency && compareDecimalStrings(c.amount, '0') > 0,
  );

  const monthChipLabel = isCurrentMonth ? `This Month (${month.shortLabel})` : month.shortLabel;

  return (
    <section
      aria-label="Income received summary"
      className="relative overflow-hidden rounded-lg bg-gradient-to-br from-green-900 via-green-900 to-green-950 p-4 text-white shadow-card ring-1 ring-inset ring-white/10 sm:p-5 md:p-6"
    >
      {/* Subtle ambient depth glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-green-500/20 blur-3xl"
      />

      <div className="relative z-10 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="relative z-10 min-w-0 space-y-1.5 pb-6 sm:space-y-2.5 sm:pb-0">
          <button
            type="button"
            onClick={onOpenMonthPicker}
            aria-label={`Change month, currently ${month.label}`}
            className="inline-flex min-h-[44px] -ml-1.5 items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-[13px] font-medium text-white/90 transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-300"
          >
            <span>{monthChipLabel}</span>
            <ChevronDown className="h-4 w-4 text-white/75" aria-hidden="true" />
          </button>

          <div>
            <p className="text-hero tracking-tight text-white">
              <Money
                amount={primaryTotal.amount}
                currency={primaryTotal.currency}
                format="full"
                sign="none"
                srContext={`income received in ${month.label}`}
              />
            </p>
            <p className="mt-1 text-meta text-white/80">
              Income received · {month.label} (cash basis)
            </p>
          </div>

          {extraCurrencies.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {extraCurrencies.map((item) => (
                <span
                  key={item.currency}
                  className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-0.5 text-[12px] font-semibold text-green-200 tabular-nums"
                >
                  +{' '}
                  <Money
                    amount={item.amount}
                    currency={item.currency}
                    sign="none"
                    className="ml-0.5"
                  />
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {/* Daily cumulative received income area chart (tucked along bottom on mobile to match Reference Screen 4 ~160-180px height) */}
        <div className="pointer-events-none absolute -bottom-4 -right-4 h-20 w-44 opacity-70 sm:pointer-events-auto sm:static sm:h-28 sm:w-56 sm:shrink-0 sm:opacity-100 md:w-64">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={
              hasIncome
                ? `Daily cumulative received income trend for ${month.label}`
                : `No received income recorded yet in ${month.label}`
            }
            className="h-full w-full overflow-visible"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4CA964" stopOpacity="0.65" />
                <stop offset="65%" stopColor="#78BD7E" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#C9E4C5" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <path d={areaPath} fill={`url(#${gradientId})`} />
            <path
              d={linePath}
              fill="none"
              stroke={hasIncome ? '#A5D1A0' : 'rgba(255,255,255,0.28)'}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="pointer-events-none hidden sm:inline absolute bottom-0 right-0 text-[12px] font-medium text-white/70">
            {hasIncome ? 'Cumulative daily inflow' : 'No inflow yet'}
          </span>
        </div>
      </div>
    </section>
  );
}
