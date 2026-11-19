import * as React from 'react';
import {
  Archive,
  ArchiveRestore,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Folder,
  LayoutTemplate,
  Link2,
  MoreHorizontal,
  Pencil,
  Star,
  StickyNote,
  Trash2,
  Video,
  Wrench,
} from 'lucide-react';

import { StatusBadge } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { IconTile, type IconTileProps } from '@/components/ui/icon-tile';
import { cn } from '@/lib/utils';
import { extractUrlHost, isSafeHttpUrl } from '@/schemas/resources.schema';
import type { ResourceType } from '@/schemas/enums';
import type { ResourceWithRelations } from '@/services/resources.service';

export interface ResourceCardProps {
  resource: ResourceWithRelations;
  onToggleFavorite: (resource: ResourceWithRelations) => void;
  onEdit: (resource: ResourceWithRelations) => void;
  onToggleArchive: (resource: ResourceWithRelations) => void;
  onDelete: (resource: ResourceWithRelations) => void;
  onCopySuccess?: () => void;
  onCopyError?: () => void;
}

const TYPE_VISUAL: Record<
  ResourceType,
  { icon: React.ComponentType<{ className?: string }>; tint: NonNullable<IconTileProps['tint']> }
> = {
  link: { icon: Link2, tint: 'teal' },
  document: { icon: FileText, tint: 'neutral' },
  video: { icon: Video, tint: 'amber' },
  template: { icon: LayoutTemplate, tint: 'green' },
  tool: { icon: Wrench, tint: 'teal' },
  note: { icon: StickyNote, tint: 'neutral' },
  other: { icon: Bookmark, tint: 'neutral' },
};

const ICON_ACTION_BTN =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground transition-all duration-150 ease-brand hover:bg-accent hover:text-accent-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/**
 * Saved resource card with safe external URL link (http/https only),
 * optimistic favorite star toggle, copy-URL button, category/collection pills,
 * and archive/edit/delete menu.
 */
export function ResourceCard({
  resource,
  onToggleFavorite,
  onEdit,
  onToggleArchive,
  onDelete,
  onCopySuccess,
  onCopyError,
}: ResourceCardProps) {
  const [copied, setCopied] = React.useState(false);
  const copyTimerRef = React.useRef<number | undefined>(undefined);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== undefined) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const isFav = Boolean(resource.is_favorite);
  const isArchived = Boolean(resource.archived_at);
  const safeUrl = isSafeHttpUrl(resource.url) ? resource.url!.trim() : null;
  const host = extractUrlHost(safeUrl);

  const visual =
    TYPE_VISUAL[resource.resource_type as ResourceType] ?? TYPE_VISUAL.other;
  const TypeIcon = visual.icon;

  const handleCopyUrl = async () => {
    if (!safeUrl) return;
    try {
      await navigator.clipboard.writeText(safeUrl);
      setCopied(true);
      onCopySuccess?.();
      if (copyTimerRef.current !== undefined) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onCopyError?.();
    }
  };

  return (
    <article
      className={cn(
        'flex flex-col justify-between rounded-md border border-border/70 bg-card p-4 text-card-foreground shadow-card transition-all duration-150 ease-brand hover:border-border hover:shadow-float sm:p-5',
        'dark:border-white/10 dark:hover:border-white/20',
        isArchived && 'opacity-85',
      )}
    >
      <div>
        {/* Top row: IconTile + Title + Favorite star */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-start gap-3">
            <IconTile tint={visual.tint} size="md" className="mt-0.5 shrink-0">
              <TypeIcon className="h-5 w-5" aria-hidden="true" />
            </IconTile>

            <div className="min-w-0">
              <h2 className="line-clamp-2 text-[15px] font-bold leading-snug text-foreground">
                {safeUrl ? (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-baseline gap-1.5 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>{resource.title}</span>
                    <ExternalLink className="inline h-3.5 w-3.5 shrink-0 translate-y-0.5 text-faint" aria-hidden="true" />
                  </a>
                ) : (
                  resource.title
                )}
              </h2>

              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <StatusBadge domain="resource_type" status={resource.resource_type} />
                {isArchived ? <Badge variant="muted">Archived</Badge> : null}
                {host ? (
                  <span className="truncate text-[12px] text-muted-foreground">{host}</span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Optimistic favorite toggle (≥44px) */}
          <button
            type="button"
            aria-label={isFav ? `Remove ${resource.title} from favorites` : `Favorite ${resource.title}`}
            aria-pressed={isFav}
            onClick={() => onToggleFavorite(resource)}
            className={cn(
              'inline-flex h-11 w-11 shrink-0 -mr-1.5 -mt-1.5 items-center justify-center rounded-full transition-all duration-150 active:scale-[0.95]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isFav
                ? 'text-amber-600 hover:bg-pill-warn/60 dark:text-pill-warn-text'
                : 'text-faint hover:bg-secondary hover:text-foreground',
            )}
          >
            <Star
              className={cn('h-5 w-5', isFav && 'fill-current')}
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Description & notes */}
        {resource.description ? (
          <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
            {resource.description}
          </p>
        ) : null}

        {resource.notes ? (
          <p className="mt-2 line-clamp-2 rounded-sm bg-secondary/60 px-3 py-2 text-[12px] text-muted-foreground">
            {resource.notes}
          </p>
        ) : null}

        {/* Category & Collection pills */}
        {resource.categories.length > 0 || resource.collections.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {resource.categories.map((cat) => (
              <span
                key={cat.id}
                className="inline-flex items-center rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground"
              >
                {cat.name}
              </span>
            ))}
            {resource.collections.map((col) => (
              <span
                key={col.id}
                className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground"
              >
                <Folder className="h-3 w-3" aria-hidden="true" />
                <span>{col.name}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Bottom action row (≥44px touch targets) */}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/70 pt-3">
        <div className="flex items-center gap-2">
          {safeUrl ? (
            <>
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open</span>
              </a>
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                aria-label={`Copy link for ${resource.title}`}
                title="Copy URL"
                className={ICON_ACTION_BTN}
              >
                {copied ? (
                  <Check className="h-4 w-4 text-green-600 dark:text-green-300" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onEdit(resource)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View / edit</span>
            </button>
          )}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`More actions for ${resource.title}`}
            className={ICON_ACTION_BTN}
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onEdit(resource)}>
              <Pencil className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Edit resource</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onToggleFavorite(resource)}>
              <Star className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>{isFav ? 'Remove favorite' : 'Add to favorites'}</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onToggleArchive(resource)}>
              {isArchived ? (
                <>
                  <ArchiveRestore className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Restore from archive</span>
                </>
              ) : (
                <>
                  <Archive className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Archive</span>
                </>
              )}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onDelete(resource)}
              className="text-red-600 hover:bg-pill-danger/60 dark:text-pill-danger-text"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  );
}
