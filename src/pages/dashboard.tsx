import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { UseQueryResult } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Calendar,
  ChevronRight,
  FolderKanban,
  IndianRupee,
  ListTodo,
  Menu,
  RotateCcw,
  Sparkles,
  Target,
  Users,
  X,
} from 'lucide-react';

import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IconTile, type IconTileProps } from '@/components/ui/icon-tile';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-session';
import { orgDateKey, orgHourOfDay, useDashboardDay } from '@/hooks/use-dashboard-day';
import { useDashboardActiveGoal, type ActiveMoneyGoal } from '@/hooks/use-dashboard-goal';
import {
  useDashboardMonthIncome,
  useDashboardRecentTransactions,
  type RecentTransaction,
} from '@/hooks/use-dashboard-money';
import { useDashboardUnreadNotifications } from '@/hooks/use-dashboard-notifications';
import {
  useDashboardActiveClientNames,
  useDashboardActiveProjects,
  useDashboardProjectProgress,
  type ClientNameInfo,
  type ProjectListRow,
} from '@/hooks/use-dashboard-projects';
import {
  useDashboardActiveClientsCount,
  useDashboardActiveProjectsCount,
  useDashboardOpenTasksCount,
} from '@/hooks/use-dashboard-stats';
import { sectionFailureCopy } from '@/hooks/use-dashboard-shared';
import {
  useDashboardCompleteTask,
  useDashboardOverdueCount,
  useDashboardTodayTasks,
  useDashboardUpcomingTasks,
  type CompleteTaskState,
  type DashboardTask,
  type DashboardTasksSection,
} from '@/hooks/use-dashboard-tasks';
import { formatInr, formatMoneySrLabel, initialsOf } from '@/lib/format';
import { mascotUrl, resolveFounderIdentity, type Founder, type PoseSlug } from '@/lib/mascots';
import { TASK_TYPE_META } from '@/schemas/enums';
import { useUiStore } from '@/stores/ui-store';

/**
 * Dashboard — "what needs my attention right now, and is the business OK?"
 * (docs/design/pages/dashboard.md v1.1; visual language: DESIGN-SYSTEM.md +
 * reference-four-screens.jpeg).
 *
 * Structure: mobile header (2-row variant A) · greeting · focus banner ·
 * horizontal stat tiles (2×2 → 4-col) · Today (+ overdue strip) · Upcoming ·
 * Active projects · Recent transactions · Money goal. Every section owns
 * independent loading/empty/error states (one failing query never blanks the
 * page, and failed money figures never render as ₹0 — financial-safety rule).
 *
 * All money arrives as SQL-computed NUMERIC strings (RPC + ledger rows) and
 * is formatted using pure string/BigInt helpers — never JS floating point.
 */

/* ------------------------------------------------------------------ */
/* Display helpers — formatting only, never arithmetic                  */
/* ------------------------------------------------------------------ */

/** Maps a DB priority to a §2.6 pill (single source lives in Badge variants). */
const PRIORITY_BADGE: Record<string, { variant: NonNullable<BadgeProps['variant']>; label: string }> = {
  low: { variant: 'completed', label: 'Low' },
  medium: { variant: 'warn', label: 'Medium' },
  high: { variant: 'danger', label: 'High' },
  urgent: { variant: 'solid', label: 'Urgent' },
};

/** Priority rank for banner/top-project selection (rule-based, not money). */
const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

function priorityRank(priority: string): number {
  return PRIORITY_RANK[priority] ?? 4;
}

/** Type label for a payment_record row (description overrides at call site). */
const PAYMENT_TYPE_LABELS: Record<string, string> = {
  client_payment: 'Client payment',
  editor_payment: 'Editor payment',
  company_income: 'Company income',
  company_expense: 'Company expense',
  founder_transaction: 'Founder transaction',
  transfer: 'Transfer',
  other: 'Other',
};

type MoneyTone = 'positive' | 'negative' | 'neutral';

/** Display-only sign per §2.7 — transfers/founder/other stay neutral. */
function moneyToneFor(paymentType: string): MoneyTone {
  switch (paymentType) {
    case 'client_payment':
    case 'company_income':
      return 'positive';
    case 'company_expense':
    case 'editor_payment':
      return 'negative';
    default:
      return 'neutral';
  }
}

/** Formats a NUMERIC string; non-INR currencies render raw (no conversion). */
function moneyAmount(amount: string, currency: string): string {
  return currency.trim().toUpperCase() === 'INR'
    ? formatInr(amount)
    : `${amount.trim()} ${currency.trim()}`;
}

function capitalize(value: string): string {
  return value.length === 0 ? value : value[0]!.toUpperCase() + value.slice(1);
}

/** First display name for a person: "Rohit Bag" → "Rohit", email fallback. */
function firstNameOf(name: string | null, email: string | null): string {
  const source = name?.trim() || email?.split('@')[0] || '';
  return source.split(/\s+/)[0] ?? '';
}

/** '13 Nov' for a date-only column value (payment_date), UTC-safe. */
function formatDayLabel(dateKey: string): string {
  const instant = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(instant.getTime())) return dateKey;
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(
    instant,
  );
}

/** 'Sat, 21 Nov' in the org timezone. */
function formatWeekdayShort(instant: Date, timeZone: string): string {
  if (Number.isNaN(instant.getTime())) return '';
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(instant);
  const dayMonth = new Intl.DateTimeFormat('en-IN', { timeZone, day: 'numeric', month: 'short' }).format(
    instant,
  );
  return `${weekday}, ${dayMonth}`;
}

/** '6:00 PM' in the org timezone; null when the time is midnight 00:00 (date-only). */
function formatClockTime(instant: Date, timeZone: string): string | null {
  if (Number.isNaN(instant.getTime())) return null;
  const parts24 = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const hour24 = Number(parts24.find((part) => part.type === 'hour')?.value) % 24;
  const minute24 = Number(parts24.find((part) => part.type === 'minute')?.value);
  if (hour24 === 0 && minute24 === 0) return null;

  const parts12 = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes): string =>
    parts12.find((part) => part.type === type)?.value ?? '';
  return `${value('hour')}:${value('minute')} ${value('dayPeriod')}`.trim();
}

/** Meta label for a task's due_at: "Today 6:00 PM" / "Tomorrow" / "Sat, 21 Nov". */
function taskDueLabel(
  dueAt: string | null,
  timeZone: string,
  todayKey: string,
  tomorrowKey: string,
): string {
  if (!dueAt) return 'No due time';
  const instant = new Date(dueAt);
  if (Number.isNaN(instant.getTime())) return 'No due time';
  const key = orgDateKey(timeZone, instant);
  const day = key === todayKey ? 'Today' : key === tomorrowKey ? 'Tomorrow' : formatWeekdayShort(instant, timeZone);
  const time = formatClockTime(instant, timeZone);
  return time ? `${day} ${time}` : day;
}

/* ------------------------------------------------------------------ */
/* Shared presentational bits                                           */
/* ------------------------------------------------------------------ */

function TintedLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-[44px] items-center rounded-full bg-accent px-4 text-caption text-accent-foreground transition-colors hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:hover:bg-green-500/15"
    >
      {children}
    </Link>
  );
}

/** Subtle "View all →" section link matching reference Screens 1 & 4. */
function SectionActionLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-2.5 text-caption font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span>{children}</span>
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}

function SectionHeading({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count?: number | null;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-2">
      <h2 id={id} className="text-h2 text-foreground">
        {title}
        {count !== null && count !== undefined && count > 0 && (
          <span className="ml-2 text-meta font-medium text-faint tabular-nums">({count})</span>
        )}
      </h2>
      {children}
    </div>
  );
}

function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: { to: string; label: string };
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-md bg-card p-6 text-center shadow-card">
      <p className="text-body font-semibold text-foreground">{title}</p>
      {hint && <p className="text-meta text-muted-foreground">{hint}</p>}
      {action && <TintedLink to={action.to}>{action.label}</TintedLink>}
    </div>
  );
}

function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-3 rounded-md bg-pill-danger p-4">
      <AlertCircle className="h-5 w-5 shrink-0 text-pill-danger-text" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-body font-semibold text-pill-danger-text">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-card px-4 text-caption text-foreground shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}

function ProgressBar({ percent, label, className }: { percent: number; label: string; className?: string }) {
  const clamped = Number.isFinite(percent) ? Math.min(100, Math.max(0, Math.round(percent))) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`h-2 overflow-hidden rounded-full bg-secondary ${className ?? ''}`}
    >
      <div
        className="progress-fill h-full rounded-full transition-[width] [transition-duration:400ms] ease-brand motion-reduce:transition-none"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

/** Row-shaped skeletons matching the final list shapes (§7 — no spinners). */
function SkeletonRows({ count, withCheckbox = false }: { count: number; withCheckbox?: boolean }) {
  return (
    <ul className="flex flex-col gap-3" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="flex items-center gap-3 rounded-md bg-card p-3 shadow-card">
          {withCheckbox && <Skeleton className="h-9 w-9 rounded-full" />}
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <Skeleton className="h-5 w-14 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Focus banner (§2.2) + overdue strip (§2.4)                           */
/* ------------------------------------------------------------------ */

type FocusBannerState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; to: string; title: string; subtitle: string; pose: PoseSlug };

/** Highest-urgency actionable item (spec §9 resolved rule a→d). */
function pickTopTodayTask(tasks: DashboardTask[]): DashboardTask | null {
  let top: DashboardTask | null = null;
  for (const item of tasks) {
    if (top === null) {
      top = item;
      continue;
    }
    const diff = priorityRank(item.task.priority) - priorityRank(top.task.priority);
    if (diff < 0) {
      top = item;
    } else if (diff === 0) {
      const a = item.task.due_at;
      const b = top.task.due_at;
      if (a !== null && b !== null && a < b) top = item; // earlier due_at wins ties
    }
  }
  return top;
}

/** Decorative misty mountain + sun motif matching reference Screen 1. */
function FocusBannerBackdrop() {
  return (
    <>
      <svg
        aria-hidden="true"
        viewBox="0 0 400 160"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full select-none"
      >
        <defs>
          <radialGradient id="focus-sun" cx="72%" cy="28%" r="30%">
            <stop offset="0%" stopColor="#FFFDF0" stopOpacity="0.85" />
            <stop offset="45%" stopColor="#E6F2D5" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#E6F2D5" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="160" fill="url(#focus-sun)" className="dark:opacity-35" />
        <path
          d="M0 112 L70 68 L140 96 L220 56 L305 92 L400 62 L400 160 L0 160 Z"
          fill="#2D573D"
          fillOpacity="0.45"
        />
        <path
          d="M0 128 L95 88 L175 112 L270 76 L355 104 L400 84 L400 160 L0 160 Z"
          fill="#1D3B2A"
          fillOpacity="0.72"
        />
      </svg>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-green-950/90 via-green-950/40 to-transparent"
      />
    </>
  );
}

function FocusBannerCard({
  state,
  founder,
  onRetry,
}: {
  state: FocusBannerState;
  founder: Founder;
  onRetry: () => void;
}) {
  if (state.kind === 'loading') {
    return (
      <div role="status" className="sage-banner relative min-h-[140px] overflow-hidden rounded-lg p-5 shadow-card">
        <FocusBannerBackdrop />
        <div className="relative z-10">
          <Skeleton className="h-4 w-24 bg-white/30" />
          <Skeleton className="mt-3 h-6 w-2/3 bg-white/30" />
          <Skeleton className="mt-2 h-4 w-1/2 bg-white/30" />
        </div>
        <span className="sr-only">Loading today's focus…</span>
      </div>
    );
  }
  if (state.kind === 'error') {
    return <SectionError message={sectionFailureCopy('focus-banner')} onRetry={onRetry} />;
  }
  return (
    <Link
      to={state.to}
      className="sage-banner group relative flex min-h-[140px] items-end gap-3 overflow-hidden rounded-lg p-5 shadow-card ring-1 ring-inset ring-white/10 transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <FocusBannerBackdrop />
      <span className="relative z-10 flex min-w-0 flex-1 flex-col gap-1 pr-2 sm:pr-28">
        <span className="text-caption text-white/85">Today’s focus</span>
        <span className="line-clamp-2 text-[22px] font-extrabold leading-tight tracking-tight text-white">
          {state.title}
        </span>
        <span className="truncate text-meta text-white/85">{state.subtitle}</span>
      </span>
      <img
        src={mascotUrl(founder, state.pose)}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-2 right-16 z-10 hidden h-24 w-24 select-none drop-shadow-sm sm:block"
      />
      <span
        aria-hidden="true"
        className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lime-300 text-green-900 shadow-float transition-transform duration-150 ease-brand group-hover:scale-105"
      >
        <ArrowUpRight className="h-5 w-5" />
      </span>
    </Link>
  );
}

/** Slim red-tinted bar → Tasks pre-filtered to Overdue (owner-confirmed). */
function OverdueStrip({ count }: { count: number }) {
  return (
    <Link
      to="/tasks?filter=overdue"
      className="flex min-h-[44px] items-center gap-2 rounded-md bg-pill-danger p-3 shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <AlertCircle className="h-4 w-4 shrink-0 text-pill-danger-text" aria-hidden="true" />
      <span className="text-body font-semibold text-pill-danger-text">
        {count === 1 ? '1 task overdue' : `${count} tasks overdue`}
      </span>
      <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-pill-danger-text" aria-hidden="true" />
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Stat tiles (§4 StatTile) — compact horizontal layout per reference   */
/* ------------------------------------------------------------------ */

interface CountTileProps {
  to: string;
  label: string;
  srLabel: string;
  icon: ReactNode;
  tint: IconTileProps['tint'];
  query: UseQueryResult<number, Error>;
}

function CountTile({ to, label, srLabel, icon, tint, query }: CountTileProps) {
  if (query.isPending) {
    return (
      <div
        className="flex min-h-[76px] items-center gap-3 rounded-md border border-border/70 dark:border-white/10 bg-card p-3.5 shadow-card"
        role="status"
      >
        <Skeleton className="h-10 w-10 shrink-0 rounded-sm" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <Skeleton className="h-5 w-12" />
          <Skeleton className="h-3.5 w-16" />
        </div>
        <span className="sr-only">Loading {srLabel}…</span>
      </div>
    );
  }
  if (query.isError) {
    // Error tile is a retry button — never a fake zero count.
    return (
      <button
        type="button"
        onClick={() => query.refetch()}
        aria-label={`Retry loading ${srLabel}`}
        className="flex min-h-[76px] w-full items-center gap-3 rounded-md border border-border/70 dark:border-white/10 bg-card p-3.5 text-left shadow-card transition-all hover:border-border hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <IconTile tint="red" size="md">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </IconTile>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-stat leading-tight text-pill-danger-text" aria-hidden="true">
            —
          </span>
          <span className="inline-flex items-center gap-1 truncate text-caption text-pill-danger-text">
            <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
            Retry {label.toLowerCase()}
          </span>
        </span>
      </button>
    );
  }
  return (
    <Link
      to={to}
      aria-label={`${srLabel}: ${query.data}`}
      className="flex min-h-[76px] items-center gap-3 rounded-md border border-border/70 dark:border-white/10 bg-card p-3.5 shadow-card transition-all hover:border-border hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <IconTile tint={tint} size="md">
        {icon}
      </IconTile>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-stat leading-tight font-mono text-foreground tabular-nums">
          {query.data}
        </span>
        <span className="truncate text-meta leading-tight text-muted-foreground">{label}</span>
      </span>
    </Link>
  );
}

/**
 * Income tile — compact INR (e.g. ₹41.6K) from SQL NUMERIC string.
 * A failed aggregate renders an error state, NEVER ₹0 (financial-safety rule).
 */
function IncomeTile({ query }: { query: UseQueryResult<string, Error> }) {
  const srLabel = 'Income received this month';
  if (query.isPending) {
    return (
      <div
        className="flex min-h-[76px] items-center gap-3 rounded-md border border-border/70 dark:border-white/10 bg-card p-3.5 shadow-card"
        role="status"
      >
        <Skeleton className="h-10 w-10 shrink-0 rounded-sm" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-3.5 w-16" />
        </div>
        <span className="sr-only">Loading {srLabel}…</span>
      </div>
    );
  }
  if (query.isError) {
    return (
      <button
        type="button"
        onClick={() => query.refetch()}
        aria-label={`Retry loading ${srLabel}`}
        className="flex min-h-[76px] w-full items-center gap-3 rounded-md border border-border/70 dark:border-white/10 bg-card p-3.5 text-left shadow-card transition-all hover:border-border hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <IconTile tint="red" size="md">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </IconTile>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-stat leading-tight text-pill-danger-text" aria-hidden="true">
            —
          </span>
          <span className="inline-flex items-center gap-1 truncate text-caption text-pill-danger-text">
            <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
            Retry income
          </span>
        </span>
      </button>
    );
  }
  const compactValue = formatInr(query.data, { compact: true });
  const fullValue = formatInr(query.data);
  const spokenIncome = formatMoneySrLabel(query.data, 'INR', 'neutral', 'income received this month');

  return (
    <Link
      to="/finance"
      title={`Income received this month: ${fullValue}`}
      aria-label={spokenIncome}
      className="flex min-h-[76px] items-center gap-3 rounded-md border border-border/70 dark:border-white/10 bg-card p-3.5 shadow-card transition-all hover:border-border hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <IconTile tint="green" size="md">
        <IndianRupee className="h-5 w-5" aria-hidden="true" />
      </IconTile>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-stat leading-tight font-mono text-foreground tabular-nums">
          {compactValue}
        </span>
        <span className="truncate text-meta leading-tight text-muted-foreground">This month</span>
      </span>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Task rows (§4 TaskRow)                                               */
/* ------------------------------------------------------------------ */

interface TaskRowProps {
  item: DashboardTask;
  timeZone: string;
  todayKey: string;
  tomorrowKey: string;
  /** Today rows only — the optimistic completion checkbox. */
  onComplete?: (taskId: string) => void;
  completing?: boolean;
}

function TaskRow({ item, timeZone, todayKey, tomorrowKey, onComplete, completing }: TaskRowProps) {
  const { task } = item;
  const metaParts: string[] = [taskDueLabel(task.due_at, timeZone, todayKey, tomorrowKey)];
  const rawTaskType = task.task_type.trim();
  if (rawTaskType.length > 0) {
    const typeLabel =
      (TASK_TYPE_META as Record<string, { label: string } | undefined>)[rawTaskType]?.label ??
      capitalize(rawTaskType.replace(/_/g, ' '));
    metaParts.push(typeLabel);
  }
  const assigneeLabel = item.assignees
    .map((assignee) => firstNameOf(assignee.fullName, assignee.email))
    .filter((name) => name.length > 0)
    .slice(0, 2)
    .join(', ');
  if (assigneeLabel.length > 0) metaParts.push(assigneeLabel);
  const badge = PRIORITY_BADGE[task.priority];

  return (
    <li>
      <div className="flex items-center gap-1 rounded-md bg-card p-3 shadow-card">
        {onComplete && (
          <button
            type="button"
            role="checkbox"
            aria-checked={false}
            aria-label={`Mark "${task.title}" complete`}
            disabled={completing}
            onClick={() => onComplete(task.id)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-opacity disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden="true"
              className="h-5 w-5 rounded-full border-2 border-muted-foreground/75 transition-colors hover:border-ring"
            />
          </button>
        )}
        <Link
          to={`/tasks?task=${task.id}`}
          className="flex min-h-[44px] min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-sm pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="truncate text-body font-semibold text-foreground">{task.title}</span>
          <span className="flex min-w-0 items-center gap-1 text-meta text-faint">
            <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{metaParts.join(' · ')}</span>
          </span>
        </Link>
        <span className="shrink-0">
          <Badge variant={badge?.variant ?? 'muted'}>
            {badge?.label ?? capitalize(task.priority)}
          </Badge>
        </span>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Sections                                                             */
/* ------------------------------------------------------------------ */

interface TasksSectionProps {
  section: DashboardTasksSection;
  timeZone: string;
  todayKey: string;
  tomorrowKey: string;
}

function TodaySection({
  section,
  completion,
  timeZone,
  todayKey,
  tomorrowKey,
}: TasksSectionProps & { completion: CompleteTaskState }) {
  return (
    <section aria-labelledby="today-heading" className="flex flex-col gap-3">
      <SectionHeading id="today-heading" title="Today" count={section.total}>
        <SectionActionLink to="/tasks?filter=today">View all</SectionActionLink>
      </SectionHeading>
      {section.isLoading ? (
        <SkeletonRows count={3} withCheckbox />
      ) : section.isError ? (
        <SectionError message={sectionFailureCopy('tasks-today')} onRetry={section.refetch} />
      ) : section.tasks.length === 0 ? (
        <EmptyState
          title="Nothing due today"
          hint="Capture what matters next on the Tasks board."
          action={{ to: '/tasks?filter=today', label: 'Plan your day' }}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {section.tasks.map((item) => (
              <TaskRow
                key={item.task.id}
                item={item}
                timeZone={timeZone}
                todayKey={todayKey}
                tomorrowKey={tomorrowKey}
                onComplete={completion.complete}
                completing={completion.completingId === item.task.id}
              />
            ))}
          </ul>
          {completion.inlineError && (
            <div role="alert" className="flex items-center gap-2 rounded-md bg-pill-danger px-3 py-1.5">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-pill-danger-text"
                aria-hidden="true"
              />
              <p className="min-w-0 flex-1 text-meta font-medium text-pill-danger-text">
                {completion.inlineError}
              </p>
              <button
                type="button"
                onClick={completion.dismissInlineError}
                aria-label="Dismiss error"
                className="inline-flex h-11 w-11 -mr-1.5 shrink-0 items-center justify-center rounded-full text-pill-danger-text transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function UpcomingSection({ section, timeZone, todayKey, tomorrowKey }: TasksSectionProps) {
  return (
    <section aria-labelledby="upcoming-heading" className="flex flex-col gap-3">
      <SectionHeading id="upcoming-heading" title="Upcoming" count={section.total} />
      {section.isLoading ? (
        <SkeletonRows count={3} />
      ) : section.isError ? (
        <SectionError message={sectionFailureCopy('tasks-upcoming')} onRetry={section.refetch} />
      ) : section.tasks.length === 0 ? (
        <EmptyState
          title="No deadlines in the next 7 days"
          hint="Anything due later shows up here as it approaches."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {section.tasks.map((item) => (
            <TaskRow
              key={item.task.id}
              item={item}
              timeZone={timeZone}
              todayKey={todayKey}
              tomorrowKey={tomorrowKey}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

interface ProjectsSectionProps {
  organizationId: string;
  totalCount: number | null;
  projects: UseQueryResult<ProjectListRow[], Error>;
  clientNames: UseQueryResult<Record<string, ClientNameInfo>, Error>;
}

/**
 * Active projects with deliverable progress (spec §4 ProjectRow): the bar is
 * the delivered/total ratio of `project_deliverables` (INTEGER counts — a
 * display ratio, never money math).
 */
function ProjectsSection({ organizationId, totalCount, projects, clientNames }: ProjectsSectionProps) {
  const projectIds = useMemo(
    () => projects.data?.map((project) => project.id) ?? [],
    [projects.data],
  );
  const progress = useDashboardProjectProgress(organizationId, projectIds);

  return (
    <section aria-labelledby="projects-heading" className="flex flex-col gap-3">
      <SectionHeading id="projects-heading" title="Active projects" count={totalCount}>
        <SectionActionLink to="/projects">View all</SectionActionLink>
      </SectionHeading>
      {projects.isPending ? (
        <SkeletonRows count={3} />
      ) : projects.isError ? (
        <SectionError
          message={sectionFailureCopy('active-projects')}
          onRetry={() => {
            projects.refetch();
            clientNames.refetch();
            progress.refetch();
          }}
        />
      ) : projects.data.length === 0 ? (
        <EmptyState
          title="No active projects yet"
          hint="Projects connect your clients to delivery work and deadlines."
          action={{ to: '/projects', label: 'Open Projects' }}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {projects.data.map((project) => {
            const client = project.client_id === null ? undefined : clientNames.data?.[project.client_id];
            const badge = PRIORITY_BADGE[project.priority];
            const counts = progress.data?.[project.id];
            return (
              <li key={project.id}>
                <Link
                  to={`/projects/${project.id}`}
                  className="flex min-h-[44px] items-center gap-3 rounded-md bg-card p-3 shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {client ? (
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-green-900 text-[13px] font-bold text-white ring-1 ring-white/15 dark:bg-green-700"
                    >
                      {initialsOf(client.name)}
                    </span>
                  ) : (
                    <IconTile tint="amber" size="md">
                      <FolderKanban className="h-5 w-5" aria-hidden="true" />
                    </IconTile>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-body font-semibold text-foreground">{project.name}</span>
                    <span className="truncate text-meta text-faint">
                      {client ? client.name : 'No client linked'} ·{' '}
                      {project.due_date === null ? 'No due date' : `Due ${formatDayLabel(project.due_date)}`}
                    </span>
                    {counts !== undefined && counts.total > 0 && (
                      <span className="mt-1.5 flex items-center gap-2">
                        <ProgressBar
                          percent={Math.round((counts.delivered / counts.total) * 100)}
                          label={`${project.name} progress`}
                          className="max-w-[180px]"
                        />
                        <span className="shrink-0 text-caption text-faint tabular-nums">
                          {counts.delivered}/{counts.total} deliverables
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Badge variant="success">Active</Badge>
                    {badge && <Badge variant={badge.variant}>{badge.label}</Badge>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Transactions + money goal (§4 TransactionRow / GoalCard)             */
/* ------------------------------------------------------------------ */

function paymentStatusBadge(status: string): { variant: NonNullable<BadgeProps['variant']>; label: string } | null {
  switch (status) {
    case 'pending':
      return { variant: 'warn', label: 'Pending' };
    case 'failed':
      return { variant: 'danger', label: 'Failed' };
    case 'refunded':
      return { variant: 'muted', label: 'Refunded' };
    default:
      return null; // completed rows carry no badge
  }
}

const TRANSACTION_ICON: Record<MoneyTone, { icon: ReactNode; tint: IconTileProps['tint'] }> = {
  positive: { icon: <ArrowDownLeft className="h-5 w-5" aria-hidden="true" />, tint: 'green' },
  negative: { icon: <ArrowUpRight className="h-5 w-5" aria-hidden="true" />, tint: 'red' },
  neutral: { icon: <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />, tint: 'neutral' },
};

const AMOUNT_CLASS: Record<MoneyTone, string> = {
  // §2.7 money colors — sign always present; color is reinforcement only.
  positive: 'text-green-700 dark:text-green-300',
  negative: 'text-pill-danger-text',
  neutral: 'text-foreground',
};

function TransactionRow({ transaction }: { transaction: RecentTransaction }) {
  const tone = moneyToneFor(transaction.paymentType);
  const label =
    transaction.description?.trim().length !== 0 && transaction.description !== null
      ? transaction.description.trim()
      : (PAYMENT_TYPE_LABELS[transaction.paymentType] ?? 'Other');
  const dayLabel = formatDayLabel(transaction.paymentDate);
  const signed =
    tone === 'positive'
      ? `+ ${moneyAmount(transaction.amount, transaction.currency)}`
      : tone === 'negative'
        ? `− ${moneyAmount(transaction.amount, transaction.currency)}`
        : moneyAmount(transaction.amount, transaction.currency);
  const amountSrLabel = formatMoneySrLabel(
    transaction.amount,
    transaction.currency,
    tone,
    `${label}, ${dayLabel}`,
  );
  const statusBadge = paymentStatusBadge(transaction.status);
  const { icon, tint } = TRANSACTION_ICON[tone];

  return (
    <li>
      <Link
        to="/finance"
        className="flex min-h-[44px] items-center gap-3 rounded-md bg-card p-3 shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <IconTile tint={tint} size="sm">
          {icon}
        </IconTile>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-body font-semibold text-foreground">{label}</span>
          <span className="text-meta text-faint">{dayLabel}</span>
        </span>
        {statusBadge && <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>}
        <span
          aria-label={amountSrLabel}
          className={`shrink-0 whitespace-nowrap text-right text-body font-semibold tabular-nums ${AMOUNT_CLASS[tone]}`}
        >
          {signed}
        </span>
      </Link>
    </li>
  );
}

function TransactionsSection({ transactions }: { transactions: UseQueryResult<RecentTransaction[], Error> }) {
  return (
    <section aria-labelledby="transactions-heading" className="flex flex-col gap-3">
      <SectionHeading
        id="transactions-heading"
        title="Recent transactions"
        count={transactions.data?.length ?? null}
      >
        <SectionActionLink to="/finance">View all</SectionActionLink>
      </SectionHeading>
      {transactions.isPending ? (
        <SkeletonRows count={3} />
      ) : transactions.isError ? (
        // A failed ledger read is an error state — never a fake empty list.
        <SectionError
          message={sectionFailureCopy('recent-transactions')}
          onRetry={transactions.refetch}
        />
      ) : transactions.data.length === 0 ? (
        <EmptyState
          title="No transactions yet"
          hint="Client payments, expenses and payouts land here."
          action={{ to: '/finance', label: 'Open Finance' }}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {transactions.data.map((transaction) => (
            <TransactionRow key={transaction.id} transaction={transaction} />
          ))}
        </ul>
      )}
    </section>
  );
}

function GoalSection({ goal }: { goal: UseQueryResult<ActiveMoneyGoal | null, Error> }) {
  return (
    <section aria-labelledby="goal-heading" className="flex flex-col gap-3">
      <SectionHeading id="goal-heading" title="Money goal" />
      {goal.isLoading ? (
        <div className="flex items-center gap-3 rounded-md bg-card p-4 shadow-card" role="status">
          <Skeleton className="h-10 w-10 rounded-sm" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-2 w-full rounded-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <span className="sr-only">Loading the active money goal…</span>
        </div>
      ) : goal.isError ? (
        <SectionError message={sectionFailureCopy('active-goal')} onRetry={goal.refetch} />
      ) : goal.data ? (
        <Link
          to="/money-goals"
          className="flex min-h-[44px] items-center gap-3 rounded-md bg-card p-4 shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <IconTile tint="green" size="md">
            <Target className="h-5 w-5" aria-hidden="true" />
          </IconTile>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body font-semibold text-foreground">{goal.data.title}</span>
            <ProgressBar
              percent={goal.data.progress_percent}
              label={`${goal.data.title} progress`}
              className="mt-2"
            />
            <span className="mt-1.5 flex items-center justify-between gap-2 text-caption text-faint">
              <span className="truncate tabular-nums">
                {moneyAmount(goal.data.contributed_amount, goal.data.currency)} of{' '}
                {moneyAmount(goal.data.target_amount, goal.data.currency)}
              </span>
              <span className="shrink-0 font-semibold text-green-700 tabular-nums dark:text-green-300">
                {goal.data.progress_percent}%
              </span>
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-faint" aria-hidden="true" />
        </Link>
      ) : (
        <EmptyState
          title="No active goal — set one"
          hint="Money goals track a company target and its progress."
          action={{ to: '/money-goals', label: 'Set a goal' }}
        />
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Header, onboarding, guard                                            */
/* ------------------------------------------------------------------ */

/**
 * Header variant A (mobile only) matching reference Screen 1:
 * Row 1: [menu] ... [bell] [avatar]
 * Row 2: full-width greeting + visible org operations subtitle
 */
function MobileHeader({
  greeting,
  subtitle,
  initials,
  unreadCount,
  onOpenMenu,
}: {
  greeting: string;
  subtitle: string;
  initials: string;
  unreadCount: number | null;
  onOpenMenu: () => void;
}) {
  return (
    <header className="flex flex-col gap-4 md:hidden">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open menu"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="flex items-center gap-2.5">
          <Link
            to="/notifications"
            aria-label={unreadCount !== null && unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
            className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unreadCount !== null && unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-destructive ring-2 ring-card"
              />
            )}
          </Link>
          <Link
            to="/settings"
            aria-label="Profile and settings"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-green-900 text-body font-semibold text-white shadow-card ring-1 ring-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-green-700"
          >
            {initials}
          </Link>
        </div>
      </div>

      <div>
        <h1 className="text-display text-foreground">{greeting}</h1>
        <p className="mt-0.5 text-meta text-muted-foreground">{subtitle}</p>
      </div>
    </header>
  );
}

/** Fresh-workspace onboarding (§7 whole-workspace empty state). */
function OnboardingCard({ organizationName }: { organizationName: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-md bg-card p-4 shadow-card">
      <div className="flex items-start gap-3">
        <IconTile tint="green" size="md">
          <Sparkles className="h-5 w-5" aria-hidden="true" />
        </IconTile>
        <div className="min-w-0">
          <p className="text-body font-semibold text-foreground">Set up your workspace</p>
          <p className="text-meta text-muted-foreground">
            {organizationName} starts empty — a good first day:
          </p>
        </div>
      </div>
      <ul className="flex flex-wrap gap-2">
        <li>
          <TintedLink to="/clients">Add a client</TintedLink>
        </li>
        <li>
          <TintedLink to="/tasks">Capture a task</TintedLink>
        </li>
        <li>
          <TintedLink to="/finance">Record a payment</TintedLink>
        </li>
      </ul>
    </div>
  );
}

/** Honest edge state when the session has no linked organization. */
function WorkspaceUnavailable({ onSignOut }: { onSignOut: () => void }) {
  const { user, refreshProfile } = useSession();
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await refreshProfile();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center py-10">
      <div className="w-full max-w-md rounded-md bg-card p-6 text-center shadow-card">
        <IconTile tint="amber" size="md" className="mx-auto">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </IconTile>
        <h1 className="mt-4 text-h2 text-foreground">Workspace linking pending</h1>
        <p className="mt-2 text-meta text-muted-foreground">
          Authenticated as <strong className="text-foreground">{user?.email}</strong>. This founder account is awaiting activation in the Resolvia workspace.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <Button variant="primary" onClick={handleRetry} disabled={retrying}>
            {retrying ? 'Checking…' : 'Check again'}
          </Button>
          <Button variant="secondary" onClick={onSignOut}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

export function DashboardPage() {
  const { user, profile, organization, signOut } = useSession();
  const openMore = useUiStore((state) => state.openMore);
  const day = useDashboardDay(organization?.timezone);
  const orgId = organization?.id;
  const userId = user?.id;

  // Independent queries — no section waits on another section's data.
  const openTasks = useDashboardOpenTasksCount(orgId);
  const activeProjectsCount = useDashboardActiveProjectsCount(orgId);
  const activeClientsCount = useDashboardActiveClientsCount(orgId);
  const income = useDashboardMonthIncome(orgId);
  const unread = useDashboardUnreadNotifications(orgId, userId);
  const overdue = useDashboardOverdueCount(orgId, day.todayStartIso);
  const today = useDashboardTodayTasks(orgId, day.todayStartIso, day.tomorrowStartIso);
  const upcoming = useDashboardUpcomingTasks(orgId, day.tomorrowStartIso, day.weekEndIso);
  const projects = useDashboardActiveProjects(orgId);
  const clientNames = useDashboardActiveClientNames(orgId);
  const goal = useDashboardActiveGoal(orgId);
  const transactions = useDashboardRecentTransactions(orgId);
  const completion = useDashboardCompleteTask({
    organizationId: orgId,
    userId,
    todayStartIso: day.todayStartIso,
  });

  // Greeting is org-timezone aware (time never comes from the device clock).
  const hour = orgHourOfDay(day.timeZone);
  const firstName = profile === null ? '' : firstNameOf(profile.full_name, profile.email);
  const greeting = `${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}${
    firstName.length > 0 ? `, ${firstName}` : ''
  }`;

  const founder = resolveFounderIdentity(profile?.full_name, user?.email);
  const overdueCount = overdue.data ?? 0;

  // Fresh workspace: every section confirmed empty/successful (spec §7).
  const workspaceFresh =
    openTasks.isSuccess &&
    openTasks.data === 0 &&
    activeProjectsCount.isSuccess &&
    activeProjectsCount.data === 0 &&
    activeClientsCount.isSuccess &&
    activeClientsCount.data === 0 &&
    today.isSuccess &&
    today.tasks.length === 0 &&
    upcoming.isSuccess &&
    upcoming.tasks.length === 0 &&
    projects.isSuccess &&
    projects.data.length === 0 &&
    transactions.isSuccess &&
    transactions.data.length === 0 &&
    goal.isSuccess &&
    goal.data === null;

  // Focus banner selection (spec §9 resolved rule): overdue → today's task →
  // active goal → calm default. A source only errors the banner when the rule
  // actually needs it.
  const bannerState = useMemo<FocusBannerState>(() => {
    if (overdue.isLoading || today.isLoading) return { kind: 'loading' };
    if (overdue.isError || today.isError) return { kind: 'error' };
    const currentOverdue = overdue.data ?? 0;
    if (currentOverdue > 0) {
      return {
        kind: 'ready',
        to: '/tasks?filter=overdue',
        title: currentOverdue === 1 ? '1 task overdue' : `${currentOverdue} tasks overdue`,
        subtitle: 'Review them before they slip further.',
        pose: '18-deadline',
      };
    }
    const topToday = pickTopTodayTask(today.tasks);
    if (topToday !== null) {
      const time =
        topToday.task.due_at === null
          ? null
          : formatClockTime(new Date(topToday.task.due_at), day.timeZone);
      return {
        kind: 'ready',
        to: `/tasks?task=${topToday.task.id}`,
        title: topToday.task.title,
        subtitle: time === null ? 'Due today' : `Due today at ${time}`,
        pose: '08-focused',
      };
    }
    if (goal.isPending) return { kind: 'loading' };
    if (goal.isError) return { kind: 'error' };
    const activeGoal = goal.data;
    if (activeGoal !== null) {
      return {
        kind: 'ready',
        to: '/money-goals',
        title: activeGoal.title,
        subtitle: `${moneyAmount(activeGoal.contributed_amount, activeGoal.currency)} of ${moneyAmount(
          activeGoal.target_amount,
          activeGoal.currency,
        )} contributed`,
        pose: '19-progress',
      };
    }
    return {
      kind: 'ready',
      to: '/tasks?filter=today',
      title: 'All clear',
      subtitle: 'Plan your day — add what matters.',
      pose: '20-relaxing',
    };
  }, [overdue, today, goal, day.timeZone]);

  const retryBanner = (): void => {
    overdue.refetch();
    today.refetch();
    goal.refetch();
  };

  if (!user || !organization) {
    return <WorkspaceUnavailable onSignOut={() => void signOut()} />;
  }

  const orgSubtitle = `${organization.name} Operations`;
  const projectsTotalCount = activeProjectsCount.isSuccess
    ? activeProjectsCount.data
    : (projects.data?.length ?? null);

  return (
    <div className="flex flex-col gap-6">
      <MobileHeader
        greeting={greeting}
        subtitle={orgSubtitle}
        initials={initialsOf(profile?.full_name, profile?.email ?? user.email ?? null)}
        unreadCount={unread.isSuccess ? unread.data : null}
        onOpenMenu={openMore}
      />

      <div className="hidden md:block">
        <h1 className="text-display text-foreground">{greeting}</h1>
        <p className="mt-0.5 text-meta text-muted-foreground">{orgSubtitle}</p>
      </div>

      {/* Mobile <lg: single column, order = banner → tiles → main → rail (§2).
          Desktop ≥lg (§3): stat tiles full-width row on top (row 1); banner +
          Today/Upcoming/Projects stack in the left column (rows 2–3, cols 1–7,
          xl 1–8); Transactions + Goal rail pinned right (cols 8–9) spanning
          both rows. */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-12 lg:items-start">
        <div className="order-1 lg:col-start-1 lg:col-span-7 xl:col-span-8 lg:row-start-2">
          <FocusBannerCard
            state={bannerState}
            founder={founder}
            onRetry={retryBanner}
          />
        </div>

        <div className="order-2 lg:order-1 lg:col-span-12">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            <CountTile
              to="/tasks"
              label="Tasks"
              srLabel="Open tasks"
              icon={<ListTodo className="h-5 w-5" aria-hidden="true" />}
              tint="green"
              query={openTasks}
            />
            <CountTile
              to="/projects"
              label="Projects"
              srLabel="Active projects"
              icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
              tint="amber"
              query={activeProjectsCount}
            />
            <CountTile
              to="/clients"
              label="Clients"
              srLabel="Active clients"
              icon={<Users className="h-5 w-5" aria-hidden="true" />}
              tint="teal"
              query={activeClientsCount}
            />
            <IncomeTile query={income} />
          </div>
        </div>

        <div className="order-3 flex flex-col gap-6 lg:col-start-1 lg:col-span-7 xl:col-span-8 lg:row-start-3">
          {workspaceFresh && <OnboardingCard organizationName={organization.name} />}
          {overdueCount > 0 && <OverdueStrip count={overdueCount} />}
          <TodaySection
            section={today}
            completion={completion}
            timeZone={day.timeZone}
            todayKey={day.todayKey}
            tomorrowKey={day.tomorrowKey}
          />
          <UpcomingSection
            section={upcoming}
            timeZone={day.timeZone}
            todayKey={day.todayKey}
            tomorrowKey={day.tomorrowKey}
          />
          <ProjectsSection
            organizationId={organization.id}
            totalCount={projectsTotalCount}
            projects={projects}
            clientNames={clientNames}
          />
        </div>

        <aside
          aria-label="Money overview"
          className="order-4 flex flex-col gap-6 lg:col-start-8 xl:col-start-9 lg:col-span-5 xl:col-span-4 lg:row-start-2 lg:row-span-2"
        >
          <TransactionsSection transactions={transactions} />
          <GoalSection goal={goal} />
        </aside>
      </div>
    </div>
  );
}
