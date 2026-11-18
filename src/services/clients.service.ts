import {
  AppError,
  formatDecimalForStorage,
  normalizeSupabaseError,
  nowIso,
  validateInput,
} from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  clientStatusChangeSchema,
  createClientContactSchema,
  createClientNoteSchema,
  createClientRateSchema,
  createClientSchema,
  updateClientSchema,
  type ClientStatusChangeInput,
  type CreateClientContactInput,
  type CreateClientInput,
  type CreateClientNoteInput,
  type CreateClientRateInput,
  type UpdateClientInput,
} from '@/schemas/clients.schema';
import { CLIENT_STATUS_META, type ClientStatus } from '@/schemas/enums';
import type { Database } from '@/types/database.types';
import {
  computeClientInvoicedFinancials,
  sortClients,
  type ClientInvoicedFinancials,
} from '@/features/clients/utils';

/* ========================================================================== */
/* Exported Row & View Types                                                  */
/* ========================================================================== */

export type ClientRow = Database['public']['Tables']['clients']['Row'];
export type ClientContactRow = Database['public']['Tables']['client_contacts']['Row'];
export type ClientNoteRow = Database['public']['Tables']['client_notes']['Row'];
export type ClientRateRow = Database['public']['Tables']['client_rates']['Row'];
export type ClientStatusHistoryRow = Database['public']['Tables']['client_status_history']['Row'];
export type ClientSharedItemRow = Database['public']['Tables']['client_shared_items']['Row'];
export type ClientShareEventRow = Database['public']['Tables']['client_share_events']['Row'];
export type ProjectRow = Database['public']['Tables']['projects']['Row'];
export type InvoiceRow = Database['public']['Tables']['invoices']['Row'];

export interface ClientCurrentProjectSummary {
  id: string;
  name: string;
  status: string;
  priority: string;
  due_date: string | null;
  deliveredCount: number;
  totalDeliverables: number;
  progressPercent: number;
}

export interface ClientListItem extends ClientRow {
  currentProject: ClientCurrentProjectSummary | null;
  projectCount: number;
}

export interface ClientProjectWithProgress {
  id: string;
  name: string;
  description: string | null;
  status: string;
  priority: string;
  start_date: string | null;
  due_date: string | null;
  completed_at: string | null;
  deliveredCount: number;
  totalDeliverables: number;
  progressPercent: number;
}

export interface ClientAllocatedPayment {
  allocationId: string;
  invoiceId: string;
  invoiceNumber: string;
  paymentId: string;
  allocatedAmount: string;
  paymentAmount: string;
  currency: string;
  paymentDate: string;
  paymentMethod: string | null;
  transactionReference: string | null;
  status: string;
  description: string | null;
}

export interface ClientSharedItemWithLatestEvent extends ClientSharedItemRow {
  latestEvent: {
    id: string;
    channel: string | null;
    version_shared: string | null;
    notes: string | null;
    shared_by: string | null;
    shared_by_name: string | null;
    shared_at: string | null;
    recipientCount: number;
  } | null;
}

export interface ClientNoteWithAuthor extends ClientNoteRow {
  authorName: string | null;
}

export interface ClientStatusHistoryWithActor extends ClientStatusHistoryRow {
  changedByName: string | null;
}

export type ClientLookupResult =
  | { status: 'found'; client: ClientRow }
  | { status: 'deleted'; clientName: string }
  | { status: 'not_found' };

export interface ClientHubData {
  contacts: ClientContactRow[];
  rates: ClientRateRow[];
  notes: ClientNoteWithAuthor[];
  projects: ClientProjectWithProgress[];
  invoices: InvoiceRow[];
  allocatedPayments: ClientAllocatedPayment[];
  financials: ClientInvoicedFinancials;
  sharedItems: ClientSharedItemWithLatestEvent[];
  statusHistory: ClientStatusHistoryWithActor[];
}

/* ========================================================================== */
/* Explicit Column Lists (Zero SELECT *)                                      */
/* ========================================================================== */

const CLIENT_COLUMNS =
  'id, organization_id, name, company_name, email, phone, country, timezone, industry, source, status, payment_terms, internal_notes, created_by, created_at, updated_at, deleted_at';

const CLIENT_CONTACT_COLUMNS =
  'id, organization_id, client_id, name, email, phone, designation, is_primary, created_at';

const CLIENT_NOTE_COLUMNS =
  'id, organization_id, client_id, content, created_by, created_at';

const CLIENT_RATE_COLUMNS =
  'id, organization_id, client_id, service_name, amount, currency, pricing_unit, effective_from, effective_until, created_at';

const CLIENT_STATUS_HISTORY_COLUMNS =
  'id, organization_id, client_id, old_status, new_status, changed_by, created_at';

const CLIENT_SHARED_ITEM_COLUMNS =
  'id, organization_id, client_id, title, description, information_type, current_version, status, created_by, created_at';

const CLIENT_SHARE_EVENT_COLUMNS =
  'id, organization_id, shared_item_id, channel, version_shared, notes, shared_by, shared_at';

const PROJECT_LIST_COLUMNS =
  'id, client_id, name, description, status, priority, start_date, due_date, completed_at, updated_at, created_at';

const INVOICE_COLUMNS =
  'id, organization_id, client_id, invoice_number, issue_date, due_date, currency, subtotal, tax_amount, discount_amount, total_amount, status, notes, created_at, updated_at';

/* ========================================================================== */
/* Internal Helpers                                                           */
/* ========================================================================== */

const PROJECT_PICK_PRIORITY: Record<string, number> = {
  active: 0,
  planning: 1,
  on_hold: 2,
  completed: 3,
  cancelled: 4,
};

function computeDeliverablePercent(delivered: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((delivered / total) * 100);
}

async function resolveProfileNames(
  userIds: readonly (string | null | undefined)[],
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => typeof id === 'string' && id.length > 0)),
  );
  const map = new Map<string, string>();
  if (uniqueIds.length === 0) return map;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email')
    .in('id', uniqueIds);

  if (error || !data) {
    // Non-fatal: display fallback label instead of failing the entire detail view
    return map;
  }

  for (const row of data) {
    const label = row.full_name?.trim() || row.email?.trim() || 'Founder';
    map.set(row.id, label);
  }
  return map;
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/* ========================================================================== */
/* Directory Query (Batched — Zero N+1)                                       */
/* ========================================================================== */

/**
 * Fetches all non-deleted clients for an organization and batch-loads each
 * client's active/current project + deliverables progress in O(1) queries.
 */
export async function listClientsWithProjects(organizationId: string): Promise<ClientListItem[]> {
  try {
    const { data: clients, error: clientsErr } = await supabase
      .from('clients')
      .select(CLIENT_COLUMNS)
      .eq('organization_id', organizationId)
      .is('deleted_at', null);

    if (clientsErr) throw clientsErr;
    const rows = clients ?? [];
    if (rows.length === 0) return [];

    const clientIds = rows.map((c) => c.id);

    // Single batched query for all projects linked to these clients
    const { data: projects, error: projectsErr } = await supabase
      .from('projects')
      .select(PROJECT_LIST_COLUMNS)
      .eq('organization_id', organizationId)
      .in('client_id', clientIds);

    if (projectsErr) throw projectsErr;
    const projectRows = projects ?? [];

    // Single batched query for deliverables across all fetched projects
    const deliverablesByProject = new Map<string, { delivered: number; total: number }>();
    if (projectRows.length > 0) {
      const projectIds = projectRows.map((p) => p.id);
      const { data: deliverables, error: delivErr } = await supabase
        .from('project_deliverables')
        .select('id, project_id, status')
        .eq('organization_id', organizationId)
        .in('project_id', projectIds);

      if (delivErr) throw delivErr;

      for (const item of deliverables ?? []) {
        const entry = deliverablesByProject.get(item.project_id) ?? { delivered: 0, total: 0 };
        entry.total += 1;
        if (item.status === 'delivered') {
          entry.delivered += 1;
        }
        deliverablesByProject.set(item.project_id, entry);
      }
    }

    // Group projects per client and select the best current project
    const projectsByClient = new Map<string, typeof projectRows>();
    for (const proj of projectRows) {
      if (!proj.client_id) continue;
      const list = projectsByClient.get(proj.client_id) ?? [];
      list.push(proj);
      projectsByClient.set(proj.client_id, list);
    }

    const enriched: ClientListItem[] = rows.map((client) => {
      const linked = projectsByClient.get(client.id) ?? [];
      if (linked.length === 0) {
        return {
          ...client,
          currentProject: null,
          projectCount: 0,
        };
      }

      // Prefer active → planning → on_hold → completed → cancelled, then most recently updated
      const sortedProjects = [...linked].sort((a, b) => {
        const rankA = PROJECT_PICK_PRIORITY[a.status] ?? 99;
        const rankB = PROJECT_PICK_PRIORITY[b.status] ?? 99;
        if (rankA !== rankB) return rankA - rankB;
        const timeA = a.updated_at ?? a.created_at ?? '';
        const timeB = b.updated_at ?? b.created_at ?? '';
        return timeB.localeCompare(timeA);
      });

      const primary = sortedProjects[0]!;
      const counts = deliverablesByProject.get(primary.id) ?? { delivered: 0, total: 0 };

      return {
        ...client,
        projectCount: linked.length,
        currentProject: {
          id: primary.id,
          name: primary.name,
          status: primary.status,
          priority: primary.priority,
          due_date: primary.due_date,
          deliveredCount: counts.delivered,
          totalDeliverables: counts.total,
          progressPercent: computeDeliverablePercent(counts.delivered, counts.total),
        },
      };
    });

    return sortClients(enriched);
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/* ========================================================================== */
/* Detail Lookups (Discriminated Deleted vs Not Found + 360° Hub Data)        */
/* ========================================================================== */

/**
 * Fetches a single client scoped to `organizationId`, explicitly distinguishing
 * a soft-deleted client from a missing/invalid ID so `/clients/:id` renders
 * `"This client is deleted"` cleanly.
 */
export async function getClientById(
  organizationId: string,
  clientId: string,
): Promise<ClientLookupResult> {
  try {
    const { data, error } = await supabase
      .from('clients')
      .select(CLIENT_COLUMNS)
      .eq('organization_id', organizationId)
      .eq('id', clientId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return { status: 'not_found' };
    if (data.deleted_at) {
      return { status: 'deleted', clientName: data.name };
    }
    return { status: 'found', client: data };
  } catch (cause) {
    const normalized = normalizeSupabaseError(cause);
    if (normalized.code === 'VALIDATION') {
      // Malformed UUID in route param -> treat as not found cleanly
      return { status: 'not_found' };
    }
    throw normalized;
  }
}

/**
 * Loads all 360° Client Hub panels (contacts, rates, notes, projects +
 * deliverables, invoices + allocated completed payments, shared items + latest
 * share events + recipient counts, status history) with batched queries.
 */
export async function getClientHubData(
  organizationId: string,
  clientId: string,
): Promise<ClientHubData> {
  try {
    const [
      contactsRes,
      ratesRes,
      notesRes,
      projectsRes,
      invoicesRes,
      sharedItemsRes,
      statusHistoryRes,
    ] = await Promise.all([
      supabase
        .from('client_contacts')
        .select(CLIENT_CONTACT_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('client_id', clientId)
        .order('is_primary', { ascending: false, nullsFirst: false })
        .order('name', { ascending: true }),
      supabase
        .from('client_rates')
        .select(CLIENT_RATE_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('client_id', clientId)
        .order('effective_from', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('client_notes')
        .select(CLIENT_NOTE_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('client_id', clientId)
        .order('created_at', { ascending: false }),
      supabase
        .from('projects')
        .select(PROJECT_LIST_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('client_id', clientId)
        .order('due_date', { ascending: true, nullsFirst: false }),
      supabase
        .from('invoices')
        .select(INVOICE_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('client_id', clientId)
        .order('issue_date', { ascending: false }),
      supabase
        .from('client_shared_items')
        .select(CLIENT_SHARED_ITEM_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('client_id', clientId)
        .order('created_at', { ascending: false }),
      supabase
        .from('client_status_history')
        .select(CLIENT_STATUS_HISTORY_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('client_id', clientId)
        .order('created_at', { ascending: false }),
    ]);

    if (contactsRes.error) throw contactsRes.error;
    if (ratesRes.error) throw ratesRes.error;
    if (notesRes.error) throw notesRes.error;
    if (projectsRes.error) throw projectsRes.error;
    if (invoicesRes.error) throw invoicesRes.error;
    if (sharedItemsRes.error) throw sharedItemsRes.error;
    if (statusHistoryRes.error) throw statusHistoryRes.error;

    const contacts = contactsRes.data ?? [];
    const rates = ratesRes.data ?? [];
    const notes = notesRes.data ?? [];
    const projects = projectsRes.data ?? [];
    const invoices = invoicesRes.data ?? [];
    const sharedItems = sharedItemsRes.data ?? [];
    const statusHistory = statusHistoryRes.data ?? [];

    // Second wave: strictly batched lookups for deliverables, allocations, share events
    const projectIds = projects.map((p) => p.id);
    const invoiceIds = invoices.map((inv) => inv.id);
    const sharedItemIds = sharedItems.map((item) => item.id);

    const [deliverablesRes, allocationsRes, shareEventsRes] = await Promise.all([
      projectIds.length > 0
        ? supabase
            .from('project_deliverables')
            .select('id, project_id, status')
            .eq('organization_id', organizationId)
            .in('project_id', projectIds)
        : Promise.resolve({ data: [], error: null }),
      invoiceIds.length > 0
        ? supabase
            .from('payment_allocations')
            .select('id, payment_id, invoice_id, amount, created_at')
            .eq('organization_id', organizationId)
            .in('invoice_id', invoiceIds)
        : Promise.resolve({ data: [], error: null }),
      sharedItemIds.length > 0
        ? supabase
            .from('client_share_events')
            .select(CLIENT_SHARE_EVENT_COLUMNS)
            .eq('organization_id', organizationId)
            .in('shared_item_id', sharedItemIds)
            .order('shared_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (deliverablesRes.error) throw deliverablesRes.error;
    if (allocationsRes.error) throw allocationsRes.error;
    if (shareEventsRes.error) throw shareEventsRes.error;

    const deliverables = deliverablesRes.data ?? [];
    const allocations = allocationsRes.data ?? [];
    const shareEvents = shareEventsRes.data ?? [];

    // Third wave: payment_records + share recipients + profile display names in parallel
    const paymentIds = Array.from(new Set(allocations.map((a) => a.payment_id)));
    const latestEventByItem = new Map<string, ClientShareEventRow>();
    for (const ev of shareEvents) {
      if (!latestEventByItem.has(ev.shared_item_id)) {
        latestEventByItem.set(ev.shared_item_id, ev);
      }
    }
    const latestEventIds = Array.from(latestEventByItem.values()).map((e) => e.id);

    const actorUserIds: (string | null | undefined)[] = [
      ...notes.map((n) => n.created_by),
      ...statusHistory.map((h) => h.changed_by),
      ...Array.from(latestEventByItem.values()).map((e) => e.shared_by),
    ];

    const [paymentsRes, recipientsRes, profileNames] = await Promise.all([
      paymentIds.length > 0
        ? supabase
            .from('payment_records')
            .select(
              'id, amount, currency, payment_date, payment_method, transaction_reference, status, description',
            )
            .eq('organization_id', organizationId)
            .in('id', paymentIds)
        : Promise.resolve({ data: [], error: null }),
      latestEventIds.length > 0
        ? supabase
            .from('client_share_recipients')
            .select('id, share_event_id')
            .eq('organization_id', organizationId)
            .in('share_event_id', latestEventIds)
        : Promise.resolve({ data: [], error: null }),
      resolveProfileNames(actorUserIds),
    ]);

    if (paymentsRes.error) throw paymentsRes.error;
    if (recipientsRes.error) throw recipientsRes.error;

    // Build project progress map
    const delivCounts = new Map<string, { delivered: number; total: number }>();
    for (const d of deliverables) {
      const entry = delivCounts.get(d.project_id) ?? { delivered: 0, total: 0 };
      entry.total += 1;
      if (d.status === 'delivered') entry.delivered += 1;
      delivCounts.set(d.project_id, entry);
    }

    const projectsWithProgress: ClientProjectWithProgress[] = projects
      .map((p) => {
        const counts = delivCounts.get(p.id) ?? { delivered: 0, total: 0 };
        return {
          id: p.id,
          name: p.name,
          description: p.description,
          status: p.status,
          priority: p.priority,
          start_date: p.start_date,
          due_date: p.due_date,
          completed_at: p.completed_at,
          deliveredCount: counts.delivered,
          totalDeliverables: counts.total,
          progressPercent: computeDeliverablePercent(counts.delivered, counts.total),
        };
      })
      .sort((a, b) => {
        const rankA = PROJECT_PICK_PRIORITY[a.status] ?? 99;
        const rankB = PROJECT_PICK_PRIORITY[b.status] ?? 99;
        if (rankA !== rankB) return rankA - rankB;
        return a.name.localeCompare(b.name);
      });

    // Build invoice + payment allocation joins (strictly BigInt math)
    const paymentById = new Map((paymentsRes.data ?? []).map((p) => [p.id, p]));
    const invoiceById = new Map(invoices.map((inv) => [inv.id, inv]));

    const allocationInputs = allocations.map((alloc) => {
      const payment = paymentById.get(alloc.payment_id);
      return {
        invoice_id: alloc.invoice_id,
        amount: alloc.amount,
        payment_status: payment?.status ?? 'pending',
        payment_currency: payment?.currency ?? null,
      };
    });

    const financials = computeClientInvoicedFinancials(invoices, allocationInputs);

    const allocatedPayments: ClientAllocatedPayment[] = allocations
      .map((alloc) => {
        const payment = paymentById.get(alloc.payment_id);
        const invoice = alloc.invoice_id ? invoiceById.get(alloc.invoice_id) : undefined;
        if (!payment || !invoice) return null;
        return {
          allocationId: alloc.id,
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoice_number,
          paymentId: payment.id,
          allocatedAmount: alloc.amount,
          paymentAmount: payment.amount,
          currency: payment.currency,
          paymentDate: payment.payment_date,
          paymentMethod: payment.payment_method,
          transactionReference: payment.transaction_reference,
          status: payment.status,
          description: payment.description,
        };
      })
      .filter((row): row is ClientAllocatedPayment => row !== null)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));

    // Build shared items with latest event + recipient counts
    const recipientCountByEvent = new Map<string, number>();
    for (const r of recipientsRes.data ?? []) {
      recipientCountByEvent.set(
        r.share_event_id,
        (recipientCountByEvent.get(r.share_event_id) ?? 0) + 1,
      );
    }

    const sharedItemsWithEvents: ClientSharedItemWithLatestEvent[] = sharedItems.map((item) => {
      const latest = latestEventByItem.get(item.id);
      return {
        ...item,
        latestEvent: latest
          ? {
              id: latest.id,
              channel: latest.channel,
              version_shared: latest.version_shared,
              notes: latest.notes,
              shared_by: latest.shared_by,
              shared_by_name: latest.shared_by ? (profileNames.get(latest.shared_by) ?? null) : null,
              shared_at: latest.shared_at,
              recipientCount: recipientCountByEvent.get(latest.id) ?? 0,
            }
          : null,
      };
    });

    const notesWithAuthors: ClientNoteWithAuthor[] = notes.map((note) => ({
      ...note,
      authorName: note.created_by ? (profileNames.get(note.created_by) ?? 'Founder') : null,
    }));

    const statusHistoryWithActors: ClientStatusHistoryWithActor[] = statusHistory.map((row) => ({
      ...row,
      changedByName: row.changed_by ? (profileNames.get(row.changed_by) ?? 'Founder') : null,
    }));

    return {
      contacts,
      rates,
      notes: notesWithAuthors,
      projects: projectsWithProgress,
      invoices,
      allocatedPayments,
      financials,
      sharedItems: sharedItemsWithEvents,
      statusHistory: statusHistoryWithActors,
    };
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/* ========================================================================== */
/* Mutations                                                                  */
/* ========================================================================== */

/**
 * Creates a client (default `status='prospect'`) and appends the initial
 * `client_status_history` audit row.
 */
export async function createClient(
  organizationId: string,
  userId: string,
  input: CreateClientInput,
): Promise<ClientRow> {
  const validated = validateInput(createClientSchema, input);
  const now = nowIso();

  try {
    const initialStatus = validated.status ?? 'prospect';
    const { data, error } = await supabase
      .from('clients')
      .insert({
        organization_id: organizationId,
        name: validated.name,
        company_name: validated.company_name ?? null,
        email: validated.email ?? null,
        phone: validated.phone ?? null,
        country: validated.country ?? null,
        timezone: validated.timezone ?? null,
        industry: validated.industry ?? null,
        source: validated.source ?? null,
        status: initialStatus,
        payment_terms: validated.payment_terms ?? null,
        internal_notes: validated.internal_notes ?? null,
        created_by: userId,
        updated_at: now,
      })
      .select(CLIENT_COLUMNS)
      .single();

    if (error) throw error;

    // Record initial lifecycle entry in append-only client_status_history
    const { error: historyErr } = await supabase.from('client_status_history').insert({
      organization_id: organizationId,
      client_id: data.id,
      old_status: null,
      new_status: initialStatus,
      changed_by: userId,
    });

    if (historyErr) {
      console.error('[clients.service] initial status history insert failed:', historyErr.message);
    }

    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/**
 * Updates editable client fields. If `status` changes as part of an edit,
 * also appends a `client_status_history` row so lifecycle history never drifts.
 */
export async function updateClient(
  organizationId: string,
  clientId: string,
  userId: string,
  input: UpdateClientInput,
  previousStatus?: ClientStatus,
): Promise<ClientRow> {
  const validated = validateInput(updateClientSchema, input);
  const now = nowIso();

  try {
    let resolvedOldStatus: string | null = previousStatus ?? null;
    if (validated.status !== undefined && resolvedOldStatus === null) {
      const { data: current } = await supabase
        .from('clients')
        .select('status')
        .eq('organization_id', organizationId)
        .eq('id', clientId)
        .is('deleted_at', null)
        .maybeSingle();
      resolvedOldStatus = current?.status ?? null;
    }

    const updatePayload: Database['public']['Tables']['clients']['Update'] = {
      updated_at: now,
    };

    if (validated.name !== undefined) updatePayload.name = validated.name;
    if (validated.company_name !== undefined) updatePayload.company_name = validated.company_name;
    if (validated.email !== undefined) updatePayload.email = validated.email;
    if (validated.phone !== undefined) updatePayload.phone = validated.phone;
    if (validated.country !== undefined) updatePayload.country = validated.country;
    if (validated.timezone !== undefined) updatePayload.timezone = validated.timezone;
    if (validated.industry !== undefined) updatePayload.industry = validated.industry;
    if (validated.source !== undefined) updatePayload.source = validated.source;
    if (validated.status !== undefined) updatePayload.status = validated.status;
    if (validated.payment_terms !== undefined) updatePayload.payment_terms = validated.payment_terms;
    if (validated.internal_notes !== undefined) {
      updatePayload.internal_notes = validated.internal_notes;
    }

    const { data, error } = await supabase
      .from('clients')
      .update(updatePayload)
      .eq('organization_id', organizationId)
      .eq('id', clientId)
      .is('deleted_at', null)
      .select(CLIENT_COLUMNS)
      .single();

    if (error) throw error;

    if (
      validated.status !== undefined &&
      resolvedOldStatus !== null &&
      resolvedOldStatus !== validated.status
    ) {
      const { error: historyErr } = await supabase.from('client_status_history').insert({
        organization_id: organizationId,
        client_id: clientId,
        old_status: resolvedOldStatus,
        new_status: validated.status,
        changed_by: userId,
      });
      if (historyErr) throw historyErr;
    }

    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/**
 * Transitions a client's status AND inserts an append-only `client_status_history`
 * row (`old_status`, `new_status`, `changed_by`). When optional `notes` are
 * provided, also appends a timestamped note in `client_notes` (the live
 * `client_status_history` table has no `notes` column per `docs/db/TABLES.md`).
 */
export async function changeClientStatus(
  organizationId: string,
  clientId: string,
  userId: string,
  input: ClientStatusChangeInput,
): Promise<ClientRow> {
  const validated = validateInput(clientStatusChangeSchema, input);
  const now = nowIso();

  try {
    // Verify current DB status so audit history is always accurate
    const { data: current, error: fetchErr } = await supabase
      .from('clients')
      .select('id, status')
      .eq('organization_id', organizationId)
      .eq('id', clientId)
      .is('deleted_at', null)
      .single();

    if (fetchErr) throw fetchErr;

    const oldStatus = current.status;
    if (oldStatus === validated.new_status) {
      throw new AppError({
        code: 'VALIDATION',
        message: 'Client is already in that status.',
        status: 400,
      });
    }

    const { data: updated, error: updateErr } = await supabase
      .from('clients')
      .update({
        status: validated.new_status,
        updated_at: now,
      })
      .eq('organization_id', organizationId)
      .eq('id', clientId)
      .is('deleted_at', null)
      .select(CLIENT_COLUMNS)
      .single();

    if (updateErr) throw updateErr;

    const { error: historyErr } = await supabase.from('client_status_history').insert({
      organization_id: organizationId,
      client_id: clientId,
      old_status: oldStatus,
      new_status: validated.new_status,
      changed_by: userId,
    });

    if (historyErr) throw historyErr;

    if (validated.notes) {
      const oldLabel = CLIENT_STATUS_META[oldStatus as ClientStatus]?.label ?? oldStatus;
      const newLabel = CLIENT_STATUS_META[validated.new_status]?.label ?? validated.new_status;
      const { error: noteErr } = await supabase.from('client_notes').insert({
        organization_id: organizationId,
        client_id: clientId,
        content: `Status changed (${oldLabel} → ${newLabel}): ${validated.notes}`,
        created_by: userId,
      });
      if (noteErr) {
        console.error('[clients.service] status note append failed:', noteErr.message);
      }
    }

    return updated;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/**
 * Soft-deletes a client by setting `deleted_at` and `updated_at`.
 * Preserves linked projects, invoices, and payments intact.
 */
export async function softDeleteClient(organizationId: string, clientId: string): Promise<void> {
  const now = nowIso();
  try {
    const { error } = await supabase
      .from('clients')
      .update({
        deleted_at: now,
        updated_at: now,
      })
      .eq('organization_id', organizationId)
      .eq('id', clientId)
      .is('deleted_at', null);

    if (error) throw error;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/** Adds a contact to a client, ensuring single primary when `is_primary` is checked. */
export async function createClientContact(
  organizationId: string,
  clientId: string,
  input: CreateClientContactInput,
): Promise<ClientContactRow> {
  const validated = validateInput(createClientContactSchema, input);

  try {
    if (validated.is_primary) {
      const { error: clearErr } = await supabase
        .from('client_contacts')
        .update({ is_primary: false })
        .eq('organization_id', organizationId)
        .eq('client_id', clientId)
        .eq('is_primary', true);
      if (clearErr) throw clearErr;
    }

    const { data, error } = await supabase
      .from('client_contacts')
      .insert({
        organization_id: organizationId,
        client_id: clientId,
        name: validated.name,
        email: validated.email ?? null,
        phone: validated.phone ?? null,
        designation: validated.designation ?? null,
        is_primary: validated.is_primary,
      })
      .select(CLIENT_CONTACT_COLUMNS)
      .single();

    if (error) throw error;
    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/** Promotes an existing contact to primary for a client. */
export async function setPrimaryClientContact(
  organizationId: string,
  clientId: string,
  contactId: string,
): Promise<void> {
  try {
    const { error: clearErr } = await supabase
      .from('client_contacts')
      .update({ is_primary: false })
      .eq('organization_id', organizationId)
      .eq('client_id', clientId)
      .eq('is_primary', true);
    if (clearErr) throw clearErr;

    const { error } = await supabase
      .from('client_contacts')
      .update({ is_primary: true })
      .eq('organization_id', organizationId)
      .eq('client_id', clientId)
      .eq('id', contactId);
    if (error) throw error;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/** Deletes a client contact (standard non-financial CRM table). */
export async function deleteClientContact(
  organizationId: string,
  clientId: string,
  contactId: string,
): Promise<void> {
  try {
    const { error } = await supabase
      .from('client_contacts')
      .delete()
      .eq('organization_id', organizationId)
      .eq('client_id', clientId)
      .eq('id', contactId);
    if (error) throw error;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/** Appends a new founder note to a client's feed. */
export async function createClientNote(
  organizationId: string,
  clientId: string,
  userId: string,
  input: CreateClientNoteInput,
): Promise<ClientNoteRow> {
  const validated = validateInput(createClientNoteSchema, input);

  try {
    const { data, error } = await supabase
      .from('client_notes')
      .insert({
        organization_id: organizationId,
        client_id: clientId,
        content: validated.content,
        created_by: userId,
      })
      .select(CLIENT_NOTE_COLUMNS)
      .single();

    if (error) throw error;
    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/** Creates a client rate preserving its explicit currency (default USD) and pricing unit (default minute). */
export async function createClientRate(
  organizationId: string,
  clientId: string,
  input: CreateClientRateInput,
): Promise<ClientRateRow> {
  const validated = validateInput(createClientRateSchema, input);
  const normalizedAmount = formatDecimalForStorage(validated.amount, 2);

  try {
    const { data, error } = await supabase
      .from('client_rates')
      .insert({
        organization_id: organizationId,
        client_id: clientId,
        service_name: validated.service_name,
        amount: normalizedAmount,
        currency: validated.currency ?? 'USD',
        pricing_unit: validated.pricing_unit ?? 'minute',
        effective_from: validated.effective_from ?? todayIsoDate(),
        effective_until: validated.effective_until ?? null,
      })
      .select(CLIENT_RATE_COLUMNS)
      .single();

    if (error) throw error;
    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}
