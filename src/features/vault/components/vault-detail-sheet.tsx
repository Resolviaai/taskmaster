import * as React from 'react';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  Eye,
  EyeOff,
  History,
  Lock,
  Pencil,
  ShieldCheck,
} from 'lucide-react';

import {
  DetailSkeleton,
  EmptyState,
  ErrorState,
  FilterChips,
  ModalSheet,
  StatusBadge,
  useToast,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { initialsOf } from '@/lib/format';
import type { ProfileRow } from '@/providers/session-provider';
import {
  formatVaultActionLabel,
  isVaultItemExpired,
  requiresExplicitReveal,
  type CreateVaultItemInput,
} from '@/schemas/vault.schema';
import {
  useLogVaultAccess,
  useUpdateVaultItem,
  useVaultItemDetail,
} from '../hooks/use-vault';
import { VaultFormModal } from './vault-form-modal';

export interface VaultDetailSheetProps {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  userId: string;
  itemId: string | null;
  orgMembers: readonly ProfileRow[];
  timeZone: string;
}

type DetailSection = 'details' | 'versions' | 'logs';

function formatAuditDateTime(value: string | null | undefined, timeZone: string): string {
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
 * Vault Item Inspector (Sensitivity-Gated Reveal, Copy Audit, Versions, Access Logs).
 * Zero DELETE action is exposed — vault records are immutable/auditable and expire via `expires_at`.
 */
export function VaultDetailSheet({
  open,
  onClose,
  organizationId,
  userId,
  itemId,
  orgMembers,
  timeZone,
}: VaultDetailSheetProps) {
  const toast = useToast();
  const [section, setSection] = React.useState<DetailSection>('details');
  const [isRevealed, setIsRevealed] = React.useState(false);
  const [copiedJustNow, setCopiedJustNow] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);

  const detailQuery = useVaultItemDetail(organizationId, open ? (itemId ?? undefined) : undefined);
  const logAccessMutation = useLogVaultAccess(organizationId, itemId ?? undefined, userId);
  const updateMutation = useUpdateVaultItem(organizationId, itemId ?? undefined, userId);

  const memberById = React.useMemo(() => {
    const map = new Map<string, ProfileRow>();
    for (const member of orgMembers) {
      map.set(member.id, member);
    }
    return map;
  }, [orgMembers]);

  // Reset reveal state whenever switching items or closing sheet.
  React.useEffect(() => {
    setIsRevealed(false);
    setCopiedJustNow(false);
    setSection('details');
  }, [itemId, open]);

  const detail = detailQuery.data;
  const needsReveal = detail ? requiresExplicitReveal(detail.item.sensitivity) : true;
  const contentVisible = !needsReveal || isRevealed;

  const sectionOptions: FilterChipOption<DetailSection>[] = React.useMemo(
    () => [
      { value: 'details', label: 'Details' },
      { value: 'versions', label: 'History', count: detail?.versions.length ?? 0 },
      { value: 'logs', label: 'Access Logs', count: detail?.accessLogs.length ?? 0 },
    ],
    [detail],
  );

  const handleReveal = async () => {
    try {
      await logAccessMutation.mutateAsync('viewed');
      setIsRevealed(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to log access before revealing.');
    }
  };

  const handleCopy = async () => {
    if (!detail?.item.content) return;
    try {
      await navigator.clipboard.writeText(detail.item.content);
      await logAccessMutation.mutateAsync('copied');
      setCopiedJustNow(true);
      toast.success('Copied to clipboard (logged)');
      window.setTimeout(() => setCopiedJustNow(false), 2000);
    } catch {
      toast.error('Clipboard access was blocked by the browser.');
    }
  };

  const handleSaveEdit = async (values: CreateVaultItemInput) => {
    await updateMutation.mutateAsync(values);
    toast.success('Saved new vault version');
  };

  return (
    <>
      <ModalSheet
        open={open}
        onClose={onClose}
        title={detail?.item.title ?? 'Vault record'}
        description={detail?.item.category ?? 'Important company details'}
        size="xl"
        footer={
          detail ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-caption text-muted-foreground">
                Audit-protected · Delete disabled by policy
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={!contentVisible}
                  title={!contentVisible ? 'Reveal details before editing' : undefined}
                  onClick={() => setEditOpen(true)}
                  className="min-h-[44px]"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  <span>{contentVisible ? 'Edit & snapshot' : 'Reveal to edit'}</span>
                </Button>
                <Button variant="primary" onClick={onClose} className="min-h-[44px]">
                  Done
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {detailQuery.isPending ? (
          <DetailSkeleton />
        ) : detailQuery.isError || !detail ? (
          <ErrorState
            title="Unable to load vault record"
            error={detailQuery.error}
            onRetry={() => void detailQuery.refetch()}
          />
        ) : (
          <div className="space-y-4">
            {/* Sensitivity & expiration badges */}
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge domain="vault_sensitivity" status={detail.item.sensitivity} />
              {detail.item.expires_at ? (
                <span
                  className={
                    isVaultItemExpired(detail.item.expires_at)
                      ? 'inline-flex items-center gap-1 rounded-full bg-pill-danger px-2.5 py-0.5 text-caption font-semibold text-pill-danger-text tabular-nums'
                      : 'inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-caption font-medium text-muted-foreground tabular-nums'
                  }
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isVaultItemExpired(detail.item.expires_at) ? 'Expired ' : 'Expires '}
                    {formatAuditDateTime(detail.item.expires_at, timeZone)}
                  </span>
                </span>
              ) : null}
              {detail.item.updated_at ? (
                <span className="inline-flex items-center gap-1 text-caption text-muted-foreground tabular-nums">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Updated {formatAuditDateTime(detail.item.updated_at, timeZone)}</span>
                </span>
              ) : null}
            </div>

            <FilterChips
              options={sectionOptions}
              value={section}
              onChange={setSection}
              activeTone="lime"
              ariaLabel="Vault item sections"
            />

            {/* DETAILS SECTION */}
            {section === 'details' ? (
              <div className="space-y-3">
                {contentVisible ? (
                  <div className="rounded-md border border-border bg-background p-4">
                    <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-foreground">
                      {detail.item.content || '—'}
                    </pre>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-md border border-border bg-secondary/70 px-5 py-8 text-center">
                    <Lock className="mb-2.5 h-6 w-6 text-muted-foreground" aria-hidden="true" />
                    <p className="text-body font-semibold text-foreground">
                      Protected {detail.item.sensitivity} details
                    </p>
                    <p className="mt-1 max-w-sm text-meta text-muted-foreground">
                      Content stays masked by default. Revealing appends your name and timestamp to
                      the access audit log.
                    </p>
                    <Button
                      variant="primary"
                      disabled={logAccessMutation.isPending}
                      onClick={() => void handleReveal()}
                      className="mt-4 min-h-[44px]"
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      <span>{logAccessMutation.isPending ? 'Logging access…' : 'Reveal'}</span>
                    </Button>
                  </div>
                )}

                {contentVisible ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="tinted"
                      onClick={() => void handleCopy()}
                      disabled={!detail.item.content || logAccessMutation.isPending}
                      className="min-h-[44px]"
                    >
                      {copiedJustNow ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{copiedJustNow ? 'Copied' : 'Copy details'}</span>
                    </Button>

                    {needsReveal ? (
                      <Button
                        variant="secondary"
                        onClick={() => setIsRevealed(false)}
                        className="min-h-[44px]"
                      >
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                        <span>Mask content</span>
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : /* VERSIONS HISTORY SECTION */
            section === 'versions' ? (
              detail.versions.length === 0 ? (
                <EmptyState
                  icon={History}
                  iconTint="neutral"
                  title="No version snapshots yet"
                  description="Every content edit saves an immutable snapshot here."
                  compact
                />
              ) : (
                <ul className="space-y-3">
                  {detail.versions.map((ver) => {
                    const editor = ver.changed_by ? memberById.get(ver.changed_by) : null;
                    const editorName = editor?.full_name ?? editor?.email ?? 'Founder';
                    return (
                      <li
                        key={ver.id}
                        className="rounded-md border border-border bg-background/60 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center rounded-full bg-accent px-2.5 py-0.5 text-caption font-semibold text-accent-foreground tabular-nums">
                            v{ver.version}
                          </span>
                          <span className="text-caption text-muted-foreground tabular-nums">
                            {editorName}
                            {ver.created_at
                              ? ` · ${formatAuditDateTime(ver.created_at, timeZone)}`
                              : ''}
                          </span>
                        </div>
                        {contentVisible ? (
                          <pre className="mt-2.5 whitespace-pre-wrap break-words font-mono text-[12px] text-foreground">
                            {ver.content || '—'}
                          </pre>
                        ) : (
                          <p className="mt-2 text-caption text-muted-foreground">
                            Masked — reveal the item on the Details tab to inspect historical
                            content.
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )
            ) : /* ACCESS LOGS SECTION */
            detail.accessLogs.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                iconTint="green"
                title="No access logs recorded"
                description="Reveals, copies, and edits are logged automatically."
                compact
              />
            ) : (
              <ol className="space-y-2.5">
                {detail.accessLogs.map((log) => {
                  const actor = log.user_id ? memberById.get(log.user_id) : null;
                  const actorName = actor?.full_name ?? actor?.email ?? 'Founder';
                  const initials = initialsOf(actor?.full_name, actor?.email);

                  return (
                    <li
                      key={log.id}
                      className="flex items-center justify-between gap-3 rounded-sm border border-border bg-background/60 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-900 text-[11px] font-bold text-white"
                        >
                          {initials}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-foreground">
                            {actorName}{' '}
                            <span className="font-normal text-muted-foreground">
                              · {formatVaultActionLabel(log.action)}
                            </span>
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
                        {formatAuditDateTime(log.created_at, timeZone)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}
      </ModalSheet>

      {detail && contentVisible ? (
        <VaultFormModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          mode="edit"
          initialItem={detail.item}
          isSubmitting={updateMutation.isPending}
          onSubmit={handleSaveEdit}
        />
      ) : null}
    </>
  );
}
