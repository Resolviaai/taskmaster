/**
 * Presentation-only formatting helpers shared by the shell and pages.
 *
 * Money rule (AGENTS.md + DESIGN-SYSTEM.md §2.7 & §15): aggregation NEVER
 * happens in JS. These helpers format PostgreSQL NUMERIC strings using pure
 * string / BigInt manipulation — ZERO `parseFloat` or IEEE-754 floating point,
 * preserving paise safely and supporting Indian lakh grouping and compact tiles.
 */

export interface FormatInrOptions {
  /**
   * Decimal places for full formatting:
   * - omitted: preserves 2 decimal places when fractional paise are non-zero, 0 when whole rupees.
   * - `0`: half-up rounds to whole rupees.
   * - `2`: always renders 2 decimal places.
   */
  decimals?: 0 | 2;
  /** Compact Indian notation for dense stat tiles (e.g. ₹41.6K, ₹2.5L, ₹1.2Cr). */
  compact?: boolean;
}

const DECIMAL_PATTERN = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/;

interface ParsedRawDecimal {
  negative: boolean;
  intDigits: string;
  fracDigits: string;
  rawValue: bigint;
  rawScale: number;
}

function parseRawDecimal(amount: string | number): ParsedRawDecimal | null {
  if (typeof amount === 'number' && !Number.isFinite(amount)) return null;
  const normalized = (typeof amount === 'number' ? String(amount) : amount)
    .trim()
    .replace(/\u2212/g, '-');
  if (!normalized) return null;

  const match = DECIMAL_PATTERN.exec(normalized);
  if (!match) return null;

  const negative = match[1] === '-';
  const rawInt = match[2] ?? '0';
  const fracDigits = match[3] ?? match[4] ?? '';
  const intDigits = rawInt.replace(/^0+(?=\d)/, '') || '0';
  const rawValue = BigInt(`${intDigits}${fracDigits}`);

  return {
    negative: rawValue === 0n ? false : negative,
    intDigits,
    fracDigits,
    rawValue,
    rawScale: fracDigits.length,
  };
}

function rescaleBigInt(value: bigint, fromScale: number, toScale: number): bigint {
  if (fromScale === toScale) return value;
  if (toScale > fromScale) {
    return value * 10n ** BigInt(toScale - fromScale);
  }
  const divisor = 10n ** BigInt(fromScale - toScale);
  return (value + divisor / 2n) / divisor;
}

/** Groups an integer digit string with Indian lakh/crore commas: "2500000" → "25,00,000". */
export function groupIndianDigits(digits: string): string {
  const clean = digits.replace(/^0+(?=\d)/, '') || '0';
  if (clean.length <= 3) return clean;
  const lastThree = clean.slice(-3);
  const rest = clean.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

function formatTenthsCompact(tenths: bigint, suffix: string, compactWholeAbove100 = true): string {
  const whole = tenths / 10n;
  const rem = tenths % 10n;
  if (compactWholeAbove100 && whole >= 100n) {
    const roundedWhole = rem >= 5n ? whole + 1n : whole;
    return `${roundedWhole.toString()}${suffix}`;
  }
  if (rem === 0n) return `${whole.toString()}${suffix}`;
  return `${whole.toString()}.${rem.toString()}${suffix}`;
}

function formatCompactInrMagnitude(parsed: ParsedRawDecimal): string | null {
  // Work in paise (scale 2) using exact BigInt arithmetic.
  const paise = rescaleBigInt(parsed.rawValue, parsed.rawScale, 2);
  const CRORE_PAISE = 1_000_000_000n; // 1,00,00,000 * 100
  const LAKH_PAISE = 10_000_000n; // 1,00,000 * 100
  const THOUSAND_PAISE = 100_000n; // 1,000 * 100

  if (paise >= CRORE_PAISE) {
    const tenths = (paise * 10n + CRORE_PAISE / 2n) / CRORE_PAISE;
    return `₹${formatTenthsCompact(tenths, 'Cr', true)}`;
  }

  if (paise >= LAKH_PAISE) {
    const tenths = (paise * 10n + LAKH_PAISE / 2n) / LAKH_PAISE;
    if (tenths >= 1000n) {
      // 99.99L rounded to 100.0L promotes cleanly to 1Cr.
      return '₹1Cr';
    }
    return `₹${formatTenthsCompact(tenths, 'L', false)}`;
  }

  if (paise >= THOUSAND_PAISE) {
    const tenths = (paise * 10n + THOUSAND_PAISE / 2n) / THOUSAND_PAISE;
    if (tenths >= 1000n) {
      // 99.99K rounded to 100.0K promotes cleanly to 1L.
      return '₹1L';
    }
    return `₹${formatTenthsCompact(tenths, 'K', false)}`;
  }

  return null;
}

function formatFullMagnitude(
  parsed: ParsedRawDecimal,
  decimals?: 0 | 2,
  indianGrouping = true,
): {
  formatted: string;
  isZero: boolean;
} {
  const hasNonZeroFraction = /[1-9]/.test(parsed.fracDigits);
  const targetDecimals: 0 | 2 = decimals ?? (hasNonZeroFraction ? 2 : 0);
  const scaled = rescaleBigInt(parsed.rawValue, parsed.rawScale, targetDecimals);
  const group = (digits: string) =>
    indianGrouping
      ? groupIndianDigits(digits)
      : (digits.replace(/^0+(?=\d)/, '') || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  if (targetDecimals === 0) {
    return {
      formatted: group(scaled.toString()),
      isZero: scaled === 0n,
    };
  }

  const padded = scaled.toString().padStart(targetDecimals + 1, '0');
  const outInt = padded.slice(0, -targetDecimals);
  const outFrac = padded.slice(-targetDecimals);
  return {
    formatted: `${group(outInt)}.${outFrac}`,
    isZero: scaled === 0n,
  };
}

/**
 * Formats a NUMERIC value (string from Supabase) as INR using pure string /
 * BigInt math:
 * - Full: `formatInr('2500000')` → `"₹25,00,000"`, `formatInr('1234.75')` → `"₹1,234.75"`
 * - Compact: `formatInr('41600', { compact: true })` → `"₹41.6K"`
 */
export function formatInr(amount: string | number, opts: FormatInrOptions = {}): string {
  const parsed = parseRawDecimal(amount);
  if (!parsed) return '₹—';

  if (opts.compact) {
    const compactMag = formatCompactInrMagnitude(parsed);
    if (compactMag !== null) {
      return parsed.negative ? `−${compactMag}` : compactMag;
    }
  }

  const { formatted, isZero } = formatFullMagnitude(parsed, opts.decimals, true);
  const sign = parsed.negative && !isZero ? '−' : '';
  return `${sign}₹${formatted}`;
}

const CURRENCY_SPOKEN: Readonly<Record<string, string>> = {
  INR: 'rupees',
  USD: 'US dollars',
  EUR: 'euros',
  GBP: 'pounds',
};

/**
 * Pure-string screen-reader money announcement per DESIGN-SYSTEM.md §13:
 * sign first ("plus 12,200 rupees, Client payment, 13 Nov").
 */
export function formatMoneySrLabel(
  amount: string,
  currency: string,
  tone: 'positive' | 'negative' | 'neutral',
  context?: string,
): string {
  const parsed = parseRawDecimal(amount);
  const code = currency.trim().toUpperCase();
  const spokenCurrency = CURRENCY_SPOKEN[code] ?? code;
  const signWord =
    tone === 'positive'
      ? 'plus '
      : tone === 'negative' || parsed?.negative
        ? 'minus '
        : '';

  if (!parsed) {
    return `${signWord}unavailable ${spokenCurrency}${context ? `, ${context}` : ''}`;
  }

  const { formatted } = formatFullMagnitude(parsed, undefined, code === 'INR');
  return `${signWord}${formatted} ${spokenCurrency}${context ? `, ${context}` : ''}`;
}

/** Initials for monogram avatars: "Rohit Bag" → "RB", falls back to email. */
export function initialsOf(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.split('@')[0] || '';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '—';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0]! + parts[parts.length - 1]![0]!).toUpperCase();
}
