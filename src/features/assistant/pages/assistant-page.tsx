import * as React from 'react';
import {
  AlertTriangle,
  Brain,
  Briefcase,
  FilePlus2,
  Flame,
  History,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

import {
  CardListSkeleton,
  ErrorState,
  ModalSheet,
  PageHeader,
  StatusBadge,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconTile, type IconTileProps } from '@/components/ui/icon-tile';
import { useSession } from '@/hooks/use-session';
import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  ASSISTANT_QUICK_PROMPTS,
  formatConversationDisplayTitle,
  isConversationArchived,
  type AiMemoryType,
  type AssistantQuickPrompt,
  type ConfirmDraftTaskInput,
  type CreateMemoryItemInput,
  type UpdateMemoryItemInput,
} from '@/schemas/assistant.schema';
import {
  useAiConversations,
  useAiConversationThread,
  useAiMemoryItems,
  useConfirmDraftTask,
  useCreateAiConversation,
  useCreateAiMemory,
  useDeleteAiConversation,
  useRenameAiConversation,
  useSendAiPrompt,
  useSubmitAiFeedback,
  useToggleAiMemoryActive,
  useToggleArchiveAiConversation,
  useUpdateAiMemory,
} from '@/features/assistant/hooks/use-assistant';
import { ConversationSidebar } from '@/features/assistant/components/conversation-sidebar';
import { WorkspaceMemoryPanel } from '@/features/assistant/components/memory-panel';
import { MessageBubble } from '@/features/assistant/components/message-bubble';

type AssistantTab = 'chat' | 'memory';

const QUICK_PROMPT_ICONS: Readonly<
  Record<
    AssistantQuickPrompt['iconKey'],
    { icon: LucideIcon; tint: NonNullable<IconTileProps['tint']> }
  >
> = {
  urgent: { icon: Flame, tint: 'red' },
  overdue: { icon: AlertTriangle, tint: 'amber' },
  clients: { icon: Briefcase, tint: 'teal' },
  finance: { icon: Wallet, tint: 'green' },
  draft: { icon: FilePlus2, tint: 'green' },
};

export function AiAssistantPage() {
  const { organization, user, profile } = useSession();

  const organizationId = organization?.id;
  const userId = user?.id;
  const userInitials = initialsOf(profile?.full_name, user?.email);

  const [activeTab, setActiveTab] = React.useState<AssistantTab>('chat');
  const [selectedConversationId, setSelectedConversationId] = React.useState<string | null>(null);
  const [hasExplicitlyClearedSelection, setHasExplicitlyClearedSelection] = React.useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const [draftPrompt, setDraftPrompt] = React.useState('');

  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  const conversationsQuery = useAiConversations(organizationId, userId);
  const memoryQuery = useAiMemoryItems(organizationId);

  const conversations = conversationsQuery.data ?? [];
  const memoryItems = memoryQuery.data ?? [];
  const activeMemoryCount = React.useMemo(
    () => memoryItems.filter((item) => item.memory_type !== 'archived').length,
    [memoryItems],
  );

  // Auto-select latest active conversation on first load unless user clicked "New chat"
  React.useEffect(() => {
    if (selectedConversationId || hasExplicitlyClearedSelection) return;
    const latestActive = conversations.find((c) => !isConversationArchived(c.title));
    if (latestActive) {
      setSelectedConversationId(latestActive.id);
    }
  }, [conversations, selectedConversationId, hasExplicitlyClearedSelection]);

  const threadQuery = useAiConversationThread(organizationId, selectedConversationId, userId);

  const createConversationMutation = useCreateAiConversation(organizationId, userId);
  const renameConversationMutation = useRenameAiConversation(organizationId, userId);
  const toggleArchiveMutation = useToggleArchiveAiConversation(organizationId, userId);
  const deleteConversationMutation = useDeleteAiConversation(organizationId, userId);
  const sendPromptMutation = useSendAiPrompt(organizationId, userId);
  const confirmDraftMutation = useConfirmDraftTask(organizationId, userId);
  const feedbackMutation = useSubmitAiFeedback(organizationId, userId, selectedConversationId);
  const createMemoryMutation = useCreateAiMemory(organizationId, userId);
  const updateMemoryMutation = useUpdateAiMemory(organizationId);
  const toggleMemoryMutation = useToggleAiMemoryActive(organizationId);

  const messages = threadQuery.data?.messages ?? [];

  React.useEffect(() => {
    if (messages.length > 0 && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, sendPromptMutation.isPending]);

  const selectedConversation = React.useMemo(
    () => conversations.find((c) => c.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId],
  );

  const handleStartNewChat = React.useCallback(() => {
    setHasExplicitlyClearedSelection(true);
    setSelectedConversationId(null);
    setDraftPrompt('');
    setMobileDrawerOpen(false);
    setActiveTab('chat');
  }, []);

  const handleSelectConversation = React.useCallback((conversationId: string) => {
    setHasExplicitlyClearedSelection(false);
    setSelectedConversationId(conversationId);
    setMobileDrawerOpen(false);
    setActiveTab('chat');
  }, []);

  const handleRunPrompt = React.useCallback(
    async (promptText: string) => {
      const trimmed = promptText.trim();
      if (!trimmed || sendPromptMutation.isPending) return;
      setDraftPrompt('');
      setActiveTab('chat');
      try {
        const result = await sendPromptMutation.mutateAsync({
          conversationId: selectedConversationId,
          prompt: trimmed,
        });
        setHasExplicitlyClearedSelection(false);
        setSelectedConversationId(result.conversation.id);
      } catch {
        setDraftPrompt(trimmed);
      }
    },
    [selectedConversationId, sendPromptMutation],
  );

  const handleComposerSubmit = React.useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      void handleRunPrompt(draftPrompt);
    },
    [draftPrompt, handleRunPrompt],
  );

  const handleComposerKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        void handleRunPrompt(draftPrompt);
      }
    },
    [draftPrompt, handleRunPrompt],
  );

  const handleConfirmDraftTask = React.useCallback(
    (messageId: string, payload: ConfirmDraftTaskInput) => {
      if (!selectedConversationId) return;
      confirmDraftMutation.mutate({
        conversationId: selectedConversationId,
        messageId,
        draft: payload,
      });
    },
    [selectedConversationId, confirmDraftMutation],
  );

  const handleSubmitFeedback = React.useCallback(
    (messageId: string, rating: 1 | 5) => {
      feedbackMutation.mutate({ message_id: messageId, rating });
    },
    [feedbackMutation],
  );

  const handleRenameConversation = React.useCallback(
    async (conversationId: string, title: string) => {
      await renameConversationMutation.mutateAsync({ conversationId, title });
    },
    [renameConversationMutation],
  );

  const handleToggleArchive = React.useCallback(
    (conversationId: string, currentTitle: string | null, archive: boolean) => {
      toggleArchiveMutation.mutate({ conversationId, currentTitle, archive });
    },
    [toggleArchiveMutation],
  );

  const handleDeleteConversation = React.useCallback(
    async (conversationId: string) => {
      await deleteConversationMutation.mutateAsync(conversationId);
      if (selectedConversationId === conversationId) {
        setHasExplicitlyClearedSelection(true);
        setSelectedConversationId(null);
      }
    },
    [deleteConversationMutation, selectedConversationId],
  );

  const handleCreateMemory = React.useCallback(
    async (input: CreateMemoryItemInput) => {
      await createMemoryMutation.mutateAsync(input);
    },
    [createMemoryMutation],
  );

  const handleUpdateMemory = React.useCallback(
    async (memoryId: string, patch: UpdateMemoryItemInput) => {
      await updateMemoryMutation.mutateAsync({ memoryId, patch });
    },
    [updateMemoryMutation],
  );

  const handleToggleMemoryActive = React.useCallback(
    (memoryId: string, activate: boolean, restoreType?: AiMemoryType) => {
      toggleMemoryMutation.mutate({ memoryId, activate, restoreType });
    },
    [toggleMemoryMutation],
  );

  const isSidebarBusy =
    createConversationMutation.isPending ||
    renameConversationMutation.isPending ||
    toggleArchiveMutation.isPending ||
    deleteConversationMutation.isPending;

  if (!organizationId || !userId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="AI Assistant"
          subtitle="Permission-aware operational copilot with read-only workspace checks."
        />
        <CardListSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI Assistant"
        subtitle={`Permission-aware operational copilot over live ${organization?.name ?? 'workspace'} data.`}
        badge={
          <>
            <span className="sm:hidden">
              <StatusBadge tone="success" label="Read-only" />
            </span>
            <span className="hidden sm:inline-flex">
              <StatusBadge tone="success" label="Read-only · Confirmed writes" />
            </span>
          </>
        }
        actions={
          <div className="flex items-center gap-2">
            {activeTab === 'chat' ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setMobileDrawerOpen(true)}
                className="min-h-[44px] min-w-[44px] px-3 sm:px-4 lg:hidden"
                aria-label="Open conversations list"
              >
                <History className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Chats</span>
              </Button>
            ) : null}

            <Button
              variant="primary"
              size="sm"
              onClick={handleStartNewChat}
              className="min-h-[44px] min-w-[44px] px-3 sm:px-4"
              aria-label="New chat"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">New chat</span>
            </Button>
          </div>
        }
      />

      {/* Section tabs: Chat vs Workspace Memory */}
      <div
        role="tablist"
        aria-label="AI Assistant sections"
        className="flex w-full rounded-full bg-secondary p-1 sm:inline-flex sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          id="assistant-tab-chat"
          aria-selected={activeTab === 'chat'}
          aria-controls="assistant-panel-chat"
          onClick={() => setActiveTab('chat')}
          className={cn(
            'inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-3 text-[13px] font-semibold transition-colors duration-150 ease-brand sm:flex-initial sm:px-4',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            activeTab === 'chat'
              ? 'bg-card text-foreground shadow-card'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Assistant</span>
        </button>

        <button
          type="button"
          role="tab"
          id="assistant-tab-memory"
          aria-selected={activeTab === 'memory'}
          aria-controls="assistant-panel-memory"
          onClick={() => setActiveTab('memory')}
          className={cn(
            'inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-3 text-[13px] font-semibold transition-colors duration-150 ease-brand sm:flex-initial sm:px-4',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            activeTab === 'memory'
              ? 'bg-card text-foreground shadow-card'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Brain className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Workspace memory</span>
          <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold tabular-nums text-accent-foreground">
            {activeMemoryCount}
          </span>
        </button>
      </div>

      {activeTab === 'chat' ? (
        <section
          id="assistant-panel-chat"
          role="tabpanel"
          aria-labelledby="assistant-tab-chat"
          className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_minmax(0,1fr)]"
        >
          {/* Desktop conversations sidebar */}
          <aside className="hidden lg:block">
            <Card className="sticky top-20 flex h-[calc(100dvh-13rem)] flex-col p-3.5 dark:border dark:border-border">
              <ConversationSidebar
                conversations={conversations}
                activeConversationId={selectedConversationId}
                isLoading={conversationsQuery.isLoading}
                isError={conversationsQuery.isError}
                error={conversationsQuery.error}
                isBusy={isSidebarBusy}
                onRetry={() => void conversationsQuery.refetch()}
                onSelect={handleSelectConversation}
                onCreateNew={handleStartNewChat}
                onRename={handleRenameConversation}
                onToggleArchive={handleToggleArchive}
                onDelete={handleDeleteConversation}
              />
            </Card>
          </aside>

          {/* Main conversation canvas */}
          <div className="flex min-h-[60dvh] flex-col rounded-md bg-card shadow-card dark:border dark:border-border lg:h-[calc(100dvh-13rem)] lg:overflow-hidden">
            {/* Active thread header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 md:px-5">
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-semibold text-foreground">
                  {selectedConversation
                    ? formatConversationDisplayTitle(selectedConversation.title)
                    : 'New operational briefing'}
                </h2>
                <p className="text-caption text-muted-foreground">
                  Queries live workspace records through your session permissions · Vault contents
                  excluded
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-caption font-semibold text-accent-foreground">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Read-only access</span>
              </span>
            </div>

            {/* Messages or Quick-Prompt Welcome */}
            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-5" aria-live="polite">
              {selectedConversationId && threadQuery.isLoading ? (
                <CardListSkeleton rows={3} />
              ) : selectedConversationId && threadQuery.isError ? (
                <ErrorState
                  title="Unable to load conversation"
                  error={threadQuery.error}
                  onRetry={() => void threadQuery.refetch()}
                />
              ) : messages.length === 0 ? (
                <div className="mx-auto max-w-2xl space-y-5 py-4">
                  <div className="text-center">
                    <div className="mx-auto mb-3 inline-flex">
                      <IconTile tint="green" size="md">
                        <Sparkles className="h-5 w-5" aria-hidden="true" />
                      </IconTile>
                    </div>
                    <h3 className="text-h2 text-foreground">
                      What would you like to review?
                    </h3>
                    <p className="mx-auto mt-1 max-w-md text-meta text-muted-foreground">
                      Pick an operational briefing below or ask a question in plain English. Every
                      tool check is logged, and task creation always waits for your confirmation.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {ASSISTANT_QUICK_PROMPTS.map((item) => {
                      const iconCfg = QUICK_PROMPT_ICONS[item.iconKey];
                      const Icon = iconCfg.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={sendPromptMutation.isPending}
                          onClick={() => void handleRunPrompt(item.prompt)}
                          className="flex min-h-[76px] items-start gap-3 rounded-md border border-border bg-background/60 p-3.5 text-left transition-all duration-150 ease-brand hover:bg-secondary hover:shadow-card active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                        >
                          <IconTile tint={iconCfg.tint} size="sm" className="mt-0.5">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </IconTile>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[14px] font-semibold text-foreground">
                              {item.title}
                            </span>
                            <span className="mt-0.5 block text-caption text-muted-foreground">
                              {item.subtitle}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((msg) => (
                    <MessageBubble
                      key={msg.id}
                      message={msg}
                      userInitials={userInitials}
                      isConfirmingDraft={
                        confirmDraftMutation.isPending &&
                        confirmDraftMutation.variables?.messageId === msg.id
                      }
                      isSubmittingFeedback={
                        feedbackMutation.isPending &&
                        feedbackMutation.variables?.message_id === msg.id
                      }
                      onConfirmDraftTask={handleConfirmDraftTask}
                      onSubmitFeedback={handleSubmitFeedback}
                    />
                  ))}
                  {sendPromptMutation.isPending ? (
                    <div
                      role="status"
                      className="flex items-center gap-3 rounded-md bg-secondary/60 px-4 py-3 text-meta text-muted-foreground"
                    >
                      <Sparkles
                        className="h-4 w-4 animate-pulse text-green-600 dark:text-green-300 motion-reduce:animate-none"
                        aria-hidden="true"
                      />
                      <span>Checking live workspace data…</span>
                    </div>
                  ) : null}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Bottom Prompt Composer */}
            <div className="border-t border-border p-3.5 md:p-4">
              {messages.length > 0 ? (
                <div className="mb-2.5 flex items-center gap-1.5 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {ASSISTANT_QUICK_PROMPTS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={sendPromptMutation.isPending}
                      onClick={() => void handleRunPrompt(item.prompt)}
                      className="inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-secondary px-3.5 text-caption font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    >
                      {item.title}
                    </button>
                  ))}
                </div>
              ) : null}

              <form onSubmit={handleComposerSubmit} className="flex items-end gap-2">
                <label htmlFor="assistant-prompt-input" className="sr-only">
                  Ask the operational assistant
                </label>
                <textarea
                  id="assistant-prompt-input"
                  value={draftPrompt}
                  onChange={(e) => setDraftPrompt(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  rows={2}
                  maxLength={2000}
                  disabled={sendPromptMutation.isPending}
                  placeholder="Ask about priorities, overdue deliverables, cash flow, or type 'Draft a task: …'"
                  className="min-h-[48px] max-h-36 flex-1 resize-y rounded-sm border border-input bg-background px-3.5 py-2.5 text-body text-foreground placeholder:text-faint transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                />
                <Button
                  type="submit"
                  variant="primary"
                  disabled={sendPromptMutation.isPending || !draftPrompt.trim()}
                  aria-label="Send prompt"
                  className="h-12 min-w-[48px] shrink-0 px-4"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {sendPromptMutation.isPending ? 'Checking…' : 'Ask'}
                  </span>
                </Button>
              </form>
            </div>
          </div>
        </section>
      ) : (
        <section
          id="assistant-panel-memory"
          role="tabpanel"
          aria-labelledby="assistant-tab-memory"
        >
          <WorkspaceMemoryPanel
            items={memoryItems}
            isLoading={memoryQuery.isLoading}
            isError={memoryQuery.isError}
            error={memoryQuery.error}
            isMutating={
              createMemoryMutation.isPending ||
              updateMemoryMutation.isPending ||
              toggleMemoryMutation.isPending
            }
            onRetry={() => void memoryQuery.refetch()}
            onCreate={handleCreateMemory}
            onUpdate={handleUpdateMemory}
            onToggleActive={handleToggleMemoryActive}
          />
        </section>
      )}

      {/* Mobile Conversations Drawer */}
      <ModalSheet
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        title="Conversations"
        description="Switch, rename, or archive your past assistant threads."
      >
        <div className="min-h-[320px]">
          <ConversationSidebar
            conversations={conversations}
            activeConversationId={selectedConversationId}
            isLoading={conversationsQuery.isLoading}
            isError={conversationsQuery.isError}
            error={conversationsQuery.error}
            isBusy={isSidebarBusy}
            onRetry={() => void conversationsQuery.refetch()}
            onSelect={handleSelectConversation}
            onCreateNew={handleStartNewChat}
            onRename={handleRenameConversation}
            onToggleArchive={handleToggleArchive}
            onDelete={handleDeleteConversation}
          />
        </div>
      </ModalSheet>
    </div>
  );
}
