import { Badge } from '@/components/ui/badge';
import type { ClientDetailRow } from '@/hooks/use-client-detail';
import { FieldRow, SectionHeading } from './section-primitives';

/**
 * Overview section (clients.md §4): the client's contact fields and payment
 * terms as a label/value list, plus internal notes rendered as a clearly
 * flagged founders-only card ("Internal — founders only") — never mixed into
 * the shared fields.
 */

interface OverviewRow {
  label: string;
  value: string;
  href?: string;
}

export function OverviewSection({ client }: { client: ClientDetailRow }) {
  const rows: OverviewRow[] = [];
  if (client.email !== null && client.email.trim().length > 0) {
    rows.push({
      label: 'Email',
      value: client.email,
      href: `mailto:${client.email.trim()}`,
    });
  }
  if (client.phone !== null && client.phone.trim().length > 0) {
    rows.push({
      label: 'Phone',
      value: client.phone,
      href: `tel:${client.phone.trim()}`,
    });
  }
  if (client.country !== null && client.country.trim().length > 0) {
    rows.push({ label: 'Country', value: client.country });
  }
  if (client.timezone !== null && client.timezone.trim().length > 0) {
    rows.push({ label: 'Timezone', value: client.timezone });
  }
  if (client.industry !== null && client.industry.trim().length > 0) {
    rows.push({ label: 'Industry', value: client.industry });
  }
  if (client.source !== null && client.source.trim().length > 0) {
    rows.push({ label: 'Source', value: client.source });
  }
  if (client.payment_terms !== null && client.payment_terms.trim().length > 0) {
    rows.push({ label: 'Payment terms', value: client.payment_terms });
  }

  return (
    <section aria-labelledby="client-overview-heading" className="flex flex-col gap-3">
      <SectionHeading id="client-overview-heading" title="Overview" />
      <div className="rounded-md bg-card p-4 shadow-card">
        {rows.length === 0 ? (
          <p className="text-meta text-muted-foreground">
            No details yet — edit the client to add contact info.
          </p>
        ) : (
          <dl className="flex flex-col">
            {rows.map((row) => (
              <FieldRow key={row.label} label={row.label} value={row.value} href={row.href} />
            ))}
          </dl>
        )}
      </div>
      {client.internal_notes !== null && client.internal_notes.trim().length > 0 && (
        <div className="rounded-md bg-card p-4 shadow-card">
          <Badge variant="warn">Internal — founders only</Badge>
          <p className="mt-2 whitespace-pre-line text-body text-foreground">
            {client.internal_notes}
          </p>
        </div>
      )}
    </section>
  );
}
