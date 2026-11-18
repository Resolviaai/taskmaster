import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { IconTile, type IconTileProps } from '@/components/ui/icon-tile';
import { Skeleton } from '@/components/ui/skeleton';
import { formatInr } from '@/lib/format';
import { moneyAmount, sortCurrencyRows } from './display';

/**
 * Stat tiles (finance.md §3/§4) — figures with exact labels, NOT navigation
 * shortcuts. Each renders its own skeleton / error+Retry / value; a failed
 * aggregate NEVER renders ₹0, while a successful zero is a legitimate ₹0.
 */

/** Tile fed by a query that yields one NUMERIC string (month flows from the
 * shared summary RPC row — `value` pulls the string out, formatting only). */
export function MoneyStatTile<TData>({
  label,
  caption,
  icon,
  tint,
  query,
  onRetry,
  value,
}: {
  label: string;
  caption?: string;
  icon: ReactNode;
  tint: IconTileProps['tint'];
  query: UseQueryResult<TData, Error>;
  onRetry: () => void;
  /** Extracts the NUMERIC string from the query row (never recomputes it). */
  value: (data: TData) => string;
}) {
  if (query.isPending) {
    return <StatTileSkeleton label={label} icon={icon} tint={tint} />;
  }
  if (query.isError) {
    return (
      <StatTileError label={label} icon={icon} tint={tint} onRetry={onRetry} />
    );
  }
  return (
    <div className="flex min-h-[104px] flex-col gap-2 rounded-md bg-card p-4 shadow-card">
      <IconTile tint={tint} size="sm">
        {icon}
      </IconTile>
      <span className="text-stat text-foreground tabular-nums">{formatInr(value(query.data))}</span>
      <span className="text-meta text-muted-foreground">{label}</span>
      {caption && <span className="text-caption text-faint">{caption}</span>}
    </div>
  );
}

/**
 * Tile fed by per-currency RPC rows (stocks: cash balance, receivables).
 * Every row renders in its OWN currency (INR first, then code order) — no
 * cross-currency totals are ever computed. An empty array is the SQL's way of
 * saying 0 → rendered as 0 in the workspace currency.
 */
export function PerCurrencyStatTile<Row extends { currency: string }>({
  label,
  caption,
  icon,
  tint,
  query,
  fallbackCurrency,
  amountFor,
  onRetry,
}: {
  label: string;
  caption: string;
  icon: ReactNode;
  tint: IconTileProps['tint'];
  query: UseQueryResult<Row[], Error>;
  fallbackCurrency: string;
  amountFor: (row: Row) => string;
  onRetry: () => void;
}) {
  if (query.isPending) {
    return <StatTileSkeleton label={label} icon={icon} tint={tint} />;
  }
  if (query.isError) {
    return <StatTileError label={label} icon={icon} tint={tint} onRetry={onRetry} />;
  }

  const rows = sortCurrencyRows(query.data);
  return (
    <div className="flex min-h-[104px] flex-col gap-2 rounded-md bg-card p-4 shadow-card">
      <IconTile tint={tint} size="sm">
        {icon}
      </IconTile>
      {rows.length === 0 ? (
        <span className="text-stat text-foreground tabular-nums">
          {moneyAmount('0', fallbackCurrency)}
        </span>
      ) : (
        <span className="flex flex-col">
          <span className="text-stat text-foreground tabular-nums">
            {amountFor(rows[0]!)}
          </span>
          {rows.slice(1).map((row) => (
            <span key={row.currency} className="text-meta text-muted-foreground tabular-nums">
              {amountFor(row)}
            </span>
          ))}
        </span>
      )}
      <span className="text-meta text-muted-foreground">{label}</span>
      <span className="text-caption text-faint">{caption}</span>
    </div>
  );
}

function StatTileSkeleton({
  label,
  icon,
  tint,
}: {
  label: string;
  icon: ReactNode;
  tint: IconTileProps['tint'];
}) {
  return (
    <div
      role="status"
      className="flex min-h-[104px] flex-col gap-2 rounded-md bg-card p-4 shadow-card"
    >
      <IconTile tint={tint} size="sm">
        {icon}
      </IconTile>
      <Skeleton className="h-6 w-20" />
      <Skeleton className="h-4 w-24" />
      <span className="sr-only">Loading {label}…</span>
    </div>
  );
}

/** Error tile is a retry button — never a fake zero (§7). */
function StatTileError({
  label,
  icon,
  tint,
  onRetry,
}: {
  label: string;
  icon: ReactNode;
  tint: IconTileProps['tint'];
  onRetry: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onRetry}
      aria-label={`Retry loading ${label}`}
      className="flex min-h-[104px] w-full flex-col gap-2 rounded-md bg-card p-4 text-left shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <IconTile tint="red" size="sm">
        {icon}
      </IconTile>
      <span className="text-stat text-pill-danger-text" aria-hidden="true">
        —
      </span>
      <span className="text-meta text-muted-foreground">{label}</span>
      <span className="inline-flex items-center gap-1 text-caption text-pill-danger-text">
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        Tap to retry
      </span>
    </button>
  );
}
