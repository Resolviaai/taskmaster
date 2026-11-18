import * as React from 'react';
import {
  Clock,
  History,
  MessageSquare,
  Pencil,
  RotateCcw,
  Send,
  Tag,
  Trash2,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';

import {
  ConfirmDialog,
  DetailSkeleton,
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  StatusBadge,
  useToast,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { useDashboardDay } from '@/hooks/use-dashboard-day';
import { useSession } from '@/hooks/use-session';
import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ProfileRow } from '@/providers/session-provider';
import { KNOWLEDGE_DOCUMENT_STATUS_META } from '@/schemas/enums';
import {
  KNOWLEDGE_DOCUMENT_STATUSES,
  createKnowledgeCommentSchema,
  type CreateKnowledgeDocumentInput,
  type KnowledgeDocumentStatus,
} from '@/schemas/knowledge.schema';
import type {
  KnowledgeCommentRow,
  KnowledgeDocumentVersionRow,
} from '@/services/knowledge.service';
import { KnowledgeDocModal } from '../components/knowledge-doc-modal';
import {
  useCreateKnowledgeComment,
  useDeleteKnowledgeComment,
  useDeleteKnowledgeDocument,
  useKnowledgeCategories,
  useKnowledgeDocumentDetail,
  useKnowledgeTags,
  useUpdateKnowledgeDocument,
  useUpdateKnowledgeDocumentStatus,
} from '../hooks/use-knowledge';
import { SafeMarkdown } from '../utils/safe-markdown';

type DetailTab = 'document' | 'history' | 'comments';

function formatDocDateTime(value: string | null | undefined, timeZone: string): string {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(parsed);
}

/**
 * Knowledge & SOP Document Detail (`/knowledge/:id`) — Epic 3E (User Story KN-01).
 * Safe Markdown rendering (zero `dangerouslySetInnerHTML`), lifecycle switcher,
 * revision history with restore, and founder comments feed.
 */
export function KnowledgeDetailPage() {
  const { id: documentId } = useParams<{ id: string }>();
  const { organization, user, orgMembers } = useSession();
  const orgId = organization?.id;
  const userId = user?.id;
  const toast = useToast();
  const navigate = useNavigate();
  const { timeZone } = useDashboardDay(organization?.timezone);

  const [activeTab, setActiveTab] = React.useState<DetailTab>('document');
  const [editOpen, setEditOpen] = React.useState(false);
  const [deleteDocOpen, setDeleteDocOpen] = React.useState(false);
  const [selectedVersionId, setSelectedVersionId] = React.useState<string | null>(null);
  const [restoringVersion, setRestoringVersion] =
    React.useState<KnowledgeDocumentVersionRow | null>(null);

  const [commentText, setCommentText] = React.useState('');
  const [commentError, setCommentError] = React.useState<string | null>(null);
  const [deletingComment, setDeletingComment] = React.useState<KnowledgeCommentRow | null>(null);

  const detailQuery = useKnowledgeDocumentDetail(orgId, documentId);
  const categoriesQuery = useKnowledgeCategories(orgId);
  const tagsQuery = useKnowledgeTags(orgId);

  const updateDocMutation = useUpdateKnowledgeDocument(orgId, documentId, userId);
  const updateStatusMutation = useUpdateKnowledgeDocumentStatus(orgId, documentId);
  const deleteDocMutation = useDeleteKnowledgeDocument(orgId);
  const createCommentMutation = useCreateKnowledgeComment(orgId, documentId, userId);
  const deleteCommentMutation = useDeleteKnowledgeComment(orgId, documentId);

  const detail = detailQuery.data;
  const categories = categoriesQuery.data ?? [];
  const tags = tagsQuery.data ?? [];

  const memberById = React.useMemo(() => {
    const map = new Map<string, ProfileRow>();
    for (const member of orgMembers) {
      map.set(member.id, member);
    }
    return map;
  }, [orgMembers]);

  React.useEffect(() => {
    if (!detail || detail.versions.length === 0) return;
    const valid = detail.versions.some((v) => v.id === selectedVersionId);
    if (!valid) setSelectedVersionId(detail.versions[0]?.id ?? null);
  }, [detail, selectedVersionId]);

  const tabOptions: FilterChipOption<DetailTab>[] = React.useMemo(
    () => [
      { value: 'document', label: 'Document' },
      { value: 'history', label: 'History', count: detail?.versions.length ?? 0 },
      { value: 'comments', label: 'Comments', count: detail?.comments.length ?? 0 },
    ],
    [detail],
  );

  if (!orgId || !documentId || detailQuery.isPending) {
    return (
      <div className="space-y-5">
        <PageHeader title="SOP Document" backTo="/knowledge" backLabel="Back to Knowledge" />
        <DetailSkeleton />
      </div>
    );
  }

  if (detailQuery.isError || !detail) {
    return (
      <div className="space-y-5">
        <PageHeader title="SOP Document" backTo="/knowledge" backLabel="Back to Knowledge" />
        <ErrorState
          title="Unable to load SOP document"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      </div>
    );
  }

  const { document: doc, category, tags: docTags, versions, comments } = detail;
  const currentVersion = versions[0]?.version ?? 1;
  const viewedVersion =
    versions.find((v) => v.id === selectedVersionId) ?? versions[0] ?? null;

  const handleStatusChange = async (nextStatus: KnowledgeDocumentStatus) => {
    if (nextStatus === doc.status) return;
    try {
      await updateStatusMutation.mutateAsync(nextStatus);
      toast.success(`Document marked ${KNOWLEDGE_DOCUMENT_STATUS_META[nextStatus].label}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update document status.');
    }
  };

  const handleSaveEdit = async (values: CreateKnowledgeDocumentInput) => {
    await updateDocMutation.mutateAsync({ input: values, recordVersion: true });
    toast.success(`Saved revision v${currentVersion + 1}`);
  };

  const handleRestoreVersion = async () => {
    if (!restoringVersion) return;
    try {
      await updateDocMutation.mutateAsync({
        input: {
          title: restoringVersion.title,
          content: restoringVersion.content ?? '',
        },
        recordVersion: true,
      });
      toast.success(`Restored v${restoringVersion.version} as v${currentVersion + 1}`);
      setRestoringVersion(null);
      setActiveTab('document');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to restore version.');
    }
  };

  const handleDeleteDocument = async () => {
    try {
      await deleteDocMutation.mutateAsync(doc.id);
      toast.success(`Deleted "${doc.title}"`);
      navigate('/knowledge', { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete document.');
    }
  };

  const handlePostComment = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setCommentError(null);
    const parsed = createKnowledgeCommentSchema.safeParse({ content: commentText });
    if (!parsed.success) {
      setCommentError(parsed.error.issues[0]?.message ?? 'Comment cannot be empty.');
      return;
    }
    try {
      await createCommentMutation.mutateAsync({ content: parsed.data.content });
      setCommentText('');
      toast.success('Comment posted');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to post comment.';
      setCommentError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={doc.title}
        subtitle={category?.name ?? 'Uncategorized SOP'}
        backTo="/knowledge"
        backLabel="Back to Knowledge"
        badge={<StatusBadge domain="knowledge_document" status={doc.status} />}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => setEditOpen(true)}
              className="min-h-[44px]"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>Edit</span>
            </Button>
            <button
              type="button"
              onClick={() => setDeleteDocOpen(true)}
              aria-label="Delete SOP document"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:bg-pill-danger hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        }
      />

      {/* Metadata & Lifecycle Strip */}
      <section className="flex flex-col gap-3 rounded-md bg-card p-4 shadow-card dark:border dark:border-border sm:flex-row sm:items-center sm:justify-between md:p-5">
        <div className="space-y-2">
          {doc.description ? (
            <p className="text-body text-muted-foreground">{doc.description}</p>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-caption text-muted-foreground tabular-nums">
            <span className="inline-flex items-center rounded-full bg-accent px-2.5 py-0.5 font-semibold text-accent-foreground">
              v{currentVersion}
            </span>
            {doc.updated_at ? (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Updated {formatDocDateTime(doc.updated_at, timeZone)}</span>
              </span>
            ) : null}
            {docTags.length > 0 ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                {docTags.map((tag) => (
                  <span
                    key={tag.id}
                    className="rounded-full bg-secondary px-2.5 py-0.5 font-medium text-foreground"
                  >
                    #{tag.name}
                  </span>
                ))}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <label
            htmlFor="knowledge-status-select"
            className="text-caption font-semibold text-muted-foreground"
          >
            Lifecycle
          </label>
          <select
            id="knowledge-status-select"
            value={doc.status}
            disabled={updateStatusMutation.isPending}
            onChange={(e) => void handleStatusChange(e.target.value as KnowledgeDocumentStatus)}
            className="h-11 rounded-full border border-input bg-background px-4 text-[13px] font-semibold text-foreground transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {KNOWLEDGE_DOCUMENT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {KNOWLEDGE_DOCUMENT_STATUS_META[st].label}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Section Tabs */}
      <FilterChips
        options={tabOptions}
        value={activeTab}
        onChange={setActiveTab}
        activeTone="lime"
        ariaLabel="Document sections"
      />

      {/* DOCUMENT VIEW */}
      {activeTab === 'document' ? (
        <article className="rounded-md bg-card p-5 shadow-card dark:border dark:border-border md:p-7">
          <SafeMarkdown content={doc.content} />
        </article>
      ) : /* VERSION HISTORY VIEW */
      activeTab === 'history' ? (
        versions.length === 0 ? (
          <EmptyState
            icon={History}
            iconTint="neutral"
            title="No revision history yet"
            description="Every saved edit automatically snapshots a new version here."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <aside className="space-y-2 lg:col-span-4">
              {versions.map((ver) => {
                const isSelected = ver.id === viewedVersion?.id;
                const editor = ver.changed_by ? memberById.get(ver.changed_by) : null;
                const editorName = editor?.full_name ?? editor?.email ?? 'Founder';
                return (
                  <button
                    key={ver.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedVersionId(ver.id)}
                    className={cn(
                      'flex w-full flex-col gap-1 rounded-md p-3.5 text-left transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isSelected
                        ? 'bg-lime-300 text-green-900 shadow-card dark:bg-lime-300/20 dark:text-lime-300'
                        : 'bg-card text-foreground shadow-card hover:bg-secondary dark:border dark:border-border',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-bold tabular-nums">
                        Version {ver.version}
                      </span>
                      {ver.version === currentVersion ? (
                        <span className="rounded-full bg-green-900/15 px-2 py-0.5 text-[11px] font-semibold">
                          Current
                        </span>
                      ) : null}
                    </div>
                    <span className="truncate text-caption opacity-85">{ver.title}</span>
                    <span className="text-[11px] opacity-75 tabular-nums">
                      {editorName}
                      {ver.created_at ? ` · ${formatDocDateTime(ver.created_at, timeZone)}` : ''}
                    </span>
                  </button>
                );
              })}
            </aside>

            {viewedVersion ? (
              <div className="rounded-md bg-card p-5 shadow-card dark:border dark:border-border lg:col-span-8">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                  <div>
                    <h2 className="text-h2 text-foreground">{viewedVersion.title}</h2>
                    <p className="text-caption text-muted-foreground tabular-nums">
                      Snapshot v{viewedVersion.version}
                      {viewedVersion.created_at
                        ? ` · ${formatDocDateTime(viewedVersion.created_at, timeZone)}`
                        : ''}
                    </p>
                  </div>

                  {viewedVersion.version !== currentVersion ? (
                    <Button
                      variant="tinted"
                      onClick={() => setRestoringVersion(viewedVersion)}
                      className="min-h-[44px]"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Restore as v{currentVersion + 1}</span>
                    </Button>
                  ) : null}
                </div>

                <SafeMarkdown content={viewedVersion.content} />
              </div>
            ) : null}
          </div>
        )
      ) : (
        /* COMMENTS VIEW */
        <section aria-label="Document comments" className="space-y-4">
          <form
            onSubmit={(e) => void handlePostComment(e)}
            className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5"
          >
            <label htmlFor="knowledge-comment-input" className="sr-only">
              Add a comment
            </label>
            <textarea
              id="knowledge-comment-input"
              value={commentText}
              onChange={(e) => {
                setCommentText(e.target.value);
                if (commentError) setCommentError(null);
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && commentText.trim()) {
                  e.preventDefault();
                  void handlePostComment();
                }
              }}
              placeholder="Suggest an improvement, clarify a step, or leave a note for your co-founder…"
              className="min-h-[88px] w-full resize-y rounded-sm border border-input bg-background px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
            />
            {commentError ? (
              <p role="alert" className="mt-2 text-caption text-red-600 dark:text-pill-danger-text">
                {commentError}
              </p>
            ) : null}
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-caption text-faint">Press Ctrl+Enter to post</span>
              <Button
                type="submit"
                variant="primary"
                disabled={createCommentMutation.isPending || commentText.trim().length === 0}
                className="min-h-[44px]"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{createCommentMutation.isPending ? 'Posting…' : 'Post comment'}</span>
              </Button>
            </div>
          </form>

          {comments.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              iconTint="teal"
              title="No comments yet"
              description="Start a discussion on revisions or edge cases for this SOP."
            />
          ) : (
            <ul className="space-y-3">
              {comments.map((comment) => {
                const author = comment.user_id ? memberById.get(comment.user_id) : null;
                const authorName = author?.full_name ?? author?.email ?? 'Founder';
                const initials = initialsOf(author?.full_name, author?.email);

                return (
                  <li
                    key={comment.id}
                    className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-900 text-caption font-bold text-white"
                        >
                          {initials}
                        </span>
                        <div>
                          <p className="text-[14px] font-semibold text-foreground">{authorName}</p>
                          {comment.created_at ? (
                            <p className="text-caption text-muted-foreground tabular-nums">
                              {formatDocDateTime(comment.created_at, timeZone)}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setDeletingComment(comment)}
                        aria-label="Delete comment"
                        className="inline-flex h-11 w-11 -mr-2 -mt-2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-pill-danger hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="mt-3 text-body leading-relaxed text-foreground whitespace-pre-wrap">
                      {comment.content}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Edit Document Modal */}
      <KnowledgeDocModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        mode="edit"
        initialDoc={doc}
        initialTagIds={docTags.map((t) => t.id)}
        categories={categories}
        tags={tags}
        isSubmitting={updateDocMutation.isPending}
        onSubmit={handleSaveEdit}
      />

      {/* Restore Version Confirmation */}
      <ConfirmDialog
        open={Boolean(restoringVersion)}
        onClose={() => setRestoringVersion(null)}
        onConfirm={handleRestoreVersion}
        title={
          restoringVersion
            ? `Restore version v${restoringVersion.version}?`
            : 'Restore version?'
        }
        description={`This creates a new revision (v${currentVersion + 1}) with that snapshot's title and content. Previous versions stay intact.`}
        confirmLabel={`Restore as v${currentVersion + 1}`}
        isLoading={updateDocMutation.isPending}
      />

      {/* Delete Document Confirmation */}
      <ConfirmDialog
        open={deleteDocOpen}
        onClose={() => setDeleteDocOpen(false)}
        onConfirm={handleDeleteDocument}
        title="Delete SOP document?"
        description={`"${doc.title}", all revision snapshots, and comments will be permanently deleted.`}
        confirmLabel="Delete SOP"
        tone="destructive"
        isLoading={deleteDocMutation.isPending}
      />

      {/* Delete Comment Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingComment)}
        onClose={() => setDeletingComment(null)}
        onConfirm={async () => {
          if (!deletingComment) return;
          try {
            await deleteCommentMutation.mutateAsync(deletingComment.id);
            toast.success('Comment deleted');
            setDeletingComment(null);
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Unable to delete comment.');
          }
        }}
        title="Delete comment?"
        description="This comment will be permanently removed."
        confirmLabel="Delete comment"
        tone="destructive"
        isLoading={deleteCommentMutation.isPending}
      />
    </div>
  );
}
