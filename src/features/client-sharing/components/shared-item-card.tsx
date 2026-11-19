import { Link } from 'react-router-dom';
import {
  Ban,
  Clock,
  Eye,
  History,
  MoreHorizontal,
  Pencil,
  Send,
  Share2,
  Trash2,
  Users,
} from 'lucide-react';

import { StatusBadge } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { IconTile } from '@/components/ui/icon-tile';
import { cn } from '@/lib/utils';
import type { SharedItemWithContext } from '@/services/client-sharing.service';
import {
  formatShareTimestamp,
  getSharingClientMonogram,
} from '@/features/client-sharing/utils';

export interface SharedItemCardProps {
  item: SharedItemWithContext;
  onLogShare: (item: SharedItemWithContext) => void;
  onViewDetail: (item: SharedItemWithContext) => void;
  onEdit: (item: SharedItemWithContext) => void;
  onWithdraw: (item: SharedItemWithContext) => void;
  onDelete: (item: SharedItemWithContext) => void;
}

/**
 * Client Info-Sharing item card following Taskmaster's visual language:
 * - White `radius-md` card with `#1D3B2A` client monogram tile
 * - StatusBadge, information_type & version pills
 * - Pending delivery callout or latest share event + recipients summary
 * - Primary "Log share" / "Log update" CTA, History trigger, and More menu (all ≥44px)
 */
export function SharedItemCard({
  item,
  onLogShare,
  onViewDetail,
  onEdit,
  onWithdraw,
  onDelete,
}: SharedItemCardProps) {
  const clientName = item.client?.name ?? 'Unknown client';
  const monogram = getSharingClientMonogram(item.client?.name, item.client?.company_name);
  const isPending = item.status === 'pending';
  const isWithdrawn = item.status === 'withdrawn';
  const latest = item.latestEvent;

  return (
    <article
      className={cn(
        'flex flex-col justify-between rounded-md border border-border/70 bg-card p-4 text-card-foreground shadow-card transition-all duration-150 ease-brand hover:border-border hover:shadow-float dark:border-white/10 dark:hover:border-white/20 sm:p-5',
      )}
    >
      <div>
        {/* Header: Client Monogram + Item Title + StatusBadge */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div
              aria-hidden="true"
              className="inline-flex h-11 w-11 shrink-0 select-none items-center justify-center rounded-sm bg-primary text-[14px] font-bold tracking-tight text-primary-foreground shadow-sm dark:border dark:border-white/10"
            >
              {monogram}
            </div>

            <div className="min-w-0">
              <button
                type="button"
                onClick={() => onViewDetail(item)}
                className="flex min-h-[44px] max-w-full items-center truncate rounded-sm text-left text-[15px] font-bold leading-snug text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="truncate">{item.title}</span>
              </button>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted-foreground">
                <Link
                  to={`/clients/${item.client_id}`}
                  className="inline-flex min-h-[44px] items-center truncate rounded-sm font-medium text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {clientName}
                </Link>
                {item.information_type ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{item.information_type}</span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {item.current_version ? (
              <Badge variant="muted" className="tabular-nums">
                {item.current_version}
              </Badge>
            ) : null}
            <StatusBadge domain="client_shared_item" status={item.status} />
          </div>
        </div>

        {/* Optional description */}
        {item.description ? (
          <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
            {item.description}
          </p>
        ) : null}

        {/* Delivery / Latest Share Event summary */}
        <div className="mt-3.5">
          {latest ? (
            <div className="flex items-start gap-2.5 rounded-sm bg-secondary/70 px-3 py-2.5">
              <IconTile tint={isWithdrawn ? 'red' : 'teal'} size="sm" className="mt-0.5 h-8 w-8">
                <Share2 className="h-4 w-4" aria-hidden="true" />
              </IconTile>
              <div className="min-w-0 flex-1 text-[12px]">
                <p className="font-semibold text-foreground">
                  {latest.channel ? `Shared via ${latest.channel}` : 'Shared'}
                  {latest.version_shared ? ` · ${latest.version_shared}` : ''}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {formatShareTimestamp(latest.shared_at)}
                  </span>
                  {latest.recipients.length > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {latest.recipients.length}{' '}
                      {latest.recipients.length === 1 ? 'recipient' : 'recipients'}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-sm bg-pill-warn/60 px-3 py-2.5 dark:bg-pill-warn">
              <IconTile tint="amber" size="sm" className="h-8 w-8">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </IconTile>
              <div className="min-w-0 text-[12px]">
                <p className="font-semibold text-pill-warn-text">Pending delivery</p>
                <p className="text-muted-foreground">
                  Not shared with the client yet — log share once sent.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer Actions (≥44px touch targets) */}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/70 pt-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={isPending ? 'primary' : 'tinted'}
            size="sm"
            onClick={() => onLogShare(item)}
            className="min-h-[44px]"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPending ? 'Log share' : 'Log update'}</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => onViewDetail(item)}
            className="min-h-[44px]"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">History ({item.shareCount})</span>
          </Button>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`More actions for ${item.title}`}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onViewDetail(item)}>
              <Eye className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>View share history</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onLogShare(item)}>
              <Send className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>{isPending ? 'Log share' : 'Log new version'}</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onEdit(item)}>
              <Pencil className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Edit item</span>
            </DropdownMenuItem>
            {!isWithdrawn ? (
              <DropdownMenuItem onClick={() => onWithdraw(item)}>
                <Ban className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>Mark withdrawn</span>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onDelete(item)}
              className="text-red-600 hover:bg-pill-danger/60 dark:text-pill-danger-text"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete item</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  );
}
