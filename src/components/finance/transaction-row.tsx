import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { IconTile, type IconTileProps } from '@/components/ui/icon-tile';
import { cn } from '@/lib/utils';
import type { FinanceTransaction } from '@/hooks/use-finance-transactions';
import {
  amountClassFor,
  formatDayLabel,
  moneyToneFor,
  paymentStatusBadge,
  paymentTypeLabel,
  signedMoneyAmount,
  type MoneyTone,
} from './display';

/**
 * TransactionRow (finance.md §4) — tinted icon tile by type, label
 * (description, else the type's label), date caption, status chip when
 * ≠ completed, and the signed amount: + green income types, − red outflow
 * types, no sign and neutral styling for transfer / founder / other. The
 * whole row is a 44px+ tap target that opens the transaction detail.
 */

const TRANSACTION_ICON: Record<MoneyTone, { icon: ReactNode; tint: IconTileProps['tint'] }> = {
  positive: { icon: <ArrowDownLeft className="h-5 w-5" aria-hidden="true" />, tint: 'green' },
  negative: { icon: <ArrowUpRight className="h-5 w-5" aria-hidden="true" />, tint: 'red' },
  neutral: { icon: <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />, tint: 'neutral' },
};

export function TransactionRow({
  transaction,
  onOpen,
}: {
  transaction: FinanceTransaction;
  onOpen: (transaction: FinanceTransaction) => void;
}) {
  const tone = moneyToneFor(transaction.paymentType);
  const description = transaction.description?.trim();
  const label = description !== undefined && description.length > 0
    ? description
    : paymentTypeLabel(transaction.paymentType);
  const badge = paymentStatusBadge(transaction.status);
  const { icon, tint } = TRANSACTION_ICON[tone];

  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(transaction)}
        aria-label={`${label}, ${signedMoneyAmount(tone, transaction.amount, transaction.currency)}, ${formatDayLabel(transaction.paymentDate)}${badge ? `, ${badge.label}` : ''}. Open details.`}
        className="flex min-h-[44px] w-full items-center gap-3 rounded-md bg-card p-3 text-left shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <IconTile tint={tint} size="sm">
          {icon}
        </IconTile>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-body font-semibold text-foreground">{label}</span>
          <span className="text-meta text-faint">{formatDayLabel(transaction.paymentDate)}</span>
        </span>
        {badge && <Badge variant={badge.variant}>{badge.label}</Badge>}
        <span
          className={cn(
            'shrink-0 whitespace-nowrap text-body font-semibold tabular-nums',
            amountClassFor(tone),
          )}
        >
          {signedMoneyAmount(tone, transaction.amount, transaction.currency)}
        </span>
      </button>
    </li>
  );
}
