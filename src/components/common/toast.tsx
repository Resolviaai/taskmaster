import * as React from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

import { cn } from '@/lib/utils';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
  durationMs: number;
}

export interface ToastInput {
  title: string;
  description?: string;
  durationMs?: number;
}

export interface ToastContextValue {
  push: (variant: ToastVariant, input: string | ToastInput) => string;
  success: (input: string | ToastInput) => string;
  error: (input: string | ToastInput) => string;
  warning: (input: string | ToastInput) => string;
  info: (input: string | ToastInput) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

const DEFAULT_DURATION_MS = 4000;
const MAX_VISIBLE_TOASTS = 4;

const ToastContext = React.createContext<ToastContextValue | null>(null);

function normalizeToastInput(input: string | ToastInput): ToastInput {
  return typeof input === 'string' ? { title: input } : input;
}

let toastCounter = 0;

/**
 * Toast provider — DESIGN-SYSTEM.md §7:
 * Bottom-center above mobile nav, surface card, 4s auto-dismiss,
 * success green-500, error red-600, accessible aria-live="polite".
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const timersRef = React.useRef<Map<string, number>>(new Map());

  const dismiss = React.useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clear = React.useCallback(() => {
    for (const timer of timersRef.current.values()) {
      window.clearTimeout(timer);
    }
    timersRef.current.clear();
    setToasts([]);
  }, []);

  React.useEffect(() => clear, [clear]);

  const push = React.useCallback(
    (variant: ToastVariant, raw: string | ToastInput): string => {
      const parsed = normalizeToastInput(raw);
      const id = `toast-${++toastCounter}`;
      const durationMs = parsed.durationMs ?? DEFAULT_DURATION_MS;

      setToasts((prev) => {
        const next: ToastItem[] = [
          ...prev,
          {
            id,
            variant,
            title: parsed.title,
            description: parsed.description,
            durationMs,
          },
        ];
        return next.slice(-MAX_VISIBLE_TOASTS);
      });

      if (durationMs > 0) {
        const timer = window.setTimeout(() => {
          dismiss(id);
        }, durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismiss],
  );

  const value = React.useMemo<ToastContextValue>(
    () => ({
      push,
      success: (input) => push('success', input),
      error: (input) => push('error', input),
      warning: (input) => push('warning', input),
      info: (input) => push('info', input),
      dismiss,
      clear,
    }),
    [push, dismiss, clear],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document !== 'undefined' && toasts.length > 0
        ? createPortal(
            <div
              role="region"
              aria-label="Notifications"
              aria-live="polite"
              className="pointer-events-none fixed inset-x-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md flex-col gap-2 md:bottom-6"
            >
              {toasts.map((item) => (
                <ToastCard key={item.id} item={item} onDismiss={dismiss} />
              ))}
            </div>,
            document.body,
          )
        : null}
    </ToastContext.Provider>
  );
}

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const iconConfig: Record<ToastVariant, { icon: React.ComponentType<{ className?: string }>; color: string }> = {
    success: { icon: CheckCircle2, color: 'text-green-500 dark:text-green-300' },
    error: { icon: AlertCircle, color: 'text-red-600 dark:text-pill-danger-text' },
    warning: { icon: AlertTriangle, color: 'text-amber-600 dark:text-pill-warn-text' },
    info: { icon: Info, color: 'text-teal-600 dark:text-pill-info-text' },
  };
  const { icon: Icon, color } = iconConfig[item.variant];

  return (
    <div
      role={item.variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'pointer-events-auto flex items-center gap-3 rounded-md border border-border bg-card px-4 py-3 text-card-foreground shadow-float',
        'animate-in fade-in-0 slide-in-from-bottom-3 duration-200 ease-brand motion-reduce:animate-none',
      )}
    >
      <Icon className={cn('h-5 w-5 shrink-0', color)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold leading-5 text-foreground">{item.title}</p>
        {item.description ? (
          <p className="mt-0.5 text-meta text-muted-foreground">{item.description}</p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss notification"
        className="inline-flex h-11 w-11 shrink-0 -mr-2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * Returns the toast controller. Safe no-op fallback if called outside
 * `<ToastProvider>` (e.g. isolated unit tests).
 */
export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (ctx) return ctx;

  const noop = () => '';
  return {
    push: noop,
    success: noop,
    error: noop,
    warning: noop,
    info: noop,
    dismiss: () => undefined,
    clear: () => undefined,
  };
}
