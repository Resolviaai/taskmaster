import { normalizeSupabaseError, nowIso, validateInput } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  availabilityEntrySchema,
  type AvailabilityEntryInput,
} from '@/schemas/availability.schema';
import type { Database } from '@/types/database.types';

export type AvailabilityEntryRow =
  Database['public']['Tables']['availability_entries']['Row'];

const AVAILABILITY_COLUMNS =
  'id, organization_id, user_id, status, starts_at, ends_at, all_day, reason, created_at, updated_at';

/**
 * Fetches all availability entries for the organization (org-wide read RLS —
 * both peer founders see each other's schedules).
 */
export async function listAvailabilityEntries(
  organizationId: string,
): Promise<AvailabilityEntryRow[]> {
  try {
    const { data, error } = await supabase
      .from('availability_entries')
      .select(AVAILABILITY_COLUMNS)
      .eq('organization_id', organizationId)
      .order('starts_at', { ascending: true });

    if (error) throw error;
    return data ?? [];
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/** Creates an availability entry for the current founder (own-only write RLS). */
export async function createAvailabilityEntry(
  organizationId: string,
  userId: string,
  input: AvailabilityEntryInput,
): Promise<AvailabilityEntryRow> {
  const validated = validateInput(availabilityEntrySchema, input);
  const now = nowIso();

  try {
    const { data, error } = await supabase
      .from('availability_entries')
      .insert({
        organization_id: organizationId,
        user_id: userId,
        status: validated.status,
        starts_at: new Date(validated.starts_at).toISOString(),
        ends_at: new Date(validated.ends_at).toISOString(),
        all_day: validated.all_day,
        reason: validated.reason ?? null,
        updated_at: now,
      })
      .select(AVAILABILITY_COLUMNS)
      .single();

    if (error) throw error;
    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/** Updates one of the current founder's own availability entries. */
export async function updateAvailabilityEntry(
  organizationId: string,
  userId: string,
  entryId: string,
  input: AvailabilityEntryInput,
): Promise<AvailabilityEntryRow> {
  const validated = validateInput(availabilityEntrySchema, input);
  const now = nowIso();

  try {
    const { data, error } = await supabase
      .from('availability_entries')
      .update({
        status: validated.status,
        starts_at: new Date(validated.starts_at).toISOString(),
        ends_at: new Date(validated.ends_at).toISOString(),
        all_day: validated.all_day,
        reason: validated.reason ?? null,
        updated_at: now,
      })
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .eq('id', entryId)
      .select(AVAILABILITY_COLUMNS)
      .single();

    if (error) throw error;
    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/** Deletes one of the current founder's own availability entries. */
export async function deleteAvailabilityEntry(
  organizationId: string,
  userId: string,
  entryId: string,
): Promise<void> {
  try {
    const { error } = await supabase
      .from('availability_entries')
      .delete()
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .eq('id', entryId);

    if (error) throw error;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}
