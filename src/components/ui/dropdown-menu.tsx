import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Dropdown menu — hand-written shadcn-style primitive (no Radix dependency).
 *
 * Covers what shell menus need (§7/§13): outside-click + Esc close, menu
 * semantics (role="menu" / "menuitem"), focus into the panel on open and back
 * to the trigger on close. Items are real buttons, so Tab / Enter / Space work
 * natively; Tab past the menu closes it instead of leaking focus behind it.
 */

interface DropdownMenuContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  triggerRef: React.MutableRefObject<HTMLButtonElement | null>;
}

const DropdownMenuContext = React.createContext<DropdownMenuContextValue | null>(null);

function useDropdownMenu(): DropdownMenuContextValue {
  const context = React.useContext(DropdownMenuContext);
  if (!context) {
    throw new Error('DropdownMenu parts must be used inside <DropdownMenu>');
  }
  return context;
}

export function DropdownMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const value = React.useMemo(
    () => ({ open, setOpen, triggerRef }),
    [open],
  );
  return (
    <DropdownMenuContext.Provider value={value}>
      <div className="relative inline-flex">{children}</div>
    </DropdownMenuContext.Provider>
  );
}

export interface DropdownMenuTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {}

export const DropdownMenuTrigger = React.forwardRef<HTMLButtonElement, DropdownMenuTriggerProps>(
  function DropdownMenuTrigger({ className, onClick, onKeyDown, ...props }, ref) {
    const { open, setOpen, triggerRef } = useDropdownMenu();
    return (
      <button
        ref={(node) => {
          // Forward to both the caller's ref and our own (focus restore).
          triggerRef.current = node;
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) setOpen(!open);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented) return;
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          'rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          className,
        )}
        {...props}
      />
    );
  },
);

export interface DropdownMenuContentProps extends React.HTMLAttributes<HTMLDivElement> {
  align?: 'start' | 'end';
}

export function DropdownMenuContent({
  align = 'end',
  className,
  ...props
}: DropdownMenuContentProps) {
  const { open, setOpen, triggerRef } = useDropdownMenu();
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;

    const getEnabledItems = (): HTMLElement[] => {
      const panel = panelRef.current;
      if (!panel) return [];
      return Array.from(
        panel.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'),
      );
    };

    const initialItems = getEnabledItems();
    if (initialItems.length > 0) {
      initialItems[0]!.focus();
    } else {
      panelRef.current?.focus();
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key === 'Tab') {
        setOpen(false);
        return;
      }
      if (
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'Home' ||
        event.key === 'End'
      ) {
        const items = getEnabledItems();
        if (items.length === 0) return;
        event.preventDefault();
        const activeIdx = items.indexOf(document.activeElement as HTMLElement);
        if (event.key === 'Home') {
          items[0]!.focus();
        } else if (event.key === 'End') {
          items[items.length - 1]!.focus();
        } else if (event.key === 'ArrowDown') {
          const nextIdx = activeIdx === -1 ? 0 : (activeIdx + 1) % items.length;
          items[nextIdx]!.focus();
        } else {
          const prevIdx =
            activeIdx === -1 ? items.length - 1 : (activeIdx - 1 + items.length) % items.length;
          items[prevIdx]!.focus();
        }
      }
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (!(event.target instanceof Node)) return;
      if (panelRef.current?.contains(event.target)) return;
      if (triggerRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onFocusIn = (event: FocusEvent): void => {
      if (!(event.target instanceof Node)) return;
      if (panelRef.current?.contains(event.target)) return;
      if (triggerRef.current?.contains(event.target)) return;
      setOpen(false);
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [open, setOpen, triggerRef]);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      role="menu"
      tabIndex={-1}
      className={cn(
        'absolute top-full z-50 mt-2 min-w-[232px] rounded-md border border-border bg-popover p-1.5 text-popover-foreground shadow-float outline-none animate-in fade-in-0 zoom-in-95 duration-150 ease-brand motion-reduce:animate-none',
        align === 'end' ? 'right-0' : 'left-0',
        className,
      )}
      {...props}
    />
  );
}

export interface DropdownMenuItemProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onSelect'> {
  /** Radix-compatible select callback executed on menu item activation. */
  onSelect?: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export const DropdownMenuItem = React.forwardRef<HTMLButtonElement, DropdownMenuItemProps>(
  function DropdownMenuItem({ className, onClick, onSelect, ...props }, ref) {
    const { setOpen, triggerRef } = useDropdownMenu();
    return (
      <button
        ref={ref}
        type="button"
        role="menuitem"
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) {
            onSelect?.(event);
          }
          if (!event.defaultPrevented) {
            setOpen(false);
            triggerRef.current?.focus();
          }
        }}
        className={cn(
          'flex min-h-[44px] w-full select-none items-center gap-2.5 rounded-sm px-3 py-2.5 text-left text-body text-foreground transition-colors duration-150 ease-brand hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none disabled:pointer-events-none disabled:text-disabled',
          className,
        )}
        {...props}
      />
    );
  },
);

export function DropdownMenuLabel({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-3 py-2', className)} {...props} />;
}

export function DropdownMenuSeparator({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div role="separator" className={cn('my-1.5 h-px bg-border', className)} {...props} />;
}
