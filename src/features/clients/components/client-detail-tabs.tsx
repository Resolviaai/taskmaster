import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  CreditCard,
  DollarSign,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  History,
  Lock,
  Mail,
  Pencil,
  Phone,
  Plus,
  Send,
  Share2,
  Star,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';

import {
  ConfirmDialog,
  EmptyState,
  ModalSheet,
  Money,
  PriorityPill,
  ProgressBar,
  StatusBadge,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  CLIENT_CURRENCY_OPTIONS,
  CLIENT_PRICING_UNIT_OPTIONS,
  createClientContactSchema,
  createClientRateSchema,
  type CreateClientContactInput,
  type CreateClientContactPayload,
  type CreateClientRateInput,
  type CreateClientRatePayload,
} from '@/schemas/clients.schema';
import {
  CLIENT_SHARED_ITEM_STATUSES,
  CLIENT_SHARED_ITEM_STATUS_META,
  type ClientSharedItemStatus,
} from '@/schemas/enums';
import type {
  ClientContactRow,
  ClientHubData,
  ClientRow,
} from '@/services/clients.service';
import {
  formatClientRate,
  formatDateTime,
  formatShortDate,
} from '@/features/clients/utils';

export type ClientDetailTabId =
  | 'overview'
  | 'contacts'
  | 'projects'
  | 'invoices'
  | 'rates'
  | 'notes'
  | 'sharing'
  | 'history';

export const CLIENT_DETAIL_TABS: readonly { id: ClientDetailTabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'projects', label: 'Projects' },
  { id: 'invoices', label: 'Invoices & Payments' },
  { id: 'rates', label: 'Rates' },
  { id: 'notes', label: 'Notes' },
  { id: 'sharing', label: 'Sharing Tracker' },
  { id: 'history', label: 'Status History' },
];

const SELECT_CLASSES =
  'flex h-12 w-full rounded-sm border border-input bg-card px-4 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

/* ========================================================================== */
/* Tab 1: Overview                                                            */
/* ========================================================================== */

export function ClientOverviewTab({
  client,
  onEdit,
}: {
  client: ClientRow;
  onEdit: () => void;
}) {
  const fields: { label: string; value: string | null; icon: React.ComponentType<{ className?: string }>; href?: string }[] = [
    { label: 'Company', value: client.company_name, icon: Building2 },
    { label: 'Email', value: client.email, icon: Mail, href: client.email ? `mailto:${client.email}` : undefined },
    { label: 'Phone', value: client.phone, icon: Phone, href: client.phone ? `tel:${client.phone}` : undefined },
    { label: 'Industry', value: client.industry, icon: FolderKanban },
    { label: 'Source', value: client.source, icon: Share2 },
    { label: 'Country', value: client.country, icon: Globe },
    { label: 'Timezone', value: client.timezone, icon: Clock },
    { label: 'Payment terms', value: client.payment_terms, icon: CreditCard },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-h2 text-foreground">Account profile</h3>
            <p className="mt-0.5 text-meta text-muted-foreground">
              Primary relationship details and billing terms.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={onEdit} className="min-h-[44px]">
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>Edit</span>
          </Button>
        </div>

        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {fields.map(({ label, value, icon: Icon, href }) => (
            <div
              key={label}
              className="flex items-start gap-3 rounded-sm bg-secondary/50 px-3.5 py-3"
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <dt className="text-[12px] font-medium text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 truncate text-[14px] font-medium text-foreground">
                  {value ? (
                    href ? (
                      <a
                        href={href}
                        className="text-green-700 underline-offset-2 hover:underline dark:text-green-300"
                      >
                        {value}
                      </a>
                    ) : (
                      value
                    )
                  ) : (
                    <span className="text-faint">Not set</span>
                  )}
                </dd>
              </div>
            </div>
          ))}
        </dl>
      </Card>

      {/* Founders-only internal notes */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-h2 text-foreground">Internal notes</h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Internal · Founders only
            </span>
          </div>
          <Button variant="ghost" size="sm" onClick={onEdit} className="min-h-[44px]">
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>Update</span>
          </Button>
        </div>
        {client.internal_notes ? (
          <p className="mt-3 whitespace-pre-wrap text-[14px] leading-relaxed text-foreground">
            {client.internal_notes}
          </p>
        ) : (
          <p className="mt-3 text-meta text-muted-foreground">
            No internal notes recorded yet. Use Edit to capture private founder context.
          </p>
        )}
      </Card>
    </div>
  );
}

/* ========================================================================== */
/* Tab 2: Contacts                                                            */
/* ========================================================================== */

export function ClientContactsTab({
  contacts,
  onAddContact,
  onSetPrimary,
  onDeleteContact,
  isAdding,
  isMutating,
}: {
  contacts: ClientContactRow[];
  onAddContact: (values: CreateClientContactPayload) => Promise<void>;
  onSetPrimary: (contactId: string) => Promise<void>;
  onDeleteContact: (contactId: string) => Promise<void>;
  isAdding: boolean;
  isMutating: boolean;
}) {
  const [modalOpen, setModalOpen] = React.useState(false);
  const [contactToDelete, setContactToDelete] = React.useState<ClientContactRow | null>(null);
  const formId = React.useId();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateClientContactInput>({
    resolver: zodResolver(createClientContactSchema),
    defaultValues: {
      name: '',
      designation: '',
      email: '',
      phone: '',
      is_primary: contacts.length === 0,
    },
  });

  React.useEffect(() => {
    if (modalOpen) {
      reset({
        name: '',
        designation: '',
        email: '',
        phone: '',
        is_primary: contacts.length === 0,
      });
    }
  }, [modalOpen, contacts.length, reset]);

  const submitContact = handleSubmit(async (data) => {
    await onAddContact(createClientContactSchema.parse(data));
    setModalOpen(false);
  });

  // Sort primary first, then alphabetical
  const sortedContacts = React.useMemo(
    () =>
      [...contacts].sort((a, b) => {
        if (Boolean(a.is_primary) !== Boolean(b.is_primary)) {
          return a.is_primary ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      }),
    [contacts],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-h2 text-foreground">Contacts ({contacts.length})</h3>
          <p className="text-meta text-muted-foreground">
            Primary stakeholder appears first for quick outreach.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setModalOpen(true)} className="min-h-[44px]">
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>Add contact</span>
        </Button>
      </div>

      {sortedContacts.length === 0 ? (
        <EmptyState
          icon={Users}
          iconTint="teal"
          title="No contacts added yet"
          description="Keep decision-makers, producers, and billing contacts organized here."
          actionLabel="Add first contact"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="space-y-3">
          {sortedContacts.map((contact) => (
            <Card key={contact.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[15px] font-semibold text-foreground">{contact.name}</p>
                  {contact.is_primary ? <Badge variant="success">Primary</Badge> : null}
                </div>
                {contact.designation ? (
                  <p className="mt-0.5 text-meta text-muted-foreground">{contact.designation}</p>
                ) : null}
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-meta text-muted-foreground">
                  {contact.email ? (
                    <a
                      href={`mailto:${contact.email}`}
                      className="inline-flex min-h-[44px] min-w-0 items-center gap-1.5 break-all text-green-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-green-300"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-all">{contact.email}</span>
                    </a>
                  ) : null}
                  {contact.phone ? (
                    <a
                      href={`tel:${contact.phone}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 text-green-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-green-300"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{contact.phone}</span>
                    </a>
                  ) : null}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {!contact.is_primary ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isMutating}
                    onClick={() => void onSetPrimary(contact.id)}
                    className="min-h-[44px]"
                  >
                    <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Set primary</span>
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="iconLg"
                  disabled={isMutating}
                  aria-label={`Remove ${contact.name}`}
                  onClick={() => setContactToDelete(contact)}
                  className="text-muted-foreground hover:text-red-600 dark:hover:text-pill-danger-text"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add contact modal */}
      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add contact"
        description="Add a point of contact for this client."
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={isAdding}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="primary"
              disabled={isAdding}
              className="min-h-[44px]"
            >
              {isAdding ? 'Saving…' : 'Add contact'}
            </Button>
          </div>
        }
      >
        <form id={formId} onSubmit={submitContact} className="space-y-4" noValidate>
          <div>
            <label htmlFor={`${formId}-name`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Full name <span className="text-red-600">*</span>
            </label>
            <Input id={`${formId}-name`} placeholder="e.g. Alex Carter" autoFocus {...register('name')} />
            {errors.name ? (
              <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
                {errors.name.message}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor={`${formId}-designation`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Role / designation
            </label>
            <Input id={`${formId}-designation`} placeholder="e.g. Head of Content" {...register('designation')} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${formId}-email`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Email
              </label>
              <Input id={`${formId}-email`} type="email" placeholder="alex@client.com" {...register('email')} />
              {errors.email ? (
                <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
                  {errors.email.message}
                </p>
              ) : null}
            </div>
            <div>
              <label htmlFor={`${formId}-phone`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Phone
              </label>
              <Input id={`${formId}-phone`} type="tel" placeholder="+1 415 555 0199" {...register('phone')} />
            </div>
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-sm bg-secondary/60 px-3.5 py-2.5">
            <input
              type="checkbox"
              className="h-4 w-4 rounded accent-green-600"
              {...register('is_primary')}
            />
            <span className="text-[14px] font-medium text-foreground">
              Mark as primary contact
            </span>
          </label>
        </form>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(contactToDelete)}
        onClose={() => setContactToDelete(null)}
        tone="destructive"
        title="Remove contact?"
        description={
          contactToDelete
            ? `Remove ${contactToDelete.name} from this client's contact list?`
            : undefined
        }
        confirmLabel="Remove"
        isLoading={isMutating}
        onConfirm={async () => {
          if (!contactToDelete) return;
          await onDeleteContact(contactToDelete.id);
          setContactToDelete(null);
        }}
      />
    </div>
  );
}

/* ========================================================================== */
/* Tab 3: Projects                                                            */
/* ========================================================================== */

export function ClientProjectsTab({
  projects,
  clientId,
}: {
  projects: ClientHubData['projects'];
  clientId?: string;
}) {
  const projectsHref = clientId ? `/projects?client=${encodeURIComponent(clientId)}` : '/projects';
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-h2 text-foreground">Projects ({projects.length})</h3>
          <p className="text-meta text-muted-foreground">
            Delivery pipelines linked directly to this client.
          </p>
        </div>
        <Link
          to={projectsHref}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-foreground transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <span>All projects</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          iconTint="amber"
          title="No linked projects yet"
          description="Projects linked to this client will appear here with deliverable progress."
        />
      ) : (
        <div className="space-y-3">
          {projects.map((project) => (
            <Link
              key={project.id}
              to={`/projects/${project.id}`}
              className="block rounded-md border border-transparent bg-card p-4 shadow-card transition-all duration-150 ease-brand hover:-translate-y-px hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="truncate text-[15px] font-bold text-foreground">{project.name}</h4>
                  {project.description ? (
                    <p className="mt-0.5 line-clamp-1 text-meta text-muted-foreground">
                      {project.description}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <PriorityPill priority={project.priority} />
                  <StatusBadge domain="project" status={project.status} />
                </div>
              </div>

              <div className="mt-3.5">
                <ProgressBar
                  value={project.progressPercent}
                  label="Deliverables"
                  meta={
                    project.totalDeliverables > 0
                      ? `${project.deliveredCount} / ${project.totalDeliverables} deliverables`
                      : 'No deliverables yet'
                  }
                  showPercent={project.totalDeliverables > 0}
                  size="sm"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-4 text-[12px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  Due: {formatShortDate(project.due_date)}
                </span>
                {project.start_date ? (
                  <span>Started: {formatShortDate(project.start_date)}</span>
                ) : null}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/* ========================================================================== */
/* Tab 4: Invoices & Payments ("Outstanding (invoiced)" — Multi-Currency Safe) */
/* ========================================================================== */

export function ClientInvoicesPaymentsTab({
  invoices,
  allocatedPayments,
  financials,
}: {
  invoices: ClientHubData['invoices'];
  allocatedPayments: ClientHubData['allocatedPayments'];
  financials: ClientHubData['financials'];
}) {
  return (
    <div className="space-y-5">
      {/* Explicit multi-currency summary cards — NEVER mixes currencies, NEVER called "revenue" or "balance" */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Card>
          <p className="text-caption text-muted-foreground">Outstanding (invoiced)</p>
          <p className="mt-0.5 text-[12px] text-faint">
            Open invoices (sent, partially paid, overdue) minus allocated completed payments
          </p>
          <div className="mt-3 space-y-1.5">
            {financials.outstandingByCurrency.length === 0 ? (
              <p className="text-stat tabular-nums text-foreground">No open invoices</p>
            ) : (
              financials.outstandingByCurrency.map((item) => (
                <div key={item.currency} className="flex items-baseline justify-between gap-2">
                  <span className="text-[12px] font-semibold text-muted-foreground">
                    {item.currency} · {item.openInvoiceCount}{' '}
                    {item.openInvoiceCount === 1 ? 'open invoice' : 'open invoices'}
                  </span>
                  <Money
                    amount={item.outstandingAmount}
                    currency={item.currency}
                    decimals={2}
                    alignRight
                    className="text-stat font-bold text-foreground"
                  />
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <p className="text-caption text-muted-foreground">Received (allocated)</p>
          <p className="mt-0.5 text-[12px] text-faint">
            Completed payment allocations applied to this client&apos;s invoices
          </p>
          <div className="mt-3 space-y-1.5">
            {financials.receivedByCurrency.length === 0 ? (
              <p className="text-stat tabular-nums text-foreground">No payments allocated</p>
            ) : (
              financials.receivedByCurrency.map((item) => (
                <div key={item.currency} className="flex items-baseline justify-between gap-2">
                  <span className="text-[12px] font-semibold text-muted-foreground">
                    {item.currency}
                  </span>
                  <Money
                    amount={item.amount}
                    currency={item.currency}
                    sign="positive"
                    decimals={2}
                    alignRight
                    className="text-stat font-bold"
                  />
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Invoices List / Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-h2 text-foreground">Invoices ({invoices.length})</h3>
          <Link
            to="/finance?tab=invoices"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-foreground transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <span>Open Finance</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {invoices.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            iconTint="green"
            title="No invoices for this client"
            description="Invoices issued to this client from Finance will appear here with live outstanding totals."
            compact
          />
        ) : (
          <>
            {/* Mobile cards (< md) */}
            <div className="space-y-3 md:hidden">
              {invoices.map((inv) => {
                const balance = financials.byInvoiceId[inv.id];
                return (
                  <Card key={inv.id} className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-bold text-foreground">
                        {inv.invoice_number}
                      </span>
                      <StatusBadge domain="invoice" status={inv.status} />
                    </div>
                    <div className="flex items-center justify-between text-meta text-muted-foreground">
                      <span>Issued {formatShortDate(inv.issue_date)}</span>
                      <span>Due {formatShortDate(inv.due_date)}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 border-t border-border pt-2.5 text-[12px] sm:grid-cols-3">
                      <div className="flex items-baseline justify-between sm:block">
                        <span className="text-faint">Total</span>
                        <Money
                          amount={inv.total_amount}
                          currency={inv.currency}
                          decimals={2}
                          className="font-semibold text-foreground sm:mt-0.5 sm:block"
                        />
                      </div>
                      <div className="flex items-baseline justify-between sm:block">
                        <span className="text-faint">Allocated</span>
                        <Money
                          amount={balance?.allocatedAmount ?? '0.00'}
                          currency={inv.currency}
                          decimals={2}
                          className="font-semibold text-green-700 dark:text-green-300 sm:mt-0.5 sm:block"
                        />
                      </div>
                      <div className="flex items-baseline justify-between sm:block sm:text-right">
                        <span className="text-faint">Outstanding</span>
                        <Money
                          amount={balance?.outstandingAmount ?? '0.00'}
                          currency={inv.currency}
                          decimals={2}
                          alignRight
                          className="font-bold text-foreground sm:mt-0.5"
                        />
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>

            {/* Desktop table (≥ md) — right-aligned tabular-nums money */}
            <div className="hidden overflow-hidden rounded-md border border-border bg-card shadow-card md:block">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-border bg-secondary/50 text-[12px] font-semibold text-muted-foreground">
                    <th className="px-4 py-3">Invoice</th>
                    <th className="px-4 py-3">Issued / Due</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Allocated</th>
                    <th className="px-4 py-3 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {invoices.map((inv) => {
                    const balance = financials.byInvoiceId[inv.id];
                    return (
                      <tr key={inv.id} className="hover:bg-secondary/30">
                        <td className="px-4 py-3 font-semibold text-foreground">
                          {inv.invoice_number}
                          <span className="ml-1.5 text-[11px] font-medium text-faint">
                            ({inv.currency})
                          </span>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          <div>{formatShortDate(inv.issue_date)}</div>
                          <div className="text-[11px] text-faint">
                            Due {formatShortDate(inv.due_date)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge domain="invoice" status={inv.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Money
                            amount={inv.total_amount}
                            currency={inv.currency}
                            decimals={2}
                            alignRight
                            className="font-medium text-foreground"
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Money
                            amount={balance?.allocatedAmount ?? '0.00'}
                            currency={inv.currency}
                            decimals={2}
                            alignRight
                            className="font-medium text-green-700 dark:text-green-300"
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Money
                            amount={balance?.outstandingAmount ?? '0.00'}
                            currency={inv.currency}
                            decimals={2}
                            alignRight
                            className="font-bold text-foreground"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Allocated payments ledger */}
      <div className="space-y-3">
        <h3 className="text-h2 text-foreground">Allocated payments ({allocatedPayments.length})</h3>
        {allocatedPayments.length === 0 ? (
          <Card className="text-meta text-muted-foreground">
            No payment allocations recorded against this client&apos;s invoices yet.
          </Card>
        ) : (
          <div className="space-y-2.5">
            {allocatedPayments.map((payment) => (
              <Card
                key={payment.allocationId}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-semibold text-foreground">
                      Invoice {payment.invoiceNumber}
                    </span>
                    <StatusBadge domain="payment" status={payment.status} />
                  </div>
                  <p className="mt-0.5 text-meta text-muted-foreground">
                    {formatShortDate(payment.paymentDate)}
                    {payment.paymentMethod ? ` · ${payment.paymentMethod}` : ''}
                    {payment.transactionReference ? ` · Ref ${payment.transactionReference}` : ''}
                  </p>
                </div>
                <Money
                  amount={payment.allocatedAmount}
                  currency={payment.currency}
                  sign={payment.status === 'completed' ? 'positive' : 'none'}
                  decimals={2}
                  alignRight
                  className="text-[15px] font-bold"
                />
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ========================================================================== */
/* Tab 5: Rates (Multi-Currency Honest — default USD / minute)                */
/* ========================================================================== */

export function ClientRatesTab({
  rates,
  onAddRate,
  isAdding,
}: {
  rates: ClientHubData['rates'];
  onAddRate: (values: CreateClientRatePayload) => Promise<void>;
  isAdding: boolean;
}) {
  const [modalOpen, setModalOpen] = React.useState(false);
  const formId = React.useId();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateClientRateInput>({
    resolver: zodResolver(createClientRateSchema),
    defaultValues: {
      service_name: '',
      amount: '',
      currency: 'USD',
      pricing_unit: 'minute',
      effective_from: new Date().toISOString().slice(0, 10),
      effective_until: '',
    },
  });

  React.useEffect(() => {
    if (modalOpen) {
      reset({
        service_name: '',
        amount: '',
        currency: 'USD',
        pricing_unit: 'minute',
        effective_from: new Date().toISOString().slice(0, 10),
        effective_until: '',
      });
    }
  }, [modalOpen, reset]);

  const submitRate = handleSubmit(async (data) => {
    await onAddRate(createClientRateSchema.parse(data));
    setModalOpen(false);
  });

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-h2 text-foreground">Service rates ({rates.length})</h3>
          <p className="text-meta text-muted-foreground">
            Each rate renders in its own agreed currency (defaults to USD / minute).
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setModalOpen(true)} className="min-h-[44px]">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add rate</span>
        </Button>
      </div>

      {rates.length === 0 ? (
        <EmptyState
          icon={DollarSign}
          iconTint="green"
          title="No rates configured yet"
          description="Record per-minute, per-video, or retainer pricing in USD, INR, or any currency."
          actionLabel="Add first rate"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="space-y-3">
          {rates.map((rate) => {
            const isExpired = Boolean(rate.effective_until && rate.effective_until < today);
            return (
              <Card
                key={rate.id}
                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-[15px] font-semibold text-foreground">
                      {rate.service_name}
                    </h4>
                    <Badge variant={isExpired ? 'muted' : 'success'}>
                      {isExpired ? 'Ended' : 'Active'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-meta text-muted-foreground">
                    Effective {formatShortDate(rate.effective_from)}
                    {rate.effective_until
                      ? ` to ${formatShortDate(rate.effective_until)}`
                      : ' · Ongoing'}
                  </p>
                </div>

                <div className="text-left sm:text-right">
                  <p className="text-[16px] font-bold tabular-nums text-foreground">
                    {formatClientRate(rate)}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add rate modal */}
      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add service rate"
        description="Specify the exact currency and pricing unit agreed with this client."
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={isAdding}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="primary"
              disabled={isAdding}
              className="min-h-[44px]"
            >
              {isAdding ? 'Saving…' : 'Save rate'}
            </Button>
          </div>
        }
      >
        <form id={formId} onSubmit={submitRate} className="space-y-4" noValidate>
          <div>
            <label htmlFor={`${formId}-service`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Service name <span className="text-red-600">*</span>
            </label>
            <Input
              id={`${formId}-service`}
              placeholder="e.g. YouTube long-form edit"
              autoFocus
              {...register('service_name')}
            />
            {errors.service_name ? (
              <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
                {errors.service_name.message}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor={`${formId}-currency`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Currency
              </label>
              <select id={`${formId}-currency`} className={SELECT_CLASSES} {...register('currency')}>
                {CLIENT_CURRENCY_OPTIONS.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${formId}-amount`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Amount <span className="text-red-600">*</span>
              </label>
              <Input
                id={`${formId}-amount`}
                inputMode="decimal"
                placeholder="120"
                {...register('amount')}
              />
              {errors.amount ? (
                <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
                  {errors.amount.message}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor={`${formId}-unit`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Pricing unit
              </label>
              <select id={`${formId}-unit`} className={SELECT_CLASSES} {...register('pricing_unit')}>
                {CLIENT_PRICING_UNIT_OPTIONS.map((unit) => (
                  <option key={unit} value={unit}>
                    per {unit}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${formId}-from`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Effective from
              </label>
              <Input id={`${formId}-from`} type="date" {...register('effective_from')} />
            </div>
            <div>
              <label htmlFor={`${formId}-until`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Effective until (optional)
              </label>
              <Input id={`${formId}-until`} type="date" {...register('effective_until')} />
              {errors.effective_until ? (
                <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
                  {errors.effective_until.message}
                </p>
              ) : null}
            </div>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}

/* ========================================================================== */
/* Tab 6: Notes (Newest-First Append Feed)                                    */
/* ========================================================================== */

export function ClientNotesTab({
  notes,
  onAddNote,
  isAdding,
}: {
  notes: ClientHubData['notes'];
  onAddNote: (content: string) => Promise<void>;
  isAdding: boolean;
}) {
  const [draft, setDraft] = React.useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    await onAddNote(trimmed);
    setDraft('');
  };

  return (
    <div className="space-y-4">
      <Card>
        <form onSubmit={handleSubmit} className="space-y-3">
          <label htmlFor="client-note-input" className="block text-[13px] font-semibold text-foreground">
            Add a client note
          </label>
          <textarea
            id="client-note-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Call recap, promised follow-up, creative feedback…"
            rows={3}
            maxLength={5000}
            className="flex w-full rounded-sm border border-input bg-background px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={isAdding || draft.trim().length === 0}
              className="min-h-[44px]"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{isAdding ? 'Posting…' : 'Post note'}</span>
            </Button>
          </div>
        </form>
      </Card>

      {notes.length === 0 ? (
        <EmptyState
          icon={FileText}
          iconTint="neutral"
          title="No notes yet"
          description="Post call recaps, client preferences, or context above so both founders stay aligned."
          compact
        />
      ) : (
        <div className="space-y-3">
          {notes.map((note) => (
            <Card key={note.id}>
              <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-foreground">
                {note.content}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {note.authorName ?? 'Founder'}
                </span>
                <span>·</span>
                <span>{formatDateTime(note.created_at)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/* ========================================================================== */
/* Tab 7: Sharing Tracker                                                     */
/* ========================================================================== */

export function ClientSharingTab({
  sharedItems,
}: {
  sharedItems: ClientHubData['sharedItems'];
}) {
  const grouped = React.useMemo(() => {
    const groups = new Map<ClientSharedItemStatus, ClientHubData['sharedItems']>();
    for (const status of CLIENT_SHARED_ITEM_STATUSES) {
      groups.set(status, []);
    }
    for (const item of sharedItems) {
      const key = (
        CLIENT_SHARED_ITEM_STATUSES.includes(item.status as ClientSharedItemStatus)
          ? item.status
          : 'pending'
      ) as ClientSharedItemStatus;
      groups.get(key)!.push(item);
    }
    return groups;
  }, [sharedItems]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-h2 text-foreground">Info-sharing tracker ({sharedItems.length})</h3>
          <p className="text-meta text-muted-foreground">
            Files, samples, and information shared with this client, grouped by status.
          </p>
        </div>
        <Link
          to="/client-sharing"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-foreground transition-colors hover:opacity-90"
        >
          <span>Full tracker</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {sharedItems.length === 0 ? (
        <EmptyState
          icon={Share2}
          iconTint="teal"
          title="No shared items tracked yet"
          description="Deliverables, proposals, and client files logged in Client Info-Sharing appear here."
          compact
        />
      ) : (
        <div className="space-y-5">
          {CLIENT_SHARED_ITEM_STATUSES.map((status) => {
            const items = grouped.get(status) ?? [];
            if (items.length === 0) return null;
            return (
              <section key={status} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <StatusBadge domain="client_shared_item" status={status} />
                  <span className="text-caption text-muted-foreground">
                    {CLIENT_SHARED_ITEM_STATUS_META[status].label} ({items.length})
                  </span>
                </div>
                {items.map((item) => (
                  <Card key={item.id} className="space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-[15px] font-semibold text-foreground">{item.title}</h4>
                        <p className="mt-0.5 text-meta text-muted-foreground">
                          {[
                            item.information_type,
                            item.current_version ? `Version ${item.current_version}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'General item'}
                        </p>
                      </div>
                      <StatusBadge domain="client_shared_item" status={item.status} />
                    </div>

                    {item.latestEvent ? (
                      <div className="rounded-sm bg-secondary/60 px-3 py-2 text-[12px] text-muted-foreground">
                        Last shared
                        {item.latestEvent.channel ? ` via ${item.latestEvent.channel}` : ''}
                        {item.latestEvent.shared_at
                          ? ` on ${formatDateTime(item.latestEvent.shared_at)}`
                          : ''}
                        {item.latestEvent.recipientCount > 0
                          ? ` · ${item.latestEvent.recipientCount} ${item.latestEvent.recipientCount === 1 ? 'recipient' : 'recipients'}`
                          : ''}
                      </div>
                    ) : (
                      <p className="text-[12px] text-faint">No share event logged yet.</p>
                    )}
                  </Card>
                ))}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ========================================================================== */
/* Tab 8: Status History (Append-Only Audit Timeline)                         */
/* ========================================================================== */

export function ClientStatusHistoryTab({
  statusHistory,
}: {
  statusHistory: ClientHubData['statusHistory'];
}) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-h2 text-foreground">Status history ({statusHistory.length})</h3>
        <p className="text-meta text-muted-foreground">
          Immutable log of every lifecycle stage transition for this client.
        </p>
      </div>

      {statusHistory.length === 0 ? (
        <EmptyState
          icon={History}
          iconTint="neutral"
          title="No status transitions recorded"
          description="Changes made via Change Status are automatically recorded here."
          compact
        />
      ) : (
        <ol className="space-y-3">
          {statusHistory.map((entry) => (
            <li key={entry.id}>
              <Card className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  {entry.old_status ? (
                    <>
                      <StatusBadge domain="client" status={entry.old_status} />
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    </>
                  ) : (
                    <span className="text-[12px] font-medium text-muted-foreground">Created as</span>
                  )}
                  <StatusBadge domain="client" status={entry.new_status} />
                </div>
                <div className="text-[12px] text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {entry.changedByName ?? 'Founder'}
                  </span>
                  <span className="mx-1.5">·</span>
                  <span>{formatDateTime(entry.created_at)}</span>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
