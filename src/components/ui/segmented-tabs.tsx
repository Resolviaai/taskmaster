import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SegmentedTabItem<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  count?: number;
  disabled?: boolean;
}

export interface SegmentedTabsProps<T extends string = string> {
  tabs: readonly SegmentedTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Standard Segmented Tab Switcher (The Jensen Huang SaaS Grid & Studio Standard).
 * Enforces crisp 4-layer elevation: sits on Layer 2 (well) with active Layer 1 (elevated card).
 */
export function SegmentedTabs<T extends string = string>({
  tabs,
  value,
  onChange,
  ariaLabel = 'Navigation tabs',
  className,
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border/70 bg-secondary/80 p-1 shrink-0 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className,
      )}
    >
      {tabs.map((tab) => {
        const isActive = tab.value === value;
        const Icon = tab.icon;

        return (
          <button
            key={tab.value}
            role="tab"
            type="button"
            aria-selected={isActive}
            disabled={tab.disabled}
            onClick={() => onChange(tab.value)}
            className={cn(
              'inline-flex min-h-[38px] items-center gap-2 whitespace-nowrap rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-all duration-150 ease-brand active:scale-[0.98] motion-reduce:transition-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
              'disabled:cursor-not-allowed disabled:opacity-50',
              isActive
                ? 'border border-border/80 bg-card font-semibold text-foreground shadow-sm'
                : 'border border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            {Icon ? <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> : null}
            <span>{tab.label}</span>
            {typeof tab.count === 'number' ? (
              <span
                className={cn(
                  'rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums',
                  isActive
                    ? 'bg-secondary text-foreground'
                    : 'bg-muted/80 text-muted-foreground',
                )}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
