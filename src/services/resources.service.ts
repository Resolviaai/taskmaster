import { normalizeSupabaseError, nowIso, validateInput } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  createResourceCategorySchema,
  createResourceCollectionSchema,
  createResourceSchema,
  updateResourceSchema,
  type CreateResourceCategoryInput,
  type CreateResourceCollectionInput,
  type CreateResourceInput,
  type UpdateResourceInput,
} from '@/schemas/resources.schema';
import type { Database } from '@/types/database.types';

/* ========================================================================== */
/* Types                                                                      */
/* ========================================================================== */

export type ResourceRow = Database['public']['Tables']['resources']['Row'];
export type ResourceCategoryRow = Database['public']['Tables']['resource_categories']['Row'];
export type ResourceCollectionRow = Database['public']['Tables']['resource_collections']['Row'];

export interface ResourceWithRelations extends ResourceRow {
  categoryIds: string[];
  categories: ResourceCategoryRow[];
  collectionIds: string[];
  collections: ResourceCollectionRow[];
}

export interface ResourceCategoryWithCount extends ResourceCategoryRow {
  activeResourceCount: number;
}

export interface ResourceCollectionWithCount extends ResourceCollectionRow {
  activeResourceCount: number;
}

export interface ResourcesWorkspaceData {
  resources: ResourceWithRelations[];
  categories: ResourceCategoryWithCount[];
  collections: ResourceCollectionWithCount[];
}

/* ========================================================================== */
/* Explicit Column Lists (Zero SELECT *)                                      */
/* ========================================================================== */

const RESOURCE_COLUMNS =
  'id, organization_id, title, url, description, resource_type, notes, is_favorite, created_by, created_at, updated_at, archived_at';

const CATEGORY_COLUMNS = 'id, organization_id, name';
const CATEGORY_ASSIGNMENT_COLUMNS = 'id, organization_id, resource_id, category_id';
const COLLECTION_COLUMNS = 'id, organization_id, name, description, created_by, created_at';
const COLLECTION_ITEM_COLUMNS = 'id, organization_id, collection_id, resource_id, added_at';

/* ========================================================================== */
/* Workspace Query (Batched — Zero N+1)                                       */
/* ========================================================================== */

/**
 * Loads all organization resources (active + archived), categories, collections,
 * and junction memberships in one parallel round trip.
 */
export async function listResourcesWorkspace(
  organizationId: string,
): Promise<ResourcesWorkspaceData> {
  try {
    const [resourcesRes, categoriesRes, catAssignRes, collectionsRes, colItemsRes] =
      await Promise.all([
        supabase
          .from('resources')
          .select(RESOURCE_COLUMNS)
          .eq('organization_id', organizationId)
          .order('is_favorite', { ascending: false, nullsFirst: false })
          .order('updated_at', { ascending: false, nullsFirst: false })
          .order('created_at', { ascending: false, nullsFirst: false }),
        supabase
          .from('resource_categories')
          .select(CATEGORY_COLUMNS)
          .eq('organization_id', organizationId)
          .order('name', { ascending: true }),
        supabase
          .from('resource_category_assignments')
          .select(CATEGORY_ASSIGNMENT_COLUMNS)
          .eq('organization_id', organizationId),
        supabase
          .from('resource_collections')
          .select(COLLECTION_COLUMNS)
          .eq('organization_id', organizationId)
          .order('name', { ascending: true }),
        supabase
          .from('resource_collection_items')
          .select(COLLECTION_ITEM_COLUMNS)
          .eq('organization_id', organizationId),
      ]);

    if (resourcesRes.error) throw resourcesRes.error;
    if (categoriesRes.error) throw categoriesRes.error;
    if (catAssignRes.error) throw catAssignRes.error;
    if (collectionsRes.error) throw collectionsRes.error;
    if (colItemsRes.error) throw colItemsRes.error;

    const rawResources = resourcesRes.data ?? [];
    const rawCategories = categoriesRes.data ?? [];
    const rawCatAssign = catAssignRes.data ?? [];
    const rawCollections = collectionsRes.data ?? [];
    const rawColItems = colItemsRes.data ?? [];

    const categoryById = new Map(rawCategories.map((c) => [c.id, c]));
    const collectionById = new Map(rawCollections.map((c) => [c.id, c]));
    const activeResourceIds = new Set(
      rawResources.filter((r) => !r.archived_at).map((r) => r.id),
    );

    const catIdsByResource = new Map<string, string[]>();
    const activeCountByCategory = new Map<string, number>();
    for (const assign of rawCatAssign) {
      const list = catIdsByResource.get(assign.resource_id) ?? [];
      if (!list.includes(assign.category_id)) {
        list.push(assign.category_id);
        catIdsByResource.set(assign.resource_id, list);
        if (activeResourceIds.has(assign.resource_id)) {
          activeCountByCategory.set(
            assign.category_id,
            (activeCountByCategory.get(assign.category_id) ?? 0) + 1,
          );
        }
      }
    }

    const colIdsByResource = new Map<string, string[]>();
    const activeCountByCollection = new Map<string, number>();
    for (const item of rawColItems) {
      const list = colIdsByResource.get(item.resource_id) ?? [];
      if (!list.includes(item.collection_id)) {
        list.push(item.collection_id);
        colIdsByResource.set(item.resource_id, list);
        if (activeResourceIds.has(item.resource_id)) {
          activeCountByCollection.set(
            item.collection_id,
            (activeCountByCollection.get(item.collection_id) ?? 0) + 1,
          );
        }
      }
    }

    const resources: ResourceWithRelations[] = rawResources.map((res) => {
      const categoryIds = catIdsByResource.get(res.id) ?? [];
      const collectionIds = colIdsByResource.get(res.id) ?? [];
      return {
        ...res,
        categoryIds,
        categories: categoryIds
          .map((id) => categoryById.get(id))
          .filter((c): c is ResourceCategoryRow => Boolean(c)),
        collectionIds,
        collections: collectionIds
          .map((id) => collectionById.get(id))
          .filter((c): c is ResourceCollectionRow => Boolean(c)),
      };
    });

    const categories: ResourceCategoryWithCount[] = rawCategories.map((cat) => ({
      ...cat,
      activeResourceCount: activeCountByCategory.get(cat.id) ?? 0,
    }));

    const collections: ResourceCollectionWithCount[] = rawCollections.map((col) => ({
      ...col,
      activeResourceCount: activeCountByCollection.get(col.id) ?? 0,
    }));

    return { resources, categories, collections };
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/* ========================================================================== */
/* Resource CRUD & Membership Sync                                            */
/* ========================================================================== */

async function syncCategoryAssignments(
  organizationId: string,
  resourceId: string,
  nextIds: readonly string[],
): Promise<void> {
  const uniqueNext = Array.from(new Set(nextIds));
  const { error: delErr } = await supabase
    .from('resource_category_assignments')
    .delete()
    .eq('organization_id', organizationId)
    .eq('resource_id', resourceId);

  if (delErr) throw delErr;

  if (uniqueNext.length > 0) {
    const { error: insErr } = await supabase.from('resource_category_assignments').insert(
      uniqueNext.map((categoryId) => ({
        organization_id: organizationId,
        resource_id: resourceId,
        category_id: categoryId,
      })),
    );
    if (insErr) throw insErr;
  }
}

async function syncCollectionItems(
  organizationId: string,
  resourceId: string,
  nextIds: readonly string[],
): Promise<void> {
  const uniqueNext = Array.from(new Set(nextIds));
  const { error: delErr } = await supabase
    .from('resource_collection_items')
    .delete()
    .eq('organization_id', organizationId)
    .eq('resource_id', resourceId);

  if (delErr) throw delErr;

  if (uniqueNext.length > 0) {
    const { error: insErr } = await supabase.from('resource_collection_items').insert(
      uniqueNext.map((collectionId) => ({
        organization_id: organizationId,
        resource_id: resourceId,
        collection_id: collectionId,
      })),
    );
    if (insErr) throw insErr;
  }
}

export async function createResource(
  organizationId: string,
  userId: string,
  input: CreateResourceInput,
): Promise<ResourceRow> {
  const validated = validateInput(createResourceSchema, input);
  const now = nowIso();

  try {
    const { data, error } = await supabase
      .from('resources')
      .insert({
        organization_id: organizationId,
        title: validated.title,
        url: validated.url ?? null,
        description: validated.description ?? null,
        resource_type: validated.resource_type,
        notes: validated.notes ?? null,
        is_favorite: validated.is_favorite,
        created_by: userId,
        updated_at: now,
      })
      .select(RESOURCE_COLUMNS)
      .single();

    if (error) throw error;

    const categoryIds = validated.category_ids ?? [];
    const collectionIds = validated.collection_ids ?? [];

    await Promise.all([
      categoryIds.length > 0
        ? syncCategoryAssignments(organizationId, data.id, categoryIds)
        : Promise.resolve(),
      collectionIds.length > 0
        ? syncCollectionItems(organizationId, data.id, collectionIds)
        : Promise.resolve(),
    ]);

    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

export async function updateResource(
  organizationId: string,
  resourceId: string,
  input: UpdateResourceInput,
): Promise<ResourceRow> {
  const validated = validateInput(updateResourceSchema, input);
  const now = nowIso();

  try {
    const payload: Database['public']['Tables']['resources']['Update'] = {
      updated_at: now,
    };

    if (validated.title !== undefined) payload.title = validated.title;
    if (validated.url !== undefined) payload.url = validated.url;
    if (validated.description !== undefined) payload.description = validated.description;
    if (validated.resource_type !== undefined) payload.resource_type = validated.resource_type;
    if (validated.notes !== undefined) payload.notes = validated.notes;
    if (validated.is_favorite !== undefined) payload.is_favorite = validated.is_favorite;

    const { data, error } = await supabase
      .from('resources')
      .update(payload)
      .eq('organization_id', organizationId)
      .eq('id', resourceId)
      .select(RESOURCE_COLUMNS)
      .single();

    if (error) throw error;

    await Promise.all([
      validated.category_ids !== undefined
        ? syncCategoryAssignments(organizationId, resourceId, validated.category_ids)
        : Promise.resolve(),
      validated.collection_ids !== undefined
        ? syncCollectionItems(organizationId, resourceId, validated.collection_ids)
        : Promise.resolve(),
    ]);

    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

export async function toggleResourceFavorite(
  organizationId: string,
  resourceId: string,
  isFavorite: boolean,
): Promise<ResourceRow> {
  try {
    const { data, error } = await supabase
      .from('resources')
      .update({
        is_favorite: isFavorite,
        updated_at: nowIso(),
      })
      .eq('organization_id', organizationId)
      .eq('id', resourceId)
      .select(RESOURCE_COLUMNS)
      .single();

    if (error) throw error;
    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

export async function setResourceArchived(
  organizationId: string,
  resourceId: string,
  archived: boolean,
): Promise<ResourceRow> {
  const now = nowIso();
  try {
    const { data, error } = await supabase
      .from('resources')
      .update({
        archived_at: archived ? now : null,
        updated_at: now,
      })
      .eq('organization_id', organizationId)
      .eq('id', resourceId)
      .select(RESOURCE_COLUMNS)
      .single();

    if (error) throw error;
    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

export async function deleteResource(organizationId: string, resourceId: string): Promise<void> {
  try {
    const [catDel, colDel] = await Promise.all([
      supabase
        .from('resource_category_assignments')
        .delete()
        .eq('organization_id', organizationId)
        .eq('resource_id', resourceId),
      supabase
        .from('resource_collection_items')
        .delete()
        .eq('organization_id', organizationId)
        .eq('resource_id', resourceId),
    ]);
    if (catDel.error) throw catDel.error;
    if (colDel.error) throw colDel.error;

    const { error } = await supabase
      .from('resources')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', resourceId);

    if (error) throw error;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

/* ========================================================================== */
/* Categories & Collections CRUD                                              */
/* ========================================================================== */

export async function createResourceCategory(
  organizationId: string,
  input: CreateResourceCategoryInput,
): Promise<ResourceCategoryRow> {
  const validated = validateInput(createResourceCategorySchema, input);
  try {
    const { data, error } = await supabase
      .from('resource_categories')
      .insert({
        organization_id: organizationId,
        name: validated.name,
      })
      .select(CATEGORY_COLUMNS)
      .single();
    if (error) throw error;
    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

export async function deleteResourceCategory(
  organizationId: string,
  categoryId: string,
): Promise<void> {
  try {
    const { error: assignErr } = await supabase
      .from('resource_category_assignments')
      .delete()
      .eq('organization_id', organizationId)
      .eq('category_id', categoryId);
    if (assignErr) throw assignErr;

    const { error } = await supabase
      .from('resource_categories')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', categoryId);
    if (error) throw error;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

export async function createResourceCollection(
  organizationId: string,
  userId: string,
  input: CreateResourceCollectionInput,
): Promise<ResourceCollectionRow> {
  const validated = validateInput(createResourceCollectionSchema, input);
  try {
    const { data, error } = await supabase
      .from('resource_collections')
      .insert({
        organization_id: organizationId,
        name: validated.name,
        description: validated.description ?? null,
        created_by: userId,
      })
      .select(COLLECTION_COLUMNS)
      .single();
    if (error) throw error;
    return data;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}

export async function deleteResourceCollection(
  organizationId: string,
  collectionId: string,
): Promise<void> {
  try {
    const { error: itemErr } = await supabase
      .from('resource_collection_items')
      .delete()
      .eq('organization_id', organizationId)
      .eq('collection_id', collectionId);
    if (itemErr) throw itemErr;

    const { error } = await supabase
      .from('resource_collections')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', collectionId);
    if (error) throw error;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}
