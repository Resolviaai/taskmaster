import * as React from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Compass,
  FolderKanban,
  Link2,
  ListTodo,
  Lock,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';

import {
  StatusBadge,
  hasOpenOverlay,
  isTopOverlay,
  registerOverlay,
  unregisterOverlay,
} from '@/components/common';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';
import { useGlobalSearch } from '@/features/search/hooks/use-global-search';
import {
  buildGroupedSearchSections,
  filterNavigationCommands,
  type CommandPaletteItem,
  type SearchItemKind,
} from '@/features/search/services/search.service';

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const KIND_ICON: Record<SearchItemKind, React.ComponentType<{ className?: string }>> = {
  navigation: Compass,
  task: ListTodo,
  client: Users,
  project: FolderKanban,
  resource: Link2,
  knowledge: BookOpen,
  vault: Lock,
};

/**
 * Global ⌘K / Ctrl+K Command Palette (Epic 3H / SR-01):
 * - Listens globally for Cmd+K / Ctrl+K and integrates with the shared LIFO
 *   overlay stack so Escape closes only the palette without dismissing an
 *   underlying ModalSheet or ConfirmDialog
 * - Traps Tab focus, restores previously focused element on close, scrolls the
 *   keyboard-active option into view, and uses valid combobox/listbox ARIA
 * - Surfaces partial or total remote query failures calmly with a Retry trigger
 */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { organization } = useSession();

  const overlayId = React.useId();
  const listboxId = React.useId();

  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);

  const panelRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const optionRefs = React.useRef<Map<number, HTMLDivElement>>(new Map());

  const onOpenChangeRef = React.useRef(onOpenChange);
  const openRef = React.useRef(open);
  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
    openRef.current = open;
  });

  // Global Cmd+K / Ctrl+K toggle shortcut
  React.useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChangeRef.current(!openRef.current);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  // Overlay stack registration, Tab focus trap, Escape handling, focus restore, body scroll lock
  React.useEffect(() => {
    if (!open) return undefined;

    setQuery('');
    setActiveIndex(0);

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow =
      document.body.style.overflow === 'hidden' ? '' : document.body.style.overflow;

    registerOverlay(overlayId);
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 10);

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopOverlay(overlayId)) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onOpenChangeRef.current(false);
        return;
      }

      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      unregisterOverlay(overlayId);
      if (!hasOpenOverlay()) {
        document.body.style.overflow = prevOverflow;
      }
      previouslyFocused?.focus();
    };
  }, [open, overlayId]);

  const searchQuery = useGlobalSearch(organization?.id, query, open);

  const sections = React.useMemo(() => {
    const navMatches = filterNavigationCommands(query);
    return buildGroupedSearchSections(navMatches, query.trim() ? searchQuery.data : null);
  }, [query, searchQuery.data]);

  const flatItems = React.useMemo<CommandPaletteItem[]>(
    () => sections.flatMap((section) => section.items),
    [sections],
  );

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query, flatItems.length]);

  // Keep keyboard-selected item visible inside the scrollable results pane
  React.useEffect(() => {
    if (!open) return;
    const node = optionRefs.current.get(activeIndex);
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open]);

  const selectItem = (item: CommandPaletteItem) => {
    onOpenChange(false);
    navigate(item.path);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (flatItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % flatItems.length);
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (flatItems.length > 0) {
        setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
      }
      return;
    }
    if (event.key === 'Home') {
      if (flatItems.length > 0) {
        event.preventDefault();
        setActiveIndex(0);
      }
      return;
    }
    if (event.key === 'End') {
      if (flatItems.length > 0) {
        event.preventDefault();
        setActiveIndex(flatItems.length - 1);
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const target = flatItems[activeIndex];
      if (target) selectItem(target);
      return;
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const trimmedQuery = query.trim();
  const failedSections = trimmedQuery ? (searchQuery.data?.failedSections ?? []) : [];
  const totalSections = searchQuery.data?.totalSections ?? 6;
  const hasRemoteError =
    trimmedQuery.length > 0 &&
    !searchQuery.isFetching &&
    (searchQuery.isError || failedSections.length > 0);
  const allRemoteFailed =
    searchQuery.isError || (failedSections.length > 0 && failedSections.length >= totalSections);

  const activeItem = flatItems[activeIndex];
  const activeOptionId = activeItem ? `${listboxId}-opt-${activeIndex}` : undefined;

  let runningIndex = 0;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[8vh] sm:pt-[12vh]">
      <div
        role="presentation"
        aria-hidden="true"
        onClick={() => onOpenChange(false)}
        className="absolute inset-0 bg-green-950/50 animate-in fade-in-0 duration-150 motion-reduce:animate-none"
      />

      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Global search and command palette"
        className="relative z-10 flex max-h-[75dvh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-float animate-in fade-in-0 zoom-in-95 duration-150 ease-brand motion-reduce:animate-none focus:outline-none"
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Search className="h-5 w-5 shrink-0 text-faint" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search tasks, clients, projects, SOPs, resources, or jump to a page…"
            aria-label="Global search"
            className="h-10 w-full bg-transparent text-[16px] md:text-[15px] text-foreground placeholder:text-faint focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close search"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Calm warning banner when remote search fails partially or completely */}
        {hasRemoteError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-pill-warn px-4 py-2 text-[12px] text-pill-warn-text"
          >
            <div className="flex min-w-0 items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="font-medium">
                {allRemoteFailed
                  ? 'Could not search workspace records right now. Check your connection.'
                  : `Some workspace sections could not be searched (${failedSections.join(', ')}).`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void searchQuery.refetch()}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-card/80 px-3 text-[12px] font-semibold text-foreground transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : null}

        {/* Results List */}
        <div
          id={listboxId}
          role="listbox"
          aria-label="Global search results"
          className="min-h-0 flex-1 overflow-y-auto p-2"
        >
          {searchQuery.isFetching && trimmedQuery.length > 0 ? (
            <p className="px-3 py-2 text-[12px] font-medium text-muted-foreground">
              Searching workspace…
            </p>
          ) : null}

          {sections.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-[14px] font-semibold text-foreground">
                No matching pages or records
              </p>
              <p className="mt-1 text-meta text-muted-foreground">
                Try a client name, task title, project, SOP title, or module name.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {sections.map((section) => {
                const headingId = `${listboxId}-sec-${section.id}`;
                return (
                  <div key={section.id} role="group" aria-labelledby={headingId}>
                    <p
                      id={headingId}
                      className="px-3 py-1 text-[12px] font-semibold text-muted-foreground"
                    >
                      {section.label}
                    </p>
                    <div className="space-y-0.5">
                      {section.items.map((item) => {
                        const idx = runningIndex++;
                        const isActive = idx === activeIndex;
                        const optionId = `${listboxId}-opt-${idx}`;
                        const Icon = KIND_ICON[item.kind];

                        return (
                          <div
                            key={item.id}
                            id={optionId}
                            role="option"
                            aria-selected={isActive}
                            ref={(el) => {
                              if (el) {
                                optionRefs.current.set(idx, el);
                              } else {
                                optionRefs.current.delete(idx);
                              }
                            }}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onMouseDown={(e) => {
                              // Keep combobox focus crisp while supporting click selection
                              e.preventDefault();
                            }}
                            onClick={() => selectItem(item)}
                            className={cn(
                              'flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-2 text-left transition-colors duration-100',
                              isActive
                                ? 'bg-accent text-accent-foreground'
                                : 'text-foreground hover:bg-secondary/70',
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <Icon
                                className={cn(
                                  'h-4 w-4 shrink-0',
                                  isActive ? 'text-accent-foreground' : 'text-muted-foreground',
                                )}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-[14px] font-semibold">{item.title}</p>
                                {item.subtitle ? (
                                  <p className="truncate text-[12px] text-muted-foreground">
                                    {item.subtitle}
                                  </p>
                                ) : null}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              {item.statusDomain && item.statusValue ? (
                                <StatusBadge
                                  domain={item.statusDomain}
                                  status={item.statusValue}
                                />
                              ) : null}
                              <ArrowRight
                                className={cn(
                                  'h-3.5 w-3.5',
                                  isActive ? 'opacity-100' : 'opacity-0',
                                )}
                                aria-hidden="true"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer keyboard hints */}
        <div className="flex items-center justify-between border-t border-border bg-secondary/40 px-4 py-2 text-[12px] text-muted-foreground">
          <span>Use ↑ ↓ to navigate · Enter to open · Esc to close</span>
          <span className="hidden font-semibold sm:inline">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
