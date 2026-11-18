import { normalizeSupabaseError, nowIso, validateInput } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  createSharedItemSchema,
  logShareEventSchema,
  resolvePostShareStatus,
  updateSharedItemSchema,
  type CreateSharedItemInput,
  type LogShareEventInput,
  type UpdateSharedItemInput,
} from '@/schemas/client-sharing.schema';
import type { ClientSharedItemStatus } from '@/schemas/enums';
import type { Database } from '@/types/database.types';
import { sortSharedItems } from '@/features/client-sharing/utils';

/* ========================================================================== */
/* Types                                                                      */
/* ========================================================================== */

export type SharedItemRow = Database['public']['Tables']['client_shared_items']['Row'];
export type ShareEventRow = Database['public']['Tables']['client_share_events']['Row'];
export type ShareRecipientRow = Database['public']['Tables']['client_share_recipients']['Row'];

export interface SharingClientOption {
  id: string;
  name: string;
  company_name: string | null;
  email: string | null;
  status: string;
  contacts: Array<{
    id: string;
    name: string;
    email: string | null;
    designation: string | null;
    is_primary: boolean | null;
  }>;
}

export interface ShareEventWithRecipients extends ShareEventRow {
  sharedByName: string | null;
  recipients: ShareRecipientRow[];
}

export interface SharedItemWithContext extends SharedItemRow {
  client: {
    id: string;
    name: string;
    company_name: string | null;
    status: string;
  } | null;
  createdByName: string | null;
  shareCount: number;
  latestEvent: ShareEventWithRecipients | null;
  latestSharedAt: string | null;
  events: ShareEventWithRecipients[];
}

/* ========================================================================== */
/* Explicit Column Lists (Zero SELECT *)                                      */
/* ========================================================================== */

const SHARED_ITEM_COLUMNS =
  'id, organization_id, client_id, title, description, information_type, current_version, status, created_by, created_at';

const SHARE_EVENT_COLUMNS =
  'id, organization_id, shared_item_id, channel, version_shared, notes, shared_by, shared_at';

const SHARE_RECIPIENT_COLUMNS =
  'id, organization_id, share_event_id, contact_name, contact_email';

/* ========================================================================== */
/* Internal Helpers                                                           */
/* ========================================================================== */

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

  if (error || !data) return map;

  for (const row of data) {
    map.set(row.id, row.full_name?.trim() || row.email?.trim() || 'Founder');
  }
  return map;
}

/* ========================================================================== */
/* Queries (Strictly Batched — Zero N+1)                                      */
/* ========================================================================== */

/**
 * Fetches all `client_shared_items` for an organization along with batched
 * client metadata, share events (newest first), recipients, and founder names.
 */
export async function listSharedItems(organizationId: string): Promise<SharedItemWithContext[]> {
  try {
    const [itemsRes, clientsRes] = await Promise.all([
      supabase
        .from('client_shared_items')
        .select(SHARED_ITEM_COLUMNS)
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false }),
      supabase
        .from('clients')
        .select('id, name, company_name, status')
        .eq('organization_id', organizationId)
        .is('deleted_at', null),
    ]);

    if (itemsRes.error) throw itemsRes.error;
    if (clientsRes.error) throw clientsRes.error;

    const items = itemsRes.data ?? [];
    if (items.length === 0) return [];

    const clientById = new Map((clientsRes.data ?? []).map((c) => [c.id, c]));
    const itemIds = items.map((i) => i.id);

    // Batch 2: all share events for these items
    const { data: eventsData, error: eventsErr } = await supabase
      .from('client_share_events')
      .select(SHARE_EVENT_COLUMNS)
      .eq('organization_id', organizationId)
      .in('shared_item_id', itemIds)
      .order('shared_at', { ascending: false });

    if (eventsErr) throw eventsErr;
    const events = eventsData ?? [];
    const eventIds = events.map((e) => e.id);

    // Batch 3: recipients + profile display names in parallel
    const actorIds: (string | null | undefined)[] = [
      ...items.map((i) => i.created_by),
      ...events.map((e) => e.shared_by),
    ];

    const [recipientsRes, profileNames] = await Promise.all([
      eventIds.length > 0
        ? supabase
            .from('client_share_recipients')
            .select(SHARE_RECIPIENT_COLUMNS)
            .eq('organization_id', organizationId)
            .in('share_event_id', eventIds)
        : Promise.resolve({ data: [], error: null }),
      resolveProfileNames(actorIds),
    ]);

    if (recipientsRes.error) throw recipientsRes.error;
    const recipients = recipientsRes.data ?? [];

    // Group recipients by share_event_id
    const recipientsByEvent = new Map<string, ShareRecipientRow[]>();
    for (const r of recipients) {
      const list = recipientsByEvent.get(r.share_event_id) ?? [];
      list.push(r);
      recipientsByEvent.set(r.share_event_id, list);
    }

    // Group enriched events by shared_item_id
    const eventsByItem = new Map<string, ShareEventWithRecipients[]>();
    for (const ev of events) {
      const list = eventsByItem.get(ev.shared_item_id) ?? [];
      list.push({
        ...ev,
        sharedByName: ev.shared_by ? (profileNames.get(ev.shared_by) ?? 'Founder') : null,
        recipients: recipientsByEvent.get(ev.id) ?? [],
      });
      eventsByItem.set(ev.shared_item_id, list);
    }

    const enriched: SharedItemWithContext[] = items.map((item) => {
      const itemEvents = eventsByItem.get(item.id) ?? [];
      const latestEvent = itemEvents[0] ?? null;
      return {
        ...item,
        client: clientById.get(item.client_id) ?? null,
        createdByName: item.created_by ? (profileNames.get(item.created_by) ?? 'Founder') : null,
        shareCount: itemEvents.length,
        latestEvent,
        latestSharedAt: latestEvent?.shared_at ?? null,
        events: itemEvents,
      };
    });

    return sortSharedItems(enriched);
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/**
 * Fetches active/non-deleted clients with their contacts (batched) so the
 * Create Item form and Log Share recipient quick-picker work in 1 click.
 */
export async function listSharingClients(organizationId: string): Promise<SharingClientOption[]> {
  try {
    const { data: clients, error: clientsErr } = await supabase
      .from('clients')
      .select('id, name, company_name, email, status')
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .order('name', { ascending: true });

    if (clientsErr) throw clientsErr;
    const rows = clients ?? [];
    if (rows.length === 0) return [];

    const clientIds = rows.map((c) => c.id);
    const { data: contacts, error: contactsErr } = await supabase
      .from('client_contacts')
      .select('id, client_id, name, email, designation, is_primary')
      .eq('organization_id', organizationId)
      .in('client_id', clientIds)
      .order('is_primary', { ascending: false, nullsFirst: false })
      .order('name', { ascending: true });

    if (contactsErr) throw contactsErr;

    const contactsByClient = new Map<string, SharingClientOption['contacts']>();
    for (const c of contacts ?? []) {
      const list = contactsByClient.get(c.client_id) ?? [];
      list.push({
        id: c.id,
        name: c.name,
        email: c.email,
        designation: c.designation,
        is_primary: c.is_primary,
      });
      contactsByClient.set(c.client_id, list);
    }

    return rows.map((client) => ({
      ...client,
      contacts: contactsByClient.get(client.id) ?? [],
    }));
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/* ========================================================================== */
/* Mutations                                                                  */
/* ========================================================================== */

/** Creates a new tracked item in `client_shared_items` (default status `'pending'`). */
export async function createSharedItem(
  organizationId: string,
  userId: string,
  input: CreateSharedItemInput,
): Promise<SharedItemRow> {
  const validated = validateInput(createSharedItemSchema, input);

  try {
    const { data, error } = await supabase
      .from('client_shared_items')
      .insert({
        organization_id: organizationId,
        client_id: validated.client_id,
        title: validated.title,
        description: validated.description ?? null,
        information_type: validated.information_type ?? null,
        current_version: validated.current_version ?? null,
        status: validated.status,
        created_by: userId,
      })
      .select(SHARED_ITEM_COLUMNS)
      .single();

    if (error) throw error;
    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/** Updates fields on an existing `client_shared_items` row. */
export async function updateSharedItem(
  organizationId: string,
  itemId: string,
  input: UpdateSharedItemInput,
): Promise<SharedItemRow> {
  const validated = validateInput(updateSharedItemSchema, input);

  try {
    const payload: Database['public']['Tables']['client_shared_items']['Update'] = {};
    if (validated.client_id !== undefined) payload.client_id = validated.client_id;
    if (validated.title !== undefined) payload.title = validated.title;
    if (validated.description !== undefined) payload.description = validated.description;
    if (validated.information_type !== undefined) {
      payload.information_type = validated.information_type;
    }
    if (validated.current_version !== undefined) {
      payload.current_version = validated.current_version;
    }
    if (validated.status !== undefined) payload.status = validated.status;

    const { data, error } = await supabase
      .from('client_shared_items')
      .update(payload)
      .eq('organization_id', organizationId)
      .eq('id', itemId)
      .select(SHARED_ITEM_COLUMNS)
      .single();

    if (error) throw error;
    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/**
 * Deletes a tracked shared item and its child events/recipients cleanly in FK order.
 */
export async function deleteSharedItem(organizationId: string, itemId: string): Promise<void> {
  try {
    const { data: events, error: eventsFetchErr } = await supabase
      .from('client_share_events')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('shared_item_id', itemId);

    if (eventsFetchErr) throw eventsFetchErr;

    const eventIds = (events ?? []).map((e) => e.id);
    if (eventIds.length > 0) {
      const { error: recErr } = await supabase
        .from('client_share_recipients')
        .delete()
        .eq('organization_id', organizationId)
        .in('share_event_id', eventIds);
      if (recErr) throw recErr;

      const { error: evErr } = await supabase
        .from('client_share_events')
        .delete()
        .eq('organization_id', organizationId)
        .eq('shared_item_id', itemId);
      if (evErr) throw evErr;
    }

    const { error } = await supabase
      .from('client_shared_items')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', itemId);

    if (error) throw error;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/**
 * "Log Share" flow (User Story CS-01):
 * 1. Inserts `client_share_events` row (`channel`, `version_shared`, `notes`, `shared_by`, `shared_at`).
 * 2. Batch-inserts `client_share_recipients` row(s) linked to that event (cleans up orphan event on failure).
 * 3. Updates `client_shared_items.status` (`'shared'` or `'updated'`) and `current_version`.
 */
export async function logShareEvent(
  organizationId: string,
  itemId: string,
  userId: string,
  input: LogShareEventInput,
): Promise<{ event: ShareEventRow; item: SharedItemRow }> {
  const validated = validateInput(logShareEventSchema, input);

  try {
    // 1. Read current status to determine default next status cleanly
    const { data: currentItem, error: fetchErr } = await supabase
      .from('client_shared_items')
      .select('id, status')
      .eq('organization_id', organizationId)
      .eq('id', itemId)
      .single();

    if (fetchErr) throw fetchErr;

    const nextStatus = resolvePostShareStatus(
      currentItem.status as ClientSharedItemStatus,
      validated.next_status,
    );

    // 2. Insert share event
    const { data: event, error: eventErr } = await supabase
      .from('client_share_events')
      .insert({
        organization_id: organizationId,
        shared_item_id: itemId,
        channel: validated.channel,
        version_shared: validated.version_shared,
        notes: validated.notes ?? null,
        shared_by: userId,
        shared_at: validated.shared_at && validated.shared_at.length > 0 ? validated.shared_at : nowIso(),
      })
      .select(SHARE_EVENT_COLUMNS)
      .single();

    if (eventErr) throw eventErr;

    // 3. Batch insert recipients
    const recipientRows = validated.recipients.map((r) => ({
      organization_id: organizationId,
      share_event_id: event.id,
      contact_name: r.contact_name ?? null,
      contact_email: r.contact_email ?? null,
    }));

    const { error: recErr } = await supabase
      .from('client_share_recipients')
      .insert(recipientRows);

    if (recErr) {
      // Clean up orphan share event if recipient write fails
      await supabase
        .from('client_share_events')
        .delete()
        .eq('organization_id', organizationId)
        .eq('id', event.id);
      throw recErr;
    }

    // 4. Update parent shared item status & current_version
    const { data: updatedItem, error: updateErr } = await supabase
      .from('client_shared_items')
      .update({
        status: nextStatus,
        current_version: validated.version_shared,
      })
      .eq('organization_id', organizationId)
      .eq('id', itemId)
      .select(SHARED_ITEM_COLUMNS)
      .single();

    if (updateErr) throw updateErr;

    return { event, item: updatedItem };
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}
