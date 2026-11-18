import { Check, Calendar } from 'lucide-react';

import { ModalSheet } from '@/components/common';
import { cn } from '@/lib/utils';
import type { MonthWindow } from '@/schemas/finance.schema';

export interface MonthPickerSheetProps {
  open: boolean;
  onClose: () => void;
  selectedMonthKey: string;
  currentMonthKey: string;
  months: MonthWindow[];
  organizationName?: string | null;
  timeZone?: string | null;
  onSelect: (monthKey: string) => void;
}

export function MonthPickerSheet({
  open,
  onClose,
  selectedMonthKey,
  currentMonthKey,
  months,
  organizationName,
  timeZone,
  onSelect,
}: MonthPickerSheetProps) {
  const workspaceLabel = organizationName?.trim() || 'your workspace';
  const tzLabel = timeZone?.trim() || 'Asia/Kolkata';

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Select month"
      description={`Monthly flow metrics use ${workspaceLabel}'s ${tzLabel} calendar boundaries.`}
      size="md"
    >
      <ul className="space-y-1.5" role="listbox" aria-label="Available months">
        {months.map((m) => {
          const isSelected = m.monthKey === selectedMonthKey;
          const isCurrent = m.monthKey === currentMonthKey;
          return (
            <li key={m.monthKey}>
              <button
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onSelect(m.monthKey);
                  onClose();
                }}
                className={cn(
                  'flex min-h-[48px] w-full items-center justify-between rounded-sm px-3.5 py-2.5 text-left transition-colors duration-150',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isSelected
                    ? 'bg-accent text-accent-foreground font-semibold'
                    : 'text-foreground hover:bg-secondary',
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span className="text-body">{m.label}</span>
                  {isCurrent ? (
                    <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-pill-success-text dark:bg-green-500/20">
                      Current
                    </span>
                  ) : null}
                </span>
                {isSelected ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </ModalSheet>
  );
}
