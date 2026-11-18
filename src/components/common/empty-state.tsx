import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { IconTile, type IconTileProps } from '@/components/ui/icon-tile';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  icon?: LucideIcon;
  iconTint?: NonNullable<IconTileProps['tint']>;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Optional custom action node (overrides actionLabel/onAction). */
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Calm, helpful empty state (DESIGN-SYSTEM.md §1 rule 6).
 * Uses lucide-react icons inside tinted IconTile — zero decorative emojis.
 */
export function EmptyState({
  icon: Icon = Inbox,
  iconTint = 'green',
  title,
  description,
  actionLabel,
  onAction,
  action,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-md bg-card text-center shadow-card',
        compact ? 'px-4 py-6' : 'px-6 py-10',
        className,
      )}
    >
      <IconTile tint={iconTint} size="md" className="mb-3">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </IconTile>
      <h3 className="text-body font-semibold text-foreground">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-sm text-meta text-muted-foreground">{description}</p>
      ) : null}
      {action ? (
        <div className="mt-4">{action}</div>
      ) : actionLabel && onAction ? (
        <Button variant="tinted" onClick={onAction} className="mt-4 min-h-[44px]">
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}
