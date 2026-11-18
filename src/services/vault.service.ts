import { normalizeSupabaseError, nowIso, validateInput } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  createVaultItemSchema,
  updateVaultItemSchema,
  vaultAccessActionSchema,
  type CreateVaultItemInput,
  type UpdateVaultItemInput,
  type VaultAccessAction,
} from '@/schemas/vault.schema';
import type { Database } from '@/types/database.types';

/**
 * Important Details Vault Service (Epic 3D — User Story VT-01).
 *
 * SECURITY INVARIANTS:
 * - ZERO DELETE on `vault_items`, `vault_versions`, or `vault_access_logs`
 *   (RLS denies DELETE on all three; items expire via `expires_at` only).
 * - NEVER log `vault_items.content` or `vault_versions.content` to console.
 * - List queries intentionally omit `content` so restricted payloads are only
 *   fetched on explicit inspection/reveal.
 * - Every create, reveal (`viewed`), copy (`copied`), and edit (`updated`)
 *   appends an immutable row to `vault_access_logs`.
 */

export type VaultItemRow = Database['public']['Tables']['vault_items']['Row'];
export type VaultVersionRow = Database['public']['Tables']['vault_versions']['Row'];
export type VaultAccessLogRow = Database['public']['Tables']['vault_access_logs']['Row'];

/** Metadata-only projection for the Vault directory (omits `content` by design). */
export interface VaultItemListEntry {
  id: string;
  organization_id: string;
  title: string;
  category: string | null;
  sensitivity: string;
  expires_at: string | null;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
  versionCount: number;
}

export interface VaultItemDetail {
  item: VaultItemRow;
  versions: VaultVersionRow[];
  accessLogs: VaultAccessLogRow[];
}

const VAULT_META_COLS =
  'id, organization_id, title, category, sensitivity, expires_at, created_by, created_at, updated_at' as const;

const VAULT_FULL_COLS =
  'id, organization_id, title, content, category, sensitivity, expires_at, created_by, created_at, updated_at' as const;

const VAULT_VERSION_COLS =
  'id, organization_id, vault_item_id, content, version, changed_by, created_at' as const;

const VAULT_ACCESS_LOG_COLS =
  'id, organization_id, vault_item_id, user_id, action, created_at' as const;

/* ========================================================================== */
/* Queries                                                                    */
/* ========================================================================== */

/** Lists vault item metadata without fetching sensitive `content` strings. */
export async function listVaultItems(organizationId: string): Promise<VaultItemListEntry[]> {
  const { data: items, error } = await supabase
    .from('vault_items')
    .select(VAULT_META_COLS)
    .eq('organization_id', organizationId)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(100);

  if (error) throw normalizeSupabaseError(error);
  const rows = items ?? [];
  if (rows.length === 0) return [];

  const itemIds = rows.map((item) => item.id);
  const { data: versions, error: versionsError } = await supabase
    .from('vault_versions')
    .select('vault_item_id, version')
    .eq('organization_id', organizationId)
    .in('vault_item_id', itemIds);

  if (versionsError) throw normalizeSupabaseError(versionsError);

  const maxVersionByItem = new Map<string, number>();
  for (const v of versions ?? []) {
    const prev = maxVersionByItem.get(v.vault_item_id) ?? 0;
    if (v.version > prev) maxVersionByItem.set(v.vault_item_id, v.version);
  }

  return rows.map((row) => ({
    ...row,
    versionCount: maxVersionByItem.get(row.id) ?? 1,
  }));
}

/** Fetches a single vault item with its immutable version snapshots and access audit logs. */
export async function getVaultItemDetail(
  organizationId: string,
  itemId: string,
): Promise<VaultItemDetail> {
  const [itemRes, versionsRes, logsRes] = await Promise.all([
    supabase
      .from('vault_items')
      .select(VAULT_FULL_COLS)
      .eq('organization_id', organizationId)
      .eq('id', itemId)
      .single(),
    supabase
      .from('vault_versions')
      .select(VAULT_VERSION_COLS)
      .eq('organization_id', organizationId)
      .eq('vault_item_id', itemId)
      .order('version', { ascending: false })
      .limit(50),
    supabase
      .from('vault_access_logs')
      .select(VAULT_ACCESS_LOG_COLS)
      .eq('organization_id', organizationId)
      .eq('vault_item_id', itemId)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  if (itemRes.error || !itemRes.data) {
    throw normalizeSupabaseError(itemRes.error ?? new Error('Vault item not found.'));
  }
  if (versionsRes.error) throw normalizeSupabaseError(versionsRes.error);
  if (logsRes.error) throw normalizeSupabaseError(logsRes.error);

  return {
    item: itemRes.data,
    versions: versionsRes.data ?? [],
    accessLogs: logsRes.data ?? [],
  };
}

/* ========================================================================== */
/* Mutations (Append-Only Audit & Versioning — Zero Delete)                   */
/* ========================================================================== */

/** Appends an immutable audit entry to `vault_access_logs`. */
export async function logVaultAccess(
  organizationId: string,
  itemId: string,
  userId: string,
  action: VaultAccessAction,
): Promise<VaultAccessLogRow> {
  const validatedAction = validateInput(vaultAccessActionSchema, action);

  const { data, error } = await supabase
    .from('vault_access_logs')
    .insert({
      organization_id: organizationId,
      vault_item_id: itemId,
      user_id: userId,
      action: validatedAction,
      created_at: nowIso(),
    })
    .select(VAULT_ACCESS_LOG_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to record vault access log.'));
  }

  return data;
}

/**
 * Creates a vault item, records version 1 in `vault_versions`, and logs
 * `action = 'created'` in `vault_access_logs`.
 */
export async function createVaultItem(
  organizationId: string,
  userId: string,
  rawInput: CreateVaultItemInput,
): Promise<VaultItemRow> {
  const input = validateInput(createVaultItemSchema, rawInput);
  const now = nowIso();

  const { data: item, error } = await supabase
    .from('vault_items')
    .insert({
      organization_id: organizationId,
      title: input.title,
      content: input.content,
      category: input.category ?? null,
      sensitivity: input.sensitivity,
      expires_at: input.expires_at ?? null,
      created_by: userId,
      created_at: now,
      updated_at: now,
    })
    .select(VAULT_FULL_COLS)
    .single();

  if (error || !item) {
    throw normalizeSupabaseError(error ?? new Error('Unable to create vault item.'));
  }

  const [versionRes, logRes] = await Promise.all([
    supabase.from('vault_versions').insert({
      organization_id: organizationId,
      vault_item_id: item.id,
      content: input.content,
      version: 1,
      changed_by: userId,
      created_at: now,
    }),
    supabase.from('vault_access_logs').insert({
      organization_id: organizationId,
      vault_item_id: item.id,
      user_id: userId,
      action: 'created',
      created_at: now,
    }),
  ]);

  if (versionRes.error) throw normalizeSupabaseError(versionRes.error);
  if (logRes.error) throw normalizeSupabaseError(logRes.error);

  return item;
}

/**
 * Updates a vault item (`updated_at: nowIso()`), snapshots version `N+1` into
 * `vault_versions`, and appends `action = 'updated'` to `vault_access_logs`.
 */
export async function updateVaultItem(
  organizationId: string,
  itemId: string,
  userId: string,
  rawInput: UpdateVaultItemInput,
): Promise<VaultItemRow> {
  const input = validateInput(updateVaultItemSchema, rawInput);
  const now = nowIso();

  const patch: Database['public']['Tables']['vault_items']['Update'] = {
    updated_at: now,
  };
  if (input.title !== undefined) patch.title = input.title;
  if (input.content !== undefined) patch.content = input.content;
  if (input.category !== undefined) patch.category = input.category;
  if (input.sensitivity !== undefined) patch.sensitivity = input.sensitivity;
  if (input.expires_at !== undefined) patch.expires_at = input.expires_at;

  const { data: updated, error } = await supabase
    .from('vault_items')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', itemId)
    .select(VAULT_FULL_COLS)
    .single();

  if (error || !updated) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update vault item.'));
  }

  if (input.content !== undefined) {
    const { data: latestVersions, error: verFetchErr } = await supabase
      .from('vault_versions')
      .select('version')
      .eq('organization_id', organizationId)
      .eq('vault_item_id', itemId)
      .order('version', { ascending: false })
      .limit(1);

    if (verFetchErr) throw normalizeSupabaseError(verFetchErr);

    const nextVersion = ((latestVersions ?? [])[0]?.version ?? 0) + 1;

    const { error: verInsertErr } = await supabase.from('vault_versions').insert({
      organization_id: organizationId,
      vault_item_id: itemId,
      content: input.content,
      version: nextVersion,
      changed_by: userId,
      created_at: now,
    });
    if (verInsertErr) throw normalizeSupabaseError(verInsertErr);
  }

  await logVaultAccess(organizationId, itemId, userId, 'updated');

  return updated;
}
