import { Link } from 'react-router-dom';
import { ChevronRight, Mail, MoreHorizontal, Phone } from 'lucide-react';

import { Skeleton } from '@/components/ui/skeleton';
import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ClientListRow } from '@/hooks/use-clients-shared';
import { clientStatusBadge, StatusPill } from './client-status';

/**
 * ClientCard (clients.md §4): 48px dark green-900 monogram tile, name, optional
 * company, §2.5 StatusBadge, one contact meta line (email, else phone) and a
 * trailing chevron. The card's main area is the tap target → detail; the
 * action row carries circular call (`tel:`) / email (`mailto:`) / more
 * buttons — disabled (50% opacity) when the client has no phone/email
 * respectively. All interactive targets are ≥ 44px (§13).
 */

/** 48px dark brand monogram (§8 "client logos" placeholder). */
export function ClientMonogram({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-12 w-12 shrink-0 select-none items-center justify-center rounded-sm bg-green-900 text-[13px] font-bold text-white',
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

/** Icon-in-card circle (§7), sized 44px per the ≥44px target house rule. */
const CARD_ACTION =
  'flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-foreground transition-colors duration-150 ease-brand hover:bg-accent dark:hover:bg-green-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const DISABLED_ACTION =
  'flex h-11 w-11 items-center justify-center rounded-full bg-secondary opacity-50';

export function ClientCard({ client }: { client: ClientListRow }) {
  const phone = client.phone?.trim() ?? '';
  const email = client.email?.trim() ?? '';
  const meta = email.length > 0 ? email : phone.length > 0 ? phone : 'No contact info yet';
  const detailPath = `/clients/${client.id}`;

  return (
    <article className="flex flex-col rounded-md bg-card p-4 shadow-card transition-shadow duration-150 ease-brand hover:shadow-float">
      <div className="flex items-start gap-3">
        <Link
          to={detailPath}
          aria-label={`Open ${client.name}`}
          className="flex min-h-[44px] min-w-0 flex-1 items-start gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ClientMonogram name={client.name} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body font-semibold text-foreground">{client.name}</span>
            {client.company_name !== null && (
              <span className="truncate text-meta text-muted-foreground">{client.company_name}</span>
            )}
            <span className="mt-0.5 truncate text-meta text-faint">{meta}</span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-1.5 pt-1">
          <StatusPill style={clientStatusBadge(client.status)} />
          <ChevronRight className="h-4 w-4 shrink-0 text-faint" aria-hidden="true" />
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        {phone.length > 0 ? (
          <a href={`tel:${phone}`} aria-label={`Call ${client.name}`} className={CARD_ACTION}>
            <Phone className="h-5 w-5" aria-hidden="true" />
          </a>
        ) : (
          <span aria-hidden="true" className={DISABLED_ACTION}>
            <Phone className="h-5 w-5 text-disabled" aria-hidden="true" />
          </span>
        )}
        {email.length > 0 ? (
          <a href={`mailto:${email}`} aria-label={`Email ${client.name}`} className={CARD_ACTION}>
            <Mail className="h-5 w-5" aria-hidden="true" />
          </a>
        ) : (
          <span aria-hidden="true" className={DISABLED_ACTION}>
            <Mail className="h-5 w-5 text-disabled" aria-hidden="true" />
          </span>
        )}
        <Link to={detailPath} aria-label={`More about ${client.name}`} className={CARD_ACTION}>
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

/** Loading placeholder shaped exactly like ClientCard (§7). */
export function ClientCardSkeleton() {
  return (
    <div className="flex flex-col rounded-md bg-card p-4 shadow-card" aria-hidden="true">
      <div className="flex items-start gap-3">
        <Skeleton className="h-12 w-12 shrink-0 rounded-sm" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-3/5" />
        </div>
        <Skeleton className="h-5 w-16 shrink-0 rounded-full" />
      </div>
      <div className="mt-3 flex gap-2">
        <Skeleton className="h-11 w-11 rounded-full" />
        <Skeleton className="h-11 w-11 rounded-full" />
        <Skeleton className="h-11 w-11 rounded-full" />
      </div>
    </div>
  );
}
