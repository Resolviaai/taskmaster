import * as React from 'react';

import { cn } from '@/lib/utils';

export type MoneySignMode = 'auto' | 'positive' | 'negative' | 'none';
export type MoneyFormatMode = 'full' | 'compact';

export interface MoneyProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** PostgreSQL NUMERIC string (or pre-aggregated display number). Never used for arithmetic here. */
  amount: string | number | null | undefined;
  /** ISO-4217 currency code (defaults to 'INR'). */
  currency?: string;
  /** Full Indian lakh grouping (₹25,00,000) vs compact tiles (₹41.6K). */
  format?: MoneyFormatMode;
  /** Explicit sign display and semantic color tone (DESIGN-SYSTEM.md §2.7). */
  sign?: MoneySignMode;
  /** Decimal digits for full format (defaults to 0 when integer, 2 when fractional, or explicit). */
  decimals?: 0 | 2;
  /** Right-align digits for numeric tables/columns. */
  alignRight?: boolean;
  /** Optional screen-reader context suffix (e.g., "client payment, today"). */
  srContext?: string;
}

const CURRENCY_SPOKEN: Record<string, string> = {
  INR: 'rupees',
  USD: 'US dollars',
  EUR: 'euros',
  GBP: 'pounds',
};

function currencySymbol(currency: string): string {
  try {
    const parts = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value ?? `${currency} `;
  } catch {
    return `${currency} `;
  }
}

function parseDisplayParts(raw: string | number): { negative: boolean; absNum: number; hasFraction: boolean } | null {
  const str = typeof raw === 'number' ? String(raw) : raw.trim().replace(/\u2212/g, '-');
  if (!str) return null;
  const num = Number.parseFloat(str);
  if (!Number.isFinite(num)) return null;
  const dotIdx = str.indexOf('.');
  const fracDigits = dotIdx >= 0 ? str.slice(dotIdx + 1).replace(/0+$/, '') : '';
  return {
    negative: num < 0,
    absNum: Math.abs(num),
    hasFraction: fracDigits.length > 0,
  };
}

function formatCompactIndian(absNum: number, currency: string): string {
  const sym = currencySymbol(currency);
  const formatScaled = (val: number, suffix: string) => {
    const fixed = val >= 100 ? Math.round(val).toString() : val.toFixed(1).replace(/\.0$/, '');
    return `${sym}${fixed}${suffix}`;
  };

  if (currency === 'INR') {
    if (absNum >= 10_000_000) return formatScaled(absNum / 10_000_000, 'Cr');
    if (absNum >= 100_000) return formatScaled(absNum / 100_000, 'L');
    if (absNum >= 1_000) return formatScaled(absNum / 1_000, 'K');
  } else {
    if (absNum >= 1_000_000_000) return formatScaled(absNum / 1_000_000_000, 'B');
    if (absNum >= 1_000_000) return formatScaled(absNum / 1_000_000, 'M');
    if (absNum >= 1_000) return formatScaled(absNum / 1_000, 'K');
  }

  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(absNum);
}

/**
 * Canonical money renderer (DESIGN-SYSTEM.md §2.7 & §13):
 * - Indian lakh grouping (`en-IN`) for INR, compact tiles (`₹41.6K`, `₹2.5L`)
 * - Always renders explicit `+` / `−` when signed (never color alone)
 * - Uses `tabular-nums` for vertical alignment
 * - Announces sign first for screen readers ("plus 12,200 rupees")
 */
export function Money({
  amount,
  currency = 'INR',
  format = 'full',
  sign = 'none',
  decimals,
  alignRight = false,
  srContext,
  className,
  ...props
}: MoneyProps) {
  if (amount === null || amount === undefined || amount === '') {
    return (
      <span
        className={cn('tabular-nums text-faint', alignRight && 'block text-right', className)}
        {...props}
      >
        —
      </span>
    );
  }

  const parsed = parseDisplayParts(amount);
  if (!parsed) {
    return (
      <span
        className={cn('tabular-nums text-faint', alignRight && 'block text-right', className)}
        {...props}
      >
        —
      </span>
    );
  }

  const { negative, absNum, hasFraction } = parsed;
  const resolvedDecimals = decimals ?? (hasFraction ? 2 : 0);

  let effectiveDirection: 'positive' | 'negative' | 'neutral' = 'neutral';
  if (sign === 'positive') {
    effectiveDirection = absNum === 0 ? 'neutral' : 'positive';
  } else if (sign === 'negative') {
    effectiveDirection = absNum === 0 ? 'neutral' : 'negative';
  } else if (sign === 'auto') {
    if (negative) effectiveDirection = 'negative';
    else if (absNum > 0) effectiveDirection = 'positive';
  }

  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const formattedMagnitude =
    format === 'compact'
      ? formatCompactIndian(absNum, currency)
      : new Intl.NumberFormat(locale, {
          style: 'currency',
          currency,
          minimumFractionDigits: resolvedDecimals,
          maximumFractionDigits: resolvedDecimals,
        }).format(absNum);

  const visualPrefix =
    effectiveDirection === 'positive'
      ? '+ '
      : effectiveDirection === 'negative'
        ? '− '
        : negative && sign === 'none'
          ? '−'
          : '';

  const colorClass =
    effectiveDirection === 'positive'
      ? 'text-pill-success-text font-medium'
      : effectiveDirection === 'negative'
        ? 'text-pill-danger-text font-medium'
        : '';

  const spokenSign =
    effectiveDirection === 'positive'
      ? 'plus '
      : effectiveDirection === 'negative' || negative
        ? 'minus '
        : '';
  const spokenNumber = new Intl.NumberFormat(locale, {
    minimumFractionDigits: resolvedDecimals,
    maximumFractionDigits: resolvedDecimals,
  }).format(absNum);
  const spokenCurrency = CURRENCY_SPOKEN[currency] ?? currency;
  const ariaLabel = `${spokenSign}${spokenNumber} ${spokenCurrency}${srContext ? `, ${srContext}` : ''}`;

  return (
    <span
      aria-label={ariaLabel}
      className={cn(
        'font-mono tabular-nums whitespace-nowrap',
        colorClass,
        alignRight && 'block text-right',
        className,
      )}
      {...props}
    >
      {visualPrefix}
      {formattedMagnitude}
    </span>
  );
}
