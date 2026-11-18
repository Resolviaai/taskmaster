import * as React from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Compass,
  FolderKanban,
  Link2,
  ListTodo,
  Lock,
  Search,
  Users,
  X,
} from 'lucide-react';

import { StatusBadge } from '@/components/common';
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
 * - Listens globally for Cmd+K / Ctrl+K (and Escape to close)
 * - Searches Quick Navigation + Tasks, Clients, Projects, Resources, Knowledge SOPs,
 *   and Vault titles ONLY (never queries or exposes restricted vault content)
 * - Full keyboard navigation (ArrowUp, ArrowDown, Enter) + click-to-navigate
 */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { organization } = useSession();

  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const onOpenChangeRef = React.useRef(onOpenChange);
  const openRef = React.useRef(open);
  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
    openRef.current = open;
  });

  // Global Cmd+K / Ctrl+K shortcut
  React.useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChangeRef.current(!openRef.current);
      } else if (event.key === 'Escape' && openRef.current) {
        event.preventDefault();
        onOpenChangeRef.current(false);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  // Reset query & lock body scroll while open
  React.useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    setActiveIndex(0);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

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
    if (event.key === 'Enter') {
      event.preventDefault();
      const target = flatItems[activeIndex];
      if (target) selectItem(target);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      onOpenChange(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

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
        role="dialog"
        aria-modal="true"
        aria-label="Global search and command palette"
        className="relative z-10 flex max-h-[75dvh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-float animate-in fade-in-0 zoom-in-95 duration-150 ease-brand motion-reduce:animate-none"
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Search className="h-5 w-5 shrink-0 text-faint" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search tasks, clients, projects, SOPs, resources, or jump to a page…"
            aria-label="Global search"
            className="h-10 w-full bg-transparent text-[15px] text-foreground placeholder:text-faint focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query.length > 0 ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close search"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Results List */}
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {searchQuery.isFetching && query.trim().length > 0 ? (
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
              {sections.map((section) => (
                <div key={section.id}>
                  <p className="px-3 py-1 text-[11px] font-semibold text-muted-foreground">
                    {section.label}
                  </p>
                  <ul role="listbox" aria-label={section.label} className="space-y-0.5">
                    {section.items.map((item) => {
                      const idx = runningIndex++;
                      const isActive = idx === activeIndex;
                      const Icon = KIND_ICON[item.kind];

                      return (
                        <li key={item.id} role="option" aria-selected={isActive}>
                          <button
                            type="button"
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => selectItem(item)}
                            className={cn(
                              'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-sm px-3 py-2 text-left transition-colors duration-100',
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
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer keyboard hints */}
        <div className="flex items-center justify-between border-t border-border bg-secondary/40 px-4 py-2 text-[11px] text-muted-foreground">
          <span>Use ↑ ↓ to navigate · Enter to open · Esc to close</span>
          <span className="hidden font-semibold sm:inline">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
