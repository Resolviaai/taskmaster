import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  Shield,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';

import { ConfirmDialog, useToast } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Input } from '@/components/ui/input';
import { useApiKeys, useCreateApiKey, useRevokeApiKey } from '../hooks/use-api-keys';
import type { ApiKeyRecord } from '../schemas/api-keys.schema';

export function ApiKeysManager() {
  const toast = useToast();
  const { data: keys = [], isLoading } = useApiKeys();
  const createKeyMutation = useCreateApiKey();
  const revokeKeyMutation = useRevokeApiKey();

  const [createDialogOpen, setCreateDialogOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [scope, setScope] = React.useState<'read_write' | 'read_only'>('read_write');
  const [nameError, setNameError] = React.useState('');

  const [createdSecret, setCreatedSecret] = React.useState<string | null>(null);
  const [hasCopied, setHasCopied] = React.useState(false);

  const [keyToRevoke, setKeyToRevoke] = React.useState<ApiKeyRecord | null>(null);

  const activeKeys = keys.filter((k) => !k.revoked_at);
  const revokedKeys = keys.filter((k) => Boolean(k.revoked_at));

  const handleOpenCreate = () => {
    setName('');
    setNameError('');
    setScope('read_write');
    setCreatedSecret(null);
    setHasCopied(false);
    setCreateDialogOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || name.trim().length < 2) {
      setNameError('Key name must be at least 2 characters');
      return;
    }
    setNameError('');

    try {
      const result = await createKeyMutation.mutateAsync({
        name: name.trim(),
        scope,
      });
      setCreatedSecret(result.plaintextKey);
      toast.success('API key generated successfully');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create API key';
      toast.error(msg);
    }
  };

  const handleCopyKey = async () => {
    if (!createdSecret) return;
    try {
      await navigator.clipboard.writeText(createdSecret);
      setHasCopied(true);
      toast.success('API key copied to clipboard');
      setTimeout(() => setHasCopied(false), 3000);
    } catch {
      toast.error('Failed to copy to clipboard');
    }
  };

  const handleConfirmRevoke = async () => {
    if (!keyToRevoke) return;
    try {
      await revokeKeyMutation.mutateAsync(keyToRevoke.id);
      toast.success(`Revoked API key "${keyToRevoke.name}"`);
      setKeyToRevoke(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to revoke key';
      toast.error(msg);
    }
  };

  return (
    <Card className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <IconTile tint="teal" size="md">
            <Terminal className="h-5 w-5" aria-hidden="true" />
          </IconTile>
          <div>
            <h2 className="text-h2 text-foreground">Developer &amp; AI Integrations</h2>
            <p className="text-meta text-muted-foreground">
              Connect Antigravity, Claude Code, Cursor, Gemini CLI, or custom terminals to your Taskmaster workspace.
            </p>
          </div>
        </div>

        <Button
          variant="primary"
          onClick={handleOpenCreate}
          className="min-h-[44px] gap-2 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Generate API Key</span>
        </Button>
      </div>

      {/* Security Architecture Notice */}
      <div className="flex items-start gap-3 rounded-md border border-border/70 bg-secondary/40 p-3.5 text-[12px] text-muted-foreground">
        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold text-foreground">End-to-End Cryptographic Security</p>
          <p>
            Plaintext API keys are never stored on our database. We only store an irreversible SHA-256 hash. Only the two verified founders (Rohit &amp; Aadarsh) can hold active keys, and Row Level Security remains strictly enforced behind every call.
          </p>
        </div>
      </div>

      {/* Key List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="space-y-2 py-4 text-center text-meta text-muted-foreground">
            Loading API keys…
          </div>
        ) : keys.length === 0 ? (
          <div className="rounded-md border border-dashed border-border py-8 text-center">
            <KeyRound className="mx-auto mb-2 h-7 w-7 text-muted-foreground/60" aria-hidden="true" />
            <p className="text-[13px] font-medium text-foreground">No API keys created yet</p>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              Generate an API key to allow your AI coding assistants or terminal scripts to access tasks and summaries.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/60 rounded-md border border-border">
            {activeKeys.map((key) => (
              <div
                key={key.id}
                className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-semibold text-foreground">{key.name}</span>
                    <Badge variant="info" className="text-[11px] font-mono">
                      {key.scopes.join(', ')}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" />
                      Active
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
                    <span className="font-mono">{key.key_prefix}</span>
                    <span>•</span>
                    <span>
                      Created {new Date(key.created_at).toLocaleDateString()}
                    </span>
                    <span>•</span>
                    <span>
                      {key.last_used_at
                        ? `Last used ${new Date(key.last_used_at).toLocaleDateString()}`
                        : 'Never used'}
                    </span>
                  </div>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setKeyToRevoke(key)}
                  className="self-end text-red-600 hover:bg-pill-danger/50 dark:text-pill-danger-text sm:self-auto"
                  aria-label={`Revoke ${key.name}`}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Revoke
                </Button>
              </div>
            ))}

            {revokedKeys.map((key) => (
              <div
                key={key.id}
                className="flex flex-col gap-2 bg-secondary/20 p-3.5 opacity-60 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-medium line-through text-foreground">{key.name}</span>
                    <Badge variant="muted" className="text-[10px]">
                      Revoked
                    </Badge>
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground">{key.key_prefix}</p>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Revoked on {key.revoked_at ? new Date(key.revoked_at).toLocaleDateString() : 'N/A'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Setup Instructions */}
      <div className="rounded-md border border-border bg-secondary/30 p-4">
        <h3 className="mb-2 text-[13px] font-semibold text-foreground">
          How to connect your AI Assistant (Claude Code / Antigravity / Cursor / CLI):
        </h3>
        <p className="mb-2 text-[12px] text-muted-foreground">
          Set your key in your terminal environment or pass it to <code className="text-foreground">taskmaster</code> CLI:
        </p>
        <div className="overflow-x-auto rounded bg-black/70 p-3 font-mono text-[12px] text-emerald-400">
          <code>export TASKMASTER_API_KEY=&quot;tm_live_YOUR_KEY&quot;</code>
          <br />
          <code>npx taskmaster status</code>
        </div>
      </div>

      {/* Generate Key Modal using Portal */}
      {createDialogOpen && typeof document !== 'undefined'
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div
                role="presentation"
                aria-hidden="true"
                onClick={() => setCreateDialogOpen(false)}
                className="absolute inset-0 bg-green-950/50 backdrop-blur-sm animate-in fade-in-0 duration-200"
              />
              <div
                role="dialog"
                aria-modal="true"
                className="relative z-10 w-full max-w-md rounded-lg bg-card p-5 text-card-foreground shadow-float"
              >
                <div className="flex items-center justify-between border-b border-border/70 pb-3">
                  <div>
                    <h3 className="text-h2 text-foreground">
                      {createdSecret ? 'API Key Generated' : 'Generate Founder API Key'}
                    </h3>
                    <p className="text-meta text-muted-foreground">
                      {createdSecret
                        ? 'Copy and save your secret key in your terminal or password manager.'
                        : 'Create an authenticated key for terminal agents and MCP tools.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreateDialogOpen(false)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {createdSecret ? (
                  <div className="space-y-4 pt-4">
                    <div className="flex items-start gap-2.5 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-[12px] text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                      <span>
                        Save this key now. We store only an irreversible SHA-256 hash and cannot recover this secret once you close this dialog.
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[12px] font-medium text-foreground">
                        Your API Secret Key
                      </label>
                      <div className="flex items-center gap-2">
                        <Input
                          readOnly
                          value={createdSecret}
                          className="font-mono text-[12px] selection:bg-emerald-500/30"
                        />
                        <Button
                          type="button"
                          variant={hasCopied ? 'primary' : 'secondary'}
                          onClick={() => void handleCopyKey()}
                          className="shrink-0 gap-1.5"
                        >
                          {hasCopied ? (
                            <>
                              <Check className="h-4 w-4" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4" />
                              <span>Copy</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>

                    <div className="pt-2">
                      <Button
                        variant="primary"
                        onClick={() => setCreateDialogOpen(false)}
                        className="w-full"
                      >
                        I have saved my key securely
                      </Button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleCreateSubmit} className="space-y-4 pt-4">
                    <div className="space-y-1.5">
                      <label htmlFor="key-name-input" className="text-[13px] font-medium text-foreground">
                        Key Name / Client Label
                      </label>
                      <Input
                        id="key-name-input"
                        placeholder="e.g. Claude Code, Antigravity CLI, Work Laptop"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        autoFocus
                      />
                      {nameError ? (
                        <p className="text-[12px] font-medium text-red-500">{nameError}</p>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="key-scope-select" className="text-[13px] font-medium text-foreground">
                        Permissions &amp; Scope
                      </label>
                      <select
                        id="key-scope-select"
                        value={scope}
                        onChange={(e) => setScope(e.target.value as 'read_write' | 'read_only')}
                        className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-[14px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="read_write">Full Access (Read + Create/Update Tasks &amp; Notes)</option>
                        <option value="read_only">Read Only (Tasks, Summaries, Knowledge)</option>
                      </select>
                      <p className="text-[11px] text-muted-foreground">
                        Even full access keys cannot hard-delete financial or core records.
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setCreateDialogOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={createKeyMutation.isPending}
                      >
                        {createKeyMutation.isPending ? 'Generating…' : 'Generate Key'}
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}

      {/* Revoke Confirmation */}
      <ConfirmDialog
        open={Boolean(keyToRevoke)}
        onClose={() => setKeyToRevoke(null)}
        tone="destructive"
        title={`Revoke API Key "${keyToRevoke?.name}"?`}
        description="Any AI agents, MCP servers, or terminal scripts using this key will immediately lose access to your Taskmaster workspace. This action cannot be undone."
        confirmLabel="Revoke Key"
        isLoading={revokeKeyMutation.isPending}
        onConfirm={handleConfirmRevoke}
      />
    </Card>
  );
}
