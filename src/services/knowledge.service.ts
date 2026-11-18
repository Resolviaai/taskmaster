import { normalizeSupabaseError, nowIso, validateInput } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  createKnowledgeCategorySchema,
  createKnowledgeCommentSchema,
  createKnowledgeDocumentSchema,
  createKnowledgeTagSchema,
  knowledgeDocumentStatusSchema,
  updateKnowledgeDocumentSchema,
  type CreateKnowledgeCategoryInput,
  type CreateKnowledgeCommentInput,
  type CreateKnowledgeDocumentInput,
  type CreateKnowledgeTagInput,
  type KnowledgeDocumentStatus,
  type UpdateKnowledgeDocumentInput,
} from '@/schemas/knowledge.schema';
import type { Database } from '@/types/database.types';

/**
 * Knowledge & SOP Library Service (Epic 3E — User Story KN-01).
 * Uses exact live tables: `knowledge_categories`, `knowledge_documents`,
 * `knowledge_document_versions`, `knowledge_tags`, `knowledge_tag_assignments`,
 * and `knowledge_comments`. Zero `SELECT *`, zero N+1, app-managed `updated_at`.
 */

export type KnowledgeCategoryRow = Database['public']['Tables']['knowledge_categories']['Row'];
export type KnowledgeDocumentRow = Database['public']['Tables']['knowledge_documents']['Row'];
export type KnowledgeDocumentVersionRow =
  Database['public']['Tables']['knowledge_document_versions']['Row'];
export type KnowledgeTagRow = Database['public']['Tables']['knowledge_tags']['Row'];
export type KnowledgeCommentRow = Database['public']['Tables']['knowledge_comments']['Row'];

export interface KnowledgeDocumentSummary extends KnowledgeDocumentRow {
  categoryName: string | null;
  tags: KnowledgeTagRow[];
  latestVersion: number;
}

export interface KnowledgeDocumentDetail {
  document: KnowledgeDocumentRow;
  category: KnowledgeCategoryRow | null;
  tags: KnowledgeTagRow[];
  versions: KnowledgeDocumentVersionRow[];
  comments: KnowledgeCommentRow[];
}

const CATEGORY_COLS = 'id, organization_id, name' as const;
const TAG_COLS = 'id, organization_id, name' as const;
const DOC_COLS =
  'id, organization_id, category_id, title, description, content, status, created_by, created_at, updated_at' as const;
const DOC_VERSION_COLS =
  'id, organization_id, document_id, version, title, content, changed_by, created_at' as const;
const COMMENT_COLS = 'id, organization_id, document_id, user_id, content, created_at' as const;

/* ========================================================================== */
/* Categories & Tags CRUD                                                     */
/* ========================================================================== */

export async function listKnowledgeCategories(
  organizationId: string,
): Promise<KnowledgeCategoryRow[]> {
  const { data, error } = await supabase
    .from('knowledge_categories')
    .select(CATEGORY_COLS)
    .eq('organization_id', organizationId)
    .order('name', { ascending: true })
    .limit(100);

  if (error) throw normalizeSupabaseError(error);
  return data ?? [];
}

export async function createKnowledgeCategory(
  organizationId: string,
  rawInput: CreateKnowledgeCategoryInput,
): Promise<KnowledgeCategoryRow> {
  const input = validateInput(createKnowledgeCategorySchema, rawInput);
  const { data, error } = await supabase
    .from('knowledge_categories')
    .insert({
      organization_id: organizationId,
      name: input.name,
    })
    .select(CATEGORY_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to create category.'));
  }
  return data;
}

export async function deleteKnowledgeCategory(
  organizationId: string,
  categoryId: string,
): Promise<void> {
  // Detach documents referencing this category first so composite FK never blocks deletion.
  const { error: detachErr } = await supabase
    .from('knowledge_documents')
    .update({ category_id: null, updated_at: nowIso() })
    .eq('organization_id', organizationId)
    .eq('category_id', categoryId);

  if (detachErr) throw normalizeSupabaseError(detachErr);

  const { error } = await supabase
    .from('knowledge_categories')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', categoryId);

  if (error) throw normalizeSupabaseError(error);
}

export async function listKnowledgeTags(organizationId: string): Promise<KnowledgeTagRow[]> {
  const { data, error } = await supabase
    .from('knowledge_tags')
    .select(TAG_COLS)
    .eq('organization_id', organizationId)
    .order('name', { ascending: true })
    .limit(150);

  if (error) throw normalizeSupabaseError(error);
  return data ?? [];
}

export async function createKnowledgeTag(
  organizationId: string,
  rawInput: CreateKnowledgeTagInput,
): Promise<KnowledgeTagRow> {
  const input = validateInput(createKnowledgeTagSchema, rawInput);
  const { data, error } = await supabase
    .from('knowledge_tags')
    .insert({
      organization_id: organizationId,
      name: input.name,
    })
    .select(TAG_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to create tag.'));
  }
  return data;
}

export async function deleteKnowledgeTag(organizationId: string, tagId: string): Promise<void> {
  const { error: assignErr } = await supabase
    .from('knowledge_tag_assignments')
    .delete()
    .eq('organization_id', organizationId)
    .eq('tag_id', tagId);

  if (assignErr) throw normalizeSupabaseError(assignErr);

  const { error } = await supabase
    .from('knowledge_tags')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', tagId);

  if (error) throw normalizeSupabaseError(error);
}

/* ========================================================================== */
/* Documents Queries (Batched — Zero N+1)                                     */
/* ========================================================================== */

export async function listKnowledgeDocuments(
  organizationId: string,
): Promise<KnowledgeDocumentSummary[]> {
  const [docsRes, categoriesRes, tagsRes] = await Promise.all([
    supabase
      .from('knowledge_documents')
      .select(DOC_COLS)
      .eq('organization_id', organizationId)
      .order('updated_at', { ascending: false, nullsFirst: false })
      .limit(100),
    supabase
      .from('knowledge_categories')
      .select(CATEGORY_COLS)
      .eq('organization_id', organizationId),
    supabase.from('knowledge_tags').select(TAG_COLS).eq('organization_id', organizationId),
  ]);

  if (docsRes.error) throw normalizeSupabaseError(docsRes.error);
  if (categoriesRes.error) throw normalizeSupabaseError(categoriesRes.error);
  if (tagsRes.error) throw normalizeSupabaseError(tagsRes.error);

  const docs = docsRes.data ?? [];
  if (docs.length === 0) return [];

  const docIds = docs.map((d) => d.id);

  const [assignmentsRes, versionsRes] = await Promise.all([
    supabase
      .from('knowledge_tag_assignments')
      .select('document_id, tag_id')
      .eq('organization_id', organizationId)
      .in('document_id', docIds),
    supabase
      .from('knowledge_document_versions')
      .select('document_id, version')
      .eq('organization_id', organizationId)
      .in('document_id', docIds),
  ]);

  if (assignmentsRes.error) throw normalizeSupabaseError(assignmentsRes.error);
  if (versionsRes.error) throw normalizeSupabaseError(versionsRes.error);

  const categoryNameById = new Map<string, string>();
  for (const cat of categoriesRes.data ?? []) {
    categoryNameById.set(cat.id, cat.name);
  }

  const tagById = new Map<string, KnowledgeTagRow>();
  for (const tag of tagsRes.data ?? []) {
    tagById.set(tag.id, tag);
  }

  const tagsByDoc = new Map<string, KnowledgeTagRow[]>();
  for (const assign of assignmentsRes.data ?? []) {
    const tag = tagById.get(assign.tag_id);
    if (!tag) continue;
    const list = tagsByDoc.get(assign.document_id) ?? [];
    list.push(tag);
    tagsByDoc.set(assign.document_id, list);
  }

  const maxVersionByDoc = new Map<string, number>();
  for (const ver of versionsRes.data ?? []) {
    const prev = maxVersionByDoc.get(ver.document_id) ?? 0;
    if (ver.version > prev) maxVersionByDoc.set(ver.document_id, ver.version);
  }

  return docs.map((doc) => ({
    ...doc,
    categoryName: doc.category_id ? (categoryNameById.get(doc.category_id) ?? null) : null,
    tags: tagsByDoc.get(doc.id) ?? [],
    latestVersion: maxVersionByDoc.get(doc.id) ?? 1,
  }));
}

export async function getKnowledgeDocumentDetail(
  organizationId: string,
  documentId: string,
): Promise<KnowledgeDocumentDetail> {
  const [docRes, versionsRes, assignmentsRes, commentsRes] = await Promise.all([
    supabase
      .from('knowledge_documents')
      .select(DOC_COLS)
      .eq('organization_id', organizationId)
      .eq('id', documentId)
      .single(),
    supabase
      .from('knowledge_document_versions')
      .select(DOC_VERSION_COLS)
      .eq('organization_id', organizationId)
      .eq('document_id', documentId)
      .order('version', { ascending: false })
      .limit(50),
    supabase
      .from('knowledge_tag_assignments')
      .select('tag_id')
      .eq('organization_id', organizationId)
      .eq('document_id', documentId),
    supabase
      .from('knowledge_comments')
      .select(COMMENT_COLS)
      .eq('organization_id', organizationId)
      .eq('document_id', documentId)
      .order('created_at', { ascending: true })
      .limit(100),
  ]);

  if (docRes.error || !docRes.data) {
    throw normalizeSupabaseError(docRes.error ?? new Error('Document not found.'));
  }
  if (versionsRes.error) throw normalizeSupabaseError(versionsRes.error);
  if (assignmentsRes.error) throw normalizeSupabaseError(assignmentsRes.error);
  if (commentsRes.error) throw normalizeSupabaseError(commentsRes.error);

  const doc = docRes.data;
  const tagIds = (assignmentsRes.data ?? []).map((a) => a.tag_id);

  const [categoryRes, tagsRes] = await Promise.all([
    doc.category_id
      ? supabase
          .from('knowledge_categories')
          .select(CATEGORY_COLS)
          .eq('organization_id', organizationId)
          .eq('id', doc.category_id)
          .maybeSingle()
      : Promise.resolve({ data: null as KnowledgeCategoryRow | null, error: null }),
    tagIds.length > 0
      ? supabase
          .from('knowledge_tags')
          .select(TAG_COLS)
          .eq('organization_id', organizationId)
          .in('id', tagIds)
          .order('name', { ascending: true })
      : Promise.resolve({ data: [] as KnowledgeTagRow[], error: null }),
  ]);

  if (categoryRes.error) throw normalizeSupabaseError(categoryRes.error);
  if (tagsRes.error) throw normalizeSupabaseError(tagsRes.error);

  return {
    document: doc,
    category: categoryRes.data ?? null,
    tags: tagsRes.data ?? [],
    versions: versionsRes.data ?? [],
    comments: commentsRes.data ?? [],
  };
}

/* ========================================================================== */
/* Document Mutations & Versioning                                            */
/* ========================================================================== */

async function syncDocumentTags(
  organizationId: string,
  documentId: string,
  desiredTagIds: string[],
): Promise<void> {
  const { data: existing, error: fetchErr } = await supabase
    .from('knowledge_tag_assignments')
    .select('id, tag_id')
    .eq('organization_id', organizationId)
    .eq('document_id', documentId);

  if (fetchErr) throw normalizeSupabaseError(fetchErr);

  const existingTagIds = new Set((existing ?? []).map((r) => r.tag_id));
  const desiredSet = new Set(desiredTagIds);

  const toRemoveIds = (existing ?? [])
    .filter((r) => !desiredSet.has(r.tag_id))
    .map((r) => r.id);
  const toAddTagIds = desiredTagIds.filter((tid) => !existingTagIds.has(tid));

  const ops: Array<PromiseLike<{ error: unknown }>> = [];
  if (toRemoveIds.length > 0) {
    ops.push(
      supabase
        .from('knowledge_tag_assignments')
        .delete()
        .eq('organization_id', organizationId)
        .in('id', toRemoveIds),
    );
  }
  if (toAddTagIds.length > 0) {
    ops.push(
      supabase.from('knowledge_tag_assignments').insert(
        toAddTagIds.map((tagId) => ({
          organization_id: organizationId,
          document_id: documentId,
          tag_id: tagId,
        })),
      ),
    );
  }

  const results = await Promise.all(ops);
  for (const res of results) {
    if (res.error) throw normalizeSupabaseError(res.error);
  }
}

/** Creates an SOP document, snapshots version 1, and writes `knowledge_tag_assignments`. */
export async function createKnowledgeDocument(
  organizationId: string,
  userId: string,
  rawInput: CreateKnowledgeDocumentInput,
): Promise<KnowledgeDocumentRow> {
  const input = validateInput(createKnowledgeDocumentSchema, rawInput);
  const now = nowIso();

  const { data: doc, error } = await supabase
    .from('knowledge_documents')
    .insert({
      organization_id: organizationId,
      category_id: input.category_id ?? null,
      title: input.title,
      description: input.description ?? null,
      content: input.content,
      status: input.status,
      created_by: userId,
      created_at: now,
      updated_at: now,
    })
    .select(DOC_COLS)
    .single();

  if (error || !doc) {
    throw normalizeSupabaseError(error ?? new Error('Unable to create SOP document.'));
  }

  const { error: verErr } = await supabase.from('knowledge_document_versions').insert({
    organization_id: organizationId,
    document_id: doc.id,
    version: 1,
    title: doc.title,
    content: doc.content ?? '',
    changed_by: userId,
    created_at: now,
  });

  if (verErr) throw normalizeSupabaseError(verErr);

  const tagIds = input.tag_ids ?? [];
  if (tagIds.length > 0) {
    await syncDocumentTags(organizationId, doc.id, tagIds);
  }

  return doc;
}

/**
 * Updates a document (`updated_at: nowIso()`), appends a revision snapshot into
 * `knowledge_document_versions`, and optionally syncs `knowledge_tag_assignments`.
 */
export async function updateKnowledgeDocument(
  organizationId: string,
  documentId: string,
  userId: string,
  rawInput: UpdateKnowledgeDocumentInput,
  options?: { recordVersion?: boolean },
): Promise<KnowledgeDocumentRow> {
  const input = validateInput(updateKnowledgeDocumentSchema, rawInput);
  const now = nowIso();

  const patch: Database['public']['Tables']['knowledge_documents']['Update'] = {
    updated_at: now,
  };
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.content !== undefined) patch.content = input.content;
  if (input.category_id !== undefined) patch.category_id = input.category_id;
  if (input.status !== undefined) patch.status = input.status;

  const { data: updated, error } = await supabase
    .from('knowledge_documents')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', documentId)
    .select(DOC_COLS)
    .single();

  if (error || !updated) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update SOP document.'));
  }

  const shouldRecordVersion =
    options?.recordVersion ?? (input.title !== undefined || input.content !== undefined);

  if (shouldRecordVersion) {
    const { data: latestVersions, error: verFetchErr } = await supabase
      .from('knowledge_document_versions')
      .select('version')
      .eq('organization_id', organizationId)
      .eq('document_id', documentId)
      .order('version', { ascending: false })
      .limit(1);

    if (verFetchErr) throw normalizeSupabaseError(verFetchErr);

    const nextVersion = ((latestVersions ?? [])[0]?.version ?? 0) + 1;

    const { error: verInsertErr } = await supabase.from('knowledge_document_versions').insert({
      organization_id: organizationId,
      document_id: documentId,
      version: nextVersion,
      title: updated.title,
      content: updated.content ?? '',
      changed_by: userId,
      created_at: now,
    });
    if (verInsertErr) throw normalizeSupabaseError(verInsertErr);
  }

  if (input.tag_ids !== undefined) {
    await syncDocumentTags(organizationId, documentId, input.tag_ids);
  }

  return updated;
}

export async function updateKnowledgeDocumentStatus(
  organizationId: string,
  documentId: string,
  nextStatus: KnowledgeDocumentStatus,
): Promise<KnowledgeDocumentRow> {
  const status = validateInput(knowledgeDocumentStatusSchema, nextStatus);
  const { data, error } = await supabase
    .from('knowledge_documents')
    .update({ status, updated_at: nowIso() })
    .eq('organization_id', organizationId)
    .eq('id', documentId)
    .select(DOC_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update document status.'));
  }
  return data;
}

export async function deleteKnowledgeDocument(
  organizationId: string,
  documentId: string,
): Promise<void> {
  const [tagsRes, commentsRes, versionsRes] = await Promise.all([
    supabase
      .from('knowledge_tag_assignments')
      .delete()
      .eq('organization_id', organizationId)
      .eq('document_id', documentId),
    supabase
      .from('knowledge_comments')
      .delete()
      .eq('organization_id', organizationId)
      .eq('document_id', documentId),
    supabase
      .from('knowledge_document_versions')
      .delete()
      .eq('organization_id', organizationId)
      .eq('document_id', documentId),
  ]);

  if (tagsRes.error) throw normalizeSupabaseError(tagsRes.error);
  if (commentsRes.error) throw normalizeSupabaseError(commentsRes.error);
  if (versionsRes.error) throw normalizeSupabaseError(versionsRes.error);

  const { error } = await supabase
    .from('knowledge_documents')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', documentId);

  if (error) throw normalizeSupabaseError(error);
}

/* ========================================================================== */
/* Comments                                                                   */
/* ========================================================================== */

export async function createKnowledgeComment(
  organizationId: string,
  documentId: string,
  userId: string,
  rawInput: CreateKnowledgeCommentInput,
): Promise<KnowledgeCommentRow> {
  const input = validateInput(createKnowledgeCommentSchema, rawInput);
  const { data, error } = await supabase
    .from('knowledge_comments')
    .insert({
      organization_id: organizationId,
      document_id: documentId,
      user_id: userId,
      content: input.content,
      created_at: nowIso(),
    })
    .select(COMMENT_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to post comment.'));
  }
  return data;
}

export async function deleteKnowledgeComment(
  organizationId: string,
  commentId: string,
): Promise<void> {
  const { error } = await supabase
    .from('knowledge_comments')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', commentId);

  if (error) throw normalizeSupabaseError(error);
}
