import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRightLeft,
  ChevronRight,
  Eye,
  FileText,
  FolderKanban,
  Mail,
  MoreHorizontal,
  Pencil,
  Phone,
  Trash2,
} from 'lucide-react';

import { ProgressBar, StatusBadge } from '@/components/common';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { ClientListItem } from '@/services/clients.service';
import { formatClientSubtitle } from '@/features/clients/utils';
import { ClientMonogram } from './client-monogram';

export interface ClientCardProps {
  client: ClientListItem;
  onEdit: (client: ClientListItem) => void;
  onChangeStatus: (client: ClientListItem) => void;
  onDelete: (client: ClientListItem) => void;
}

const ACTION_BTN_BASE =
  'inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-foreground transition-all duration-150 ease-brand hover:bg-accent hover:text-accent-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card';

const ACTION_BTN_DISABLED =
  'inline-flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-full bg-secondary text-muted-foreground opacity-50';

/**
 * Client directory card calibrated against Reference Screen 3:
 * - 48px dark green-900 monogram tile + client name + subtitle + StatusBadge
 * - "Current Project" ProgressBar (e.g. "8 / 12 deliverables")
 * - 4 circular ≥44px action buttons: Call (tel:), Email (mailto:), Projects, More menu
 */
export function ClientCard({ client, onEdit, onChangeStatus, onDelete }: ClientCardProps) {
  const navigate = useNavigate();
  const subtitle = formatClientSubtitle(client);
  const project = client.currentProject;

  const stopCardNavigation = (event: React.MouseEvent) => {
    event.stopPropagation();
  };

  const handleCardKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      navigate(`/clients/${client.id}`);
    }
  };

  const deliverableMeta = project
    ? project.totalDeliverables > 0
      ? `${project.deliveredCount} / ${project.totalDeliverables} deliverables`
      : project.name
    : undefined;

  return (
    <article
      role="link"
      tabIndex={0}
      aria-label={`Open ${client.name}`}
      onClick={() => navigate(`/clients/${client.id}`)}
      onKeyDown={handleCardKeyDown}
      className={cn(
        'group flex flex-col justify-between rounded-md border border-border/70 bg-card p-4 text-card-foreground shadow-card transition-all duration-150 ease-brand sm:p-5',
        'cursor-pointer hover:-translate-y-px hover:border-border hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'dark:border-white/10 dark:hover:border-white/20',
      )}
    >
      {/* Top row: Monogram + Identity + Status pill */}
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <ClientMonogram name={client.name} companyName={client.company_name} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <h2 className="truncate text-[16px] font-bold leading-snug text-foreground">
                  {client.name}
                </h2>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-faint opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-0.5 truncate text-meta text-muted-foreground">{subtitle}</p>
            </div>
          </div>

          <StatusBadge domain="client" status={client.status} className="shrink-0" />
        </div>

        {/* Middle: Current Project Progress (matches Reference Screen 3) */}
        <div className="mt-4">
          {project ? (
            <div title={project.name}>
              <ProgressBar
                value={project.progressPercent}
                label="Current project"
                meta={deliverableMeta}
                ariaLabel={`${project.name} progress`}
                size="md"
              />
              {project.totalDeliverables > 0 ? (
                <p className="mt-1 truncate text-[12px] text-faint">
                  {project.name}
                  {client.projectCount > 1 ? ` · +${client.projectCount - 1} more` : ''}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="rounded-sm bg-secondary/70 px-3 py-2.5">
              <p className="text-caption text-muted-foreground">No active project yet</p>
              <p className="mt-0.5 truncate text-[12px] text-faint">
                {client.email || client.phone || 'Add contact details or link a project'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom: 4 circular ≥44px action buttons */}
      <div
        onClick={stopCardNavigation}
        className="mt-4 flex items-center justify-between gap-2 border-t border-border/70 pt-3.5"
      >
        {/* 1. Call (tel:) */}
        {client.phone ? (
          <a
            href={`tel:${client.phone}`}
            aria-label={`Call ${client.name}`}
            title={`Call ${client.phone}`}
            className={ACTION_BTN_BASE}
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
          </a>
        ) : (
          <button
            type="button"
            disabled
            aria-label={`No phone number for ${client.name}`}
            title="No phone number on file"
            className={ACTION_BTN_DISABLED}
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        {/* 2. Email (mailto:) */}
        {client.email ? (
          <a
            href={`mailto:${client.email}`}
            aria-label={`Email ${client.name}`}
            title={`Email ${client.email}`}
            className={ACTION_BTN_BASE}
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
          </a>
        ) : (
          <button
            type="button"
            disabled
            aria-label={`No email address for ${client.name}`}
            title="No email address on file"
            className={ACTION_BTN_DISABLED}
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        {/* 3. Projects / Notes jump */}
        <Link
          to={`/clients/${client.id}?tab=${project ? 'projects' : 'notes'}`}
          aria-label={project ? `View projects for ${client.name}` : `View notes for ${client.name}`}
          title={project ? 'View projects' : 'View notes'}
          className={ACTION_BTN_BASE}
        >
          {project ? (
            <FolderKanban className="h-4 w-4" aria-hidden="true" />
          ) : (
            <FileText className="h-4 w-4" aria-hidden="true" />
          )}
        </Link>

        {/* 4. More actions dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`More actions for ${client.name}`}
            className={ACTION_BTN_BASE}
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => navigate(`/clients/${client.id}`)}>
              <Eye className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>View details</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate(`/clients/${client.id}?tab=notes`)}>
              <FileText className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Open notes</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onEdit(client)}>
              <Pencil className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Edit client</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onChangeStatus(client)}>
              <ArrowRightLeft className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Change status</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => onDelete(client)}
              className="text-red-600 hover:bg-pill-danger/60 dark:text-pill-danger-text"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete client</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  );
}
