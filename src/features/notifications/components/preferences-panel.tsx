import * as React from 'react';
import { BellRing, CheckCircle2, Laptop } from 'lucide-react';

import { CardListSkeleton, ErrorState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import {
  getNotificationPermission,
  requestNotificationPermission,
  showBrowserNotification,
} from '@/lib/browser-notifications';
import { cn } from '@/lib/utils';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_PREFERENCE_FIELDS,
  type NotificationPreferenceKey,
  type NotificationPreferencesValues,
} from '@/schemas/notifications.schema';
import type { NotificationPreferencesRow } from '@/services/notifications.service';

export interface NotificationPreferencesPanelProps {
  preferences: NotificationPreferencesRow | null | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isSaving: boolean;
  onRetry: () => void;
  onToggle: (
    key: NotificationPreferenceKey,
    nextValue: boolean,
    currentValues: NotificationPreferencesValues,
  ) => void;
}

/**
 * Founder-owned notification category preferences (Migration 0004):
 * Renders accessible switches (`role="switch"`, ≥ 44px touch targets) for all
 * 6 boolean columns in `public.notification_preferences`.
 */
export function NotificationPreferencesPanel({
  preferences,
  isLoading,
  isError,
  error,
  isSaving,
  onRetry,
  onToggle,
}: NotificationPreferencesPanelProps) {
  const [browserPermission, setBrowserPermission] = React.useState<NotificationPermission>(() =>
    getNotificationPermission(),
  );

  const effectiveValues: NotificationPreferencesValues = React.useMemo(
    () => ({
      task_updates: preferences?.task_updates ?? DEFAULT_NOTIFICATION_PREFERENCES.task_updates,
      due_reminders: preferences?.due_reminders ?? DEFAULT_NOTIFICATION_PREFERENCES.due_reminders,
      client_updates: preferences?.client_updates ?? DEFAULT_NOTIFICATION_PREFERENCES.client_updates,
      payment_alerts: preferences?.payment_alerts ?? DEFAULT_NOTIFICATION_PREFERENCES.payment_alerts,
      workflow_alerts:
        preferences?.workflow_alerts ?? DEFAULT_NOTIFICATION_PREFERENCES.workflow_alerts,
      system_alerts: preferences?.system_alerts ?? DEFAULT_NOTIFICATION_PREFERENCES.system_alerts,
    }),
    [preferences],
  );

  if (isLoading) {
    return <CardListSkeleton rows={6} />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Unable to load notification preferences"
        error={error}
        onRetry={onRetry}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Native Browser / OS Push Notifications */}
      <Card className="p-4 md:p-5 dark:border dark:border-border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <IconTile tint="neutral" size="md">
              <Laptop className="h-5 w-5" aria-hidden="true" />
            </IconTile>
            <div>
              <h2 className="text-h2 text-foreground">Desktop & Mobile Push Alerts</h2>
              <p className="mt-0.5 text-meta text-muted-foreground">
                Get native Windows, macOS, Android, and iOS notifications even when Taskmaster is in the background or minimized.
              </p>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-[11px] font-semibold text-muted-foreground">Status:</span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold',
                    browserPermission === 'granted'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : browserPermission === 'denied'
                        ? 'bg-rose-500/10 text-rose-500'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                  )}
                >
                  {browserPermission === 'granted' ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Permission Granted
                    </>
                  ) : browserPermission === 'denied' ? (
                    'Blocked in Browser'
                  ) : (
                    'Not Enabled Yet'
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-2">
            {browserPermission !== 'granted' ? (
              <Button
                variant="primary"
                size="sm"
                className="min-h-[44px]"
                onClick={async () => {
                  const res = await requestNotificationPermission();
                  setBrowserPermission(res);
                  if (res === 'granted') {
                    showBrowserNotification('Taskmaster Alerts Enabled!', {
                      body: 'You will now receive native OS alerts when your co-founder sends a memo or assigns a task.',
                    });
                  }
                }}
              >
                Enable Push Alerts
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                className="min-h-[44px]"
                onClick={() => {
                  showBrowserNotification('Test Notification from Taskmaster', {
                    body: 'Native OS notifications are active and working!',
                  });
                }}
              >
                Send Test Alert
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Card className="p-0 overflow-hidden dark:border dark:border-border">
        <div className="flex items-start gap-3 border-b border-border px-4 py-4 md:px-5">
          <IconTile tint="green" size="md">
            <BellRing className="h-5 w-5" aria-hidden="true" />
          </IconTile>
          <div className="min-w-0 flex-1">
            <h2 className="text-h2 text-foreground">Category alerts</h2>
            <p className="mt-0.5 text-meta text-muted-foreground">
              Choose which operational alerts appear in your feed. Changes save automatically for
              your account only.
            </p>
          </div>
        </div>

        <ul className="divide-y divide-border" role="list">
          {NOTIFICATION_PREFERENCE_FIELDS.map((field) => {
            const checked = effectiveValues[field.key];
            const labelId = `pref-label-${field.key}`;
            const descId = `pref-desc-${field.key}`;

            return (
              <li
                key={field.key}
                className="flex items-center justify-between gap-4 px-4 py-3.5 md:px-5"
              >
                <div className="min-w-0 flex-1">
                  <p id={labelId} className="text-body font-semibold text-foreground">
                    {field.label}
                  </p>
                  <p id={descId} className="mt-0.5 text-meta text-muted-foreground">
                    {field.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-labelledby={labelId}
                  aria-describedby={descId}
                  disabled={isSaving}
                  onClick={() => onToggle(field.key, !checked, effectiveValues)}
                  className="inline-flex h-11 min-w-[56px] shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span
                    className={cn(
                      'relative inline-flex h-7 w-12 items-center rounded-full p-1 transition-colors duration-150 ease-brand',
                      checked
                        ? 'bg-green-900 dark:bg-green-500'
                        : 'bg-secondary ring-1 ring-inset ring-border',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'block h-5 w-5 rounded-full bg-white shadow-card transition-transform duration-150 ease-brand',
                        checked ? 'translate-x-5' : 'translate-x-0',
                      )}
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      {preferences?.updated_at ? (
        <p className="text-caption tabular-nums text-faint">
          Last updated{' '}
          {new Date(preferences.updated_at).toLocaleString('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </p>
      ) : (
        <p className="text-caption text-faint">
          Using workspace defaults (all operational categories enabled).
        </p>
      )}
    </div>
  );
}
