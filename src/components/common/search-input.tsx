import * as React from 'react';
import { Search, X } from 'lucide-react';

import { cn } from '@/lib/utils';

export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  /** Optional debounced callback for remote search queries. */
  onDebouncedChange?: (value: string) => void;
  debounceMs?: number;
  clearLabel?: string;
  containerClassName?: string;
}

/**
 * Pill-shaped search input (DESIGN-SYSTEM.md §7).
 * Includes leading search icon, ≥ 44×44 clear button, and Esc-to-clear.
 */
export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      value,
      onChange,
      onDebouncedChange,
      debounceMs = 250,
      placeholder = 'Search…',
      clearLabel = 'Clear search',
      className,
      containerClassName,
      onKeyDown,
      'aria-label': ariaLabel,
      ...props
    },
    ref,
  ) => {
    const onDebouncedRef = React.useRef(onDebouncedChange);
    React.useEffect(() => {
      onDebouncedRef.current = onDebouncedChange;
    });

    React.useEffect(() => {
      if (!onDebouncedRef.current) return undefined;
      const timer = window.setTimeout(() => {
        onDebouncedRef.current?.(value);
      }, debounceMs);
      return () => window.clearTimeout(timer);
    }, [value, debounceMs]);

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Escape' && value.length > 0) {
        event.preventDefault();
        onChange('');
      }
      onKeyDown?.(event);
    };

    return (
      <div className={cn('relative flex items-center', containerClassName)}>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-faint"
        />
        <input
          ref={ref}
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={ariaLabel ?? placeholder ?? 'Search'}
          className={cn(
            'h-11 w-full rounded-full border border-input bg-card pl-10 pr-11 text-[16px] font-medium leading-[22px] text-foreground placeholder:text-faint shadow-card transition-all duration-150 md:text-body',
            'hover:border-border/90 focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40',
            'disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled',
            '[&::-webkit-search-cancel-button]:hidden',
            className,
          )}
          {...props}
        />
        {value.length > 0 ? (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={clearLabel}
            className="absolute right-0 inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    );
  },
);
SearchInput.displayName = 'SearchInput';
