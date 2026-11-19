import { cn } from '@/lib/utils';

export interface FilterChipOption<T extends string = string> {
  value: T;
  label: string;
  /** Optional inline count, rendered as `All (2)` per DESIGN-SYSTEM.md §7. */
  count?: number;
  disabled?: boolean;
}

export interface FilterChipsProps<T extends string = string> {
  options: readonly FilterChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible label for the filter group. */
  ariaLabel?: string;
  /**
   * Visual tone for active chips:
   * - `lime` (default): matches reference-four-screens.jpeg (`#C9E97E` + `#1D3B2A`)
   * - `accent`: soft green-100 / green-800 tint
   * - `primary`: solid brand primary anchor (`#1D3B2A` light / `#2B7A44` dark)
   */
  activeTone?: 'lime' | 'accent' | 'primary';
  className?: string;
}

/**
 * Horizontal scrollable filter pill bar (DESIGN-SYSTEM.md §7 & reference Tasks/Clients).
 * Enforces ≥ 44px touch targets with smooth 150ms cross-fade and zero layout shift.
 */
export function FilterChips<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel = 'Filter options',
  activeTone = 'lime',
  className,
}: FilterChipsProps<T>) {
  const activeClass =
    activeTone === 'primary'
      ? 'bg-primary text-primary-foreground shadow-card font-semibold'
      : activeTone === 'lime'
        ? 'bg-lime-300 text-green-900 shadow-card dark:bg-primary dark:text-primary-foreground dark:shadow-brand font-semibold'
        : 'bg-accent text-accent-foreground border border-accent/40 shadow-sm font-semibold';

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap md:overflow-x-visible md:pb-0',
        className,
      )}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isActive}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-all duration-150 ease-brand active:scale-[0.98] motion-reduce:transition-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              'disabled:cursor-not-allowed disabled:opacity-50',
              isActive
                ? activeClass
                : 'border border-border/60 bg-secondary/70 text-muted-foreground hover:border-border hover:bg-secondary hover:text-foreground',
            )}
          >
            <span>{option.label}</span>
            {typeof option.count === 'number' ? (
              <span className="ml-1.5 font-mono text-[11px] tabular-nums opacity-90">({option.count})</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
