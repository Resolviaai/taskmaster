import { useState } from 'react';
import type { ReactNode } from 'react';
import { User } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { IconTile } from '@/components/ui/icon-tile';
import {
  useAddClientContact,
  useClientContacts,
} from '@/hooks/use-client-contacts';
import { clientsFailureCopy } from '@/hooks/use-clients-shared';
import { ContactFormSheet } from './contact-form';
import { EmptyState, SectionActionButton, SectionError, SectionHeading, SkeletonRows } from './section-primitives';

/**
 * Contacts section (clients.md §4): `client_contacts` list with primary
 * contacts first (query orders `is_primary desc`), each marked "Primary";
 * optimistic add via the add-contact sheet. Add-only in v1.
 */
export function ContactsSection({
  organizationId,
  clientId,
  clientName,
}: {
  organizationId: string;
  clientId: string;
  clientName: string;
}) {
  const contacts = useClientContacts(organizationId, clientId);
  const [sheetOpen, setSheetOpen] = useState(false);
  const add = useAddClientContact({
    organizationId,
    clientId,
    onSuccess: () => setSheetOpen(false),
  });

  const openSheet = (): void => setSheetOpen(true);
  const closeSheet = (): void => setSheetOpen(false);

  return (
    <section aria-labelledby="client-contacts-heading" className="flex flex-col gap-3">
      <SectionHeading
        id="client-contacts-heading"
        title="Contacts"
        count={contacts.data?.length ?? null}
      >
        <SectionActionButton label="Add contact" onClick={openSheet} />
      </SectionHeading>

      {contacts.isPending ? (
        <SkeletonRows count={2} />
      ) : contacts.isError ? (
        <SectionError
          message={clientsFailureCopy('client-contacts')}
          onRetry={() => void contacts.refetch()}
        />
      ) : contacts.data.length === 0 ? (
        <EmptyState
          title="No contacts yet"
          hint="Add the person you talk to — only the name is required."
          action={<SectionActionButton label="Add contact" onClick={openSheet} />}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {contacts.data.map((contact) => {
            const details: Array<{ key: string; node: ReactNode }> = [];
            if (contact.designation !== null && contact.designation.trim().length > 0) {
              details.push({ key: 'designation', node: contact.designation });
            }
            if (contact.email !== null && contact.email.trim().length > 0) {
              details.push({
                key: 'email',
                node: (
                  <a
                    href={`mailto:${contact.email.trim()}`}
                    className="underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {contact.email}
                  </a>
                ),
              });
            }
            if (contact.phone !== null && contact.phone.trim().length > 0) {
              details.push({
                key: 'phone',
                node: (
                  <a
                    href={`tel:${contact.phone.trim()}`}
                    className="underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {contact.phone}
                  </a>
                ),
              });
            }

            return (
              <li key={contact.id} className="rounded-md bg-card p-3 shadow-card">
                <div className="flex items-center gap-3">
                  <IconTile tint="teal" size="sm">
                    <User className="h-5 w-5" aria-hidden="true" />
                  </IconTile>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-body font-semibold text-foreground">
                        {contact.name}
                      </p>
                      {contact.is_primary && <Badge variant="success">Primary</Badge>}
                    </div>
                    {details.length > 0 ? (
                      <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-meta text-faint">
                        {details.map((detail, index) => (
                          <span key={detail.key} className="flex min-w-0 items-center gap-1.5">
                            {index > 0 && <span aria-hidden="true">·</span>}
                            <span className="min-w-0">{detail.node}</span>
                          </span>
                        ))}
                      </p>
                    ) : (
                      <p className="text-meta text-faint">No contact details</p>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ContactFormSheet
        open={sheetOpen}
        onClose={closeSheet}
        clientId={clientId}
        clientName={clientName}
      />
    </section>
  );
}
