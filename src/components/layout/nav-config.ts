import type { LucideIcon } from 'lucide-react';
import {
  Bell,
  BookOpen,
  CalendarCheck,
  Folder,
  GraduationCap,
  Home,
  IndianRupee,
  Inbox,
  LayoutGrid,
  Link2,
  ListTodo,
  Lock,
  Mic,
  PenTool,
  Settings,
  Share2,
  Sparkles,
  Target,
  Users,
  UsersRound,
  Workflow,
} from 'lucide-react';

/**
 * Navigation map — DESIGN-SYSTEM.md §9 (owner-confirmed 2026-11-16).
 *
 * Single source for the desktop sidebar, the mobile bottom bar and the More
 * sheet, so grouping can never drift between surfaces. Routes mirror App.tsx.
 */

/** One navigable module: route, short label and lucide glyph (§8). */
export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

/** Sidebar / More-sheet groups — confirmed grouping (§9, §15). */
export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Fixed mobile bottom-bar slots: Home · Tasks · Clients · Finance (§9). */
export const FIXED_SLOTS: NavItem[] = [
  { label: 'Home', path: '/', icon: Home },
  { label: 'Tasks', path: '/tasks', icon: ListTodo },
  { label: 'Clients', path: '/clients', icon: Users },
  { label: 'Finance', path: '/finance', icon: IndianRupee },
];

/** Fifth bottom-bar slot — opens the More sheet, not a route. */
export const MORE_SLOT: NavItem = { label: 'More', path: '', icon: LayoutGrid };

/** Full module map; also drives the desktop topbar page title (§9). */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', path: '/', icon: Home },
      { label: 'Exam Prep', path: '/exam-prep', icon: GraduationCap },
    ],
  },
  {
    label: 'Work',
    items: [
      { label: 'Tasks', path: '/tasks', icon: ListTodo },
      { label: 'Projects', path: '/projects', icon: Folder },
      { label: 'Workflows', path: '/workflows', icon: Workflow },
    ],
  },
  {
    label: 'Business',
    items: [
      { label: 'Clients', path: '/clients', icon: Users },
      { label: 'Editors', path: '/editors', icon: PenTool },
      { label: 'Finance', path: '/finance', icon: IndianRupee },
      { label: 'Money Goals', path: '/money-goals', icon: Target },
    ],
  },
  {
    label: 'Communication',
    items: [
      { label: 'Shared Inbox', path: '/inbox', icon: Inbox },
      { label: 'Resources', path: '/resources', icon: Link2 },
      { label: 'Voice Notes', path: '/voice-notes', icon: Mic },
      { label: 'AI Assistant', path: '/ai-assistant', icon: Sparkles },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Team', path: '/team', icon: UsersRound },
      { label: 'Notifications', path: '/notifications', icon: Bell },
      { label: 'Knowledge', path: '/knowledge', icon: BookOpen },
      { label: 'Vault', path: '/vault', icon: Lock },
      { label: 'Client Sharing', path: '/client-sharing', icon: Share2 },
      { label: 'Availability', path: '/availability', icon: CalendarCheck },
      { label: 'Settings', path: '/settings', icon: Settings },
    ],
  },
];

const FIXED_PATHS = new Set(FIXED_SLOTS.map((slot) => slot.path));

/** More-sheet groups: same grouping with the fixed slots filtered out. */
export const MORE_SHEET_GROUPS: NavGroup[] = NAV_GROUPS.map((group) => ({
  ...group,
  items: group.items.filter((item) => !FIXED_PATHS.has(item.path)),
})).filter((group) => group.items.length > 0);

/** Contextual topbar titles per route (§9); includes non-nav routes. */
const PAGE_TITLES: Readonly<Record<string, string>> = {
  '/': 'Dashboard',
  '/tasks': 'Tasks',
  '/clients': 'Clients',
  '/finance': 'Finance',
  '/projects': 'Projects',
  '/editors': 'Editors',
  '/workflows': 'Workflows',
  '/inbox': 'Shared Inbox',
  '/resources': 'Saved Links & Resources',
  '/voice-notes': 'Voice Notes',
  '/client-sharing': 'Client Info-Sharing',
  '/vault': 'Important Details Vault',
  '/money-goals': 'Money Goals',
  '/team': 'Team',
  '/notifications': 'Notifications & Reminders',
  '/availability': 'Availability',
  '/knowledge': 'Knowledge / SOP Library',
  '/ai-assistant': 'AI Assistant',
  '/settings': 'Settings',
  '/design-tokens': 'Design tokens',
};

/** Route → topbar title (handles nested detail routes like `/projects/:id`), falling back to the product name. */
export function pageTitleFor(pathname: string): string {
  const exact = PAGE_TITLES[pathname];
  if (exact) return exact;
  const firstSegment = pathname.split('/')[1];
  if (firstSegment) {
    const base = PAGE_TITLES[`/${firstSegment}`];
    if (base) return base;
  }
  return 'Taskmaster';
}
