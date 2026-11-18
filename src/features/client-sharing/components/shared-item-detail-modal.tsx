import { Link } from 'react-router-dom';
import {
  Ban,
  Clock,
  ExternalLink,
  Mail,
  Pencil,
  Send,
  Share2,
  Trash2,
  User,
  Users,
} from 'lucide-react';

import { EmptyState, ModalSheet, StatusBadge } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IconTile } from '@/components/ui/icon-tile';
import type { SharedItemWithContext } from '@/services/client-sharing.service';
import {
  formatShareTimestamp,
  getSharingClientMonogram,
} from '@/features/client-sharing/utils';

export interface SharedItemDetailModalProps {
  open: boolean;
  onClose: () => void;
  item: SharedItemWithContext | null;
  onLogShare: (item: SharedItemWithContext) => void;
  onEdit: (item: SharedItemWithContext) => void;
  onWithdraw: (item: SharedItemWithContext) => void;
  onDelete: (item: SharedItemWithContext) => void;
}

/**
 * Full item detail ModalSheet showing metadata, quick lifecycle actions, and
 * complete share event audit trail with recipients per event.
 */
export function SharedItemDetailModal({
  open,
  onClose,
  item,
  onLogShare,
  onEdit,
  onWithdraw,
  onDelete,
}: SharedItemDetailModalProps) {
  if (!item) return null;

  const clientName = item.client?.name ?? 'Unknown client';
  const monogram = getSharingClientMonogram(item.client?.name, item.client?.company_name);
  const isPending = item.status === 'pending';
  const isWithdrawn = item.status === 'withdrawn';

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      size="xl"
      title={item.title}
      description={`Tracked for ${clientName}${item.information_type ? ` · ${item.information_type}` : ''}`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onDelete(item)}
            className="min-h-[44px] text-red-600 hover:bg-pill-danger/60 dark:text-pill-danger-text"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Delete</span>
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            {!isWithdrawn ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onWithdraw(item)}
                className="min-h-[44px]"
              >
                <Ban className="h-4 w-4" aria-hidden="true" />
                <span>Withdraw</span>
              </Button>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onEdit(item)}
              className="min-h-[44px]"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>Edit</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onLogShare(item)}
              className="min-h-[44px]"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{isPending ? 'Log share' : 'Log new share'}</span>
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Item metadata summary */}
        <div className="rounded-md border border-border bg-secondary/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                aria-hidden="true"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-green-900 text-[13px] font-bold text-white"
              >
                {monogram}
              </div>
              <div>
                <Link
                  to={`/clients/${item.client_id}`}
                  onClick={onClose}
                  className="inline-flex items-center gap-1 text-[14px] font-semibold text-foreground hover:text-green-700 hover:underline dark:hover:text-green-300"
                >
                  <span>{clientName}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <p className="text-[12px] text-muted-foreground">
                  Created {formatShareTimestamp(item.created_at)}
                  {item.createdByName ? ` by ${item.createdByName}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {item.current_version ? (
                <Badge variant="muted" className="tabular-nums">
                  {item.current_version}
                </Badge>
              ) : null}
              <StatusBadge domain="client_shared_item" status={item.status} />
            </div>
          </div>

          {item.description ? (
            <p className="mt-3 whitespace-pre-wrap border-t border-border pt-3 text-[14px] leading-relaxed text-foreground">
              {item.description}
            </p>
          ) : null}
        </div>

        {/* Share event history */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-h2 text-foreground">
              Share event history ({item.events.length})
            </h3>
          </div>

          {item.events.length === 0 ? (
            <EmptyState
              icon={Share2}
              iconTint="amber"
              title="No share events logged yet"
              description="Use Log share once this item is delivered so both founders see the channel, version, and recipients."
              actionLabel="Log share now"
              onAction={() => onLogShare(item)}
              compact
            />
          ) : (
            <ol className="space-y-3">
              {item.events.map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-md border border-border bg-card p-4 shadow-card"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <IconTile tint="teal" size="sm" className="h-8 w-8">
                        <Share2 className="h-4 w-4" aria-hidden="true" />
                      </IconTile>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[14px] font-semibold text-foreground">
                            {ev.channel || 'Shared'}
                          </span>
                          {ev.version_shared ? (
                            <Badge variant="info" className="tabular-nums">
                              {ev.version_shared}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {formatShareTimestamp(ev.shared_at)}
                          </span>
                          {ev.sharedByName ? (
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3 w-3" aria-hidden="true" />
                              {ev.sharedByName}
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-muted-foreground tabular-nums">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {ev.recipients.length}{' '}
                      {ev.recipients.length === 1 ? 'recipient' : 'recipients'}
                    </span>
                  </div>

                  {ev.notes ? (
                    <p className="mt-3 whitespace-pre-wrap text-[13px] leading-relaxed text-foreground">
                      {ev.notes}
                    </p>
                  ) : null}

                  {/* Recipients list */}
                  {ev.recipients.length > 0 ? (
                    <div className="mt-3 border-t border-border/70 pt-2.5">
                      <p className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
                        Sent to
                      </p>
                      <ul className="flex flex-wrap gap-2">
                        {ev.recipients.map((rec) => (
                          <li
                            key={rec.id}
                            className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-[12px] text-foreground"
                          >
                            <span className="font-medium">
                              {rec.contact_name || rec.contact_email || 'Recipient'}
                            </span>
                            {rec.contact_email && rec.contact_name ? (
                              <a
                                href={`mailto:${rec.contact_email}`}
                                className="inline-flex items-center gap-1 text-green-700 hover:underline dark:text-green-300"
                              >
                                <Mail className="h-3 w-3" aria-hidden="true" />
                                <span>{rec.contact_email}</span>
                              </a>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </ModalSheet>
  );
}
