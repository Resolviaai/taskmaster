import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Filter chips — tasks.md §2/§4: h-9 pills, counts inline in the label
 * ("All (12)"), exactly one active. Active = green-100 bg + green-800 text
 * via the theme-adaptive accent tokens (dark mode recomputes both), inactive
 * = surface-muted/text-secondary. Active bg cross-fades 150 ms with no
 * layout shift (§12); the row scrolls horizontally on narrow screens.
 */

export type TaskChipId = 'all' | 'today' | 'overdue' | 'inbox' | 'completed';

export interface TaskChipDef {
  id: TaskChipId;
  label: string;
  /** Exact count when known; the label renders without a count while null. */
  count: number | null;
}

export function TaskFilterChips({
  chips,
  active,
  onChange,
}: {
  chips: TaskChipDef[];
  active: TaskChipId;
  onChange: (id: TaskChipId) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Filter tasks"
      className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {chips.map((chip) => {
        const isActive = chip.id === active;
        return (
          <button
            key={chip.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(chip.id)}
            className={cn(
              'h-9 shrink-0 rounded-full px-4 text-caption transition-colors duration-150 ease-brand',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              isActive
                ? 'bg-accent font-semibold text-accent-foreground'
                : 'bg-secondary font-medium text-muted-foreground hover:text-foreground',
            )}
          >
            {chip.label}
            {chip.count !== null && <span className="tabular-nums"> ({chip.count})</span>}
          </button>
        );
      })}
    </div>
  );
}

/** §7 loading pattern — skeleton chips matching the final shapes. */
export function TaskFilterChipsSkeleton() {
  return (
    <div className="flex gap-2 overflow-hidden" aria-hidden="true">
      {[96, 72, 88, 72, 112].map((width, index) => (
        <Skeleton key={index} className="h-9 shrink-0 rounded-full" style={{ width }} />
      ))}
    </div>
  );
}
