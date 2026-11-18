import { useState } from 'react';
import { CalendarDays, Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { monthLabel, useIsDesktop } from '@/hooks/use-finance-shared';

/**
 * Month selector pill (finance.md §2/§4): "November 2026 ▾" — a bottom sheet
 * on mobile, a dropdown menu on desktop (≥ 1024px). The list runs from the
 * earliest payment month through the current one, newest first; picking a
 * month re-keys every month-scoped Finance query.
 */
export function MonthPicker({
  month,
  months,
  onChange,
  className,
}: {
  /** Selected month key ('YYYY-MM'). */
  month: string;
  /** Newest-first month keys to offer. */
  months: string[];
  onChange: (month: string) => void;
  className?: string;
}) {
  const isDesktop = useIsDesktop();
  const [sheetOpen, setSheetOpen] = useState(false);
  const triggerLabel = monthLabel(month);
  const pillClass = cn(
    'inline-flex min-h-[44px] items-center gap-2 rounded-full bg-card px-4 text-body font-semibold text-foreground shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    className,
  );

  if (isDesktop) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger className={pillClass} aria-label={`Change month, currently ${triggerLabel}`}>
          <CalendarDays className="h-4 w-4 text-faint" aria-hidden="true" />
          {triggerLabel}
          <ChevronDown className="h-4 w-4 text-faint" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[60vh] overflow-y-auto">
          {months.map((key) => (
            <DropdownMenuItem
              key={key}
              aria-current={key === month ? 'true' : undefined}
              className={key === month ? 'bg-accent font-semibold text-accent-foreground' : undefined}
              onClick={() => onChange(key)}
            >
              <span className="flex-1">{monthLabel(key)}</span>
              {key === month && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setSheetOpen(true)}
        className={pillClass}
        aria-label={`Change month, currently ${triggerLabel}`}
        aria-haspopup="dialog"
        aria-expanded={sheetOpen}
      >
        <CalendarDays className="h-4 w-4 text-faint" aria-hidden="true" />
        {triggerLabel}
        <ChevronDown className="h-4 w-4 text-faint" aria-hidden="true" />
      </button>
      <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)} label="Choose month">
        <ul className="flex flex-col gap-1">
          {months.map((key) => (
            <li key={key}>
              <button
                type="button"
                onClick={() => {
                  onChange(key);
                  setSheetOpen(false);
                }}
                aria-current={key === month ? 'true' : undefined}
                className={cn(
                  'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-sm px-3 py-2.5 text-left text-body transition-colors duration-150 ease-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  key === month
                    ? 'bg-accent font-semibold text-accent-foreground'
                    : 'text-foreground hover:bg-secondary',
                )}
              >
                {monthLabel(key)}
                {key === month && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      </BottomSheet>
    </>
  );
}
