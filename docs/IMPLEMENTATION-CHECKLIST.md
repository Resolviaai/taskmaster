# Implementation Checklist

Legend: `[ ]` todo · `[~]` operator action in Supabase Dashboard · `[x]` done

## Phase 0 — Approvals & decisions (owner: user)
- [x] Approve RLS policy set (AUDIT.md §6)
- [x] Approve revoke of `post_journal_entry` EXECUTE from anon
- [x] Founder #2 onboarding: **RESOLVED by `BUILD-BRIEF.md` §2** — no invite flow; exactly two founder accounts, enforced in the database (`private.founder_allowlist`)
- [x] Missing-structure additions & timing (notifications, availability, task↔project/client links, AI priority fields & override audit)
- [x] Approve storage buckets: `voice-notes`, `receipts`, `attachments` (all private)
- [x] `updated_at` strategy: app-managed across services (`nowIso()`)

## Phase 1 — Database hardening
- [x] Migration `0001_org_rls_policies.sql`: org-member RLS policies across all 74 base tables + `post_journal_entry` revoked from `anon`/`public` (**APPLIED**)
- [x] Migration `0002_two_founder_registration.sql`: two-account allowlist restriction + auto-join active founder membership (**APPLIED**)
- [x] Migration `0003_storage_buckets.sql`: 3 private buckets (`voice-notes`, `receipts`, `attachments`) scoped to `{org_id}/` (**APPLIED**)
- [x] Migration `0004_notifications_availability.sql`: `notifications`, `notification_preferences`, `availability_entries`, `is_active_org_member` (**APPLIED**)
- [x] Migration `0005_ai_priority_and_finance_rpcs.sql`: authored (additive task client/project links + AI priority fields + `task_priority_overrides` + pure-`NUMERIC` Finance RPCs with graceful frontend fallback)
- [x] Migration `0006_security_indexes_and_realtime.sql`: authored (`post_journal_entry(p_entry_id)` active-member check + 15 composite hot-path indexes + `public.notifications` Realtime publication)
- [~] Operator step in Supabase SQL Editor: run combined `supabase/migrations/APPLY_ALL_PENDING_0005_0006.sql`
- [~] Operator step in Supabase Auth Dashboard: disable public signups once both founders have confirmed their accounts

## Phase 2 — Scaffold
- [x] `git init` + `.gitignore` (`node_modules`, `.env`, `dist`, `.vercel`) + GitHub remote + Vercel deployment (`vercel.json`)
- [x] Vite React-TS scaffold, strict TS (`tsc -b --noEmit`), path aliases (`@/`)
- [x] Tailwind CSS v4 + design-system tokens + core UI primitives (`src/components/ui/*`, `src/components/common/*`)
- [x] `supabase-js` client; 78-table `src/types/database.types.ts`; `src/schemas/enums.ts` from CHECK constraints
- [x] TanStack Query v5 + React Router v7 + ErrorBoundary + reactive offline banner + Vite vendor chunk splitting
- [x] Document dev, migration, and Edge Function commands in root `README.md`

## Phase 3 — Auth & shell
- [x] Login / Create Account page (email/password only, Forgot Password, Resend Confirmation, mobile autocapitalize/autocorrect disabled, local-scope multi-device sign-out, lock-free GoTrue session loader)
- [x] `SessionProvider` (auth session, profile, org membership, founder identity), protected route wrapper, onboarding recovery states
- [x] `AppShell` layout (responsive desktop sidebar + mobile bottom tab bar + overflow drawer + topbar + `⌘K` Command Palette + live co-founder mascot notification overlay)
- [x] Design-system commons: `PageHeader`, `DataTable`, `StatusBadge`, `EmptyState`, `LoadingState`, `ErrorState`, `ConfirmDialog`, `Money`, `Sheet`/`Modal` with LIFO `overlay-stack`, keyboard-accessible `DropdownMenu`

## Phase 4+ — All 18 Modules + Settings

### Core operations (BUILD-BRIEF Phase 2)
- [x] Dashboard (Today's Focus hero, 2×2 KPI tiles, overdue/today/upcoming tasks, active projects, recent transactions, money goal)
- [x] Tasks + quick capture (+ checklists, comments, assignees, dependencies, activity, list & kanban views, `/tasks/:id` detail)
- [x] Shared Inbox (+ conversions to task/resource)
- [x] Clients (+ contacts, notes, rates, status history, `/clients/:id` detail)
- [x] Projects (+ members, milestones, deliverables, updates, status history, `/projects/:id` detail)
- [x] Notifications & reminders (+ live co-founder mascot popups where Rohit sees Adarsh's mascot and Adarsh sees Rohit's mascot, nudge modal, preferences)

### Prioritization intelligence (BUILD-BRIEF Phase 3)
- [x] Additive migration (`0005`) for AI priority score/level/reasoning/confidence, escalation state, and `task_priority_overrides` audit table
- [x] Deterministic baseline priority engine (`src/lib/priority-engine.ts`: P0–P4 explainable scoring)
- [x] AI context evaluation + recommendation + explanation UI (human-in-the-loop — never auto-completes/auto-assigns)
- [x] Deadline-risk / time-waiting / escalation thresholds
- [x] Human override UI + append-only audit history

### Remaining modules (BUILD-BRIEF Phase 4)
- [x] Saved Resources (+ categories, collections, favorites)
- [x] Voice Notes (+ private bucket upload/playback + listeners; explicitly no fake transcription)
- [x] Workflows (strictly separated Templates + versioning + stages/stage tasks vs. Runs + run stages/tasks/events)
- [x] Client Sharing (items, events, recipients; pending-delivery view)
- [x] Editors (internal records + payables only — zero editor login accounts)
- [x] Finance (accounts, categories, invoices, payment records + allocations, atomic reversals, expenses, founder transactions, double-entry journal posting via confirmed `post_journal_entry` RPC; BigInt decimal arithmetic + pure SQL `NUMERIC`)
- [x] Vault (items, versions, access logs; sensitivity gating, reveal-to-edit guard, zero DELETE, never logged or leaked into search/AI)
- [x] Money Goals (+ contributions, milestones, progress from payment data)
- [x] Team (two founder profiles + shared working arrangements only)
- [x] Availability (org-wide read calendar + own-only write entries)
- [x] Knowledge (+ categories, versions, `knowledge_tag_assignments`, comments)
- [x] AI Assistant (chat via `ai_*` tables; read-only RLS workspace engine + confirmed-only task drafts + optional server-side Gemini Edge Function `supabase/functions/ai-assistant/index.ts` with automatic fallback + usage logging)
- [x] Settings (profile, theme light/dark/system, notification preferences) + Global `⌘K` Command Palette

### Quality & polish (BUILD-BRIEF Phase 5)
- [x] Responsive review laptop (1440px) + mobile (375px) via live headless browser + 4 UX personas
- [x] WCAG 2.1 AA contrast tokens, keyboard navigation, LIFO modal escape/backdrop stack, ConfirmDialog guards on irreversible actions
- [x] Production Vite bundle chunk splitting, offline banner, graceful `SCHEMA_MISMATCH` degradation
- [x] Visual alignment against owner's reference screens (warm cream surface, forest-green hero cards, tabular INR metrics, soft shadows)
- [~] Optional operator step: deploy Gemini Edge Function (`supabase secrets set GEMINI_API_KEY=... && supabase functions deploy ai-assistant`)

## Ongoing quality gates (verified)
- [x] `npm run typecheck` (`tsc -b --noEmit`) — 0 errors
- [x] `npm run test` (`vitest run`) — all unit tests passing
- [x] `npm run build` (`tsc -b && vite build`) — 0 errors, 0 chunk warnings
- [x] Loading/Empty/Error states & responsive layouts verified
- [x] Docs updated (`README.md`, `docs/IMPLEMENTATION-CHECKLIST.md`, `docs/design/pages/*.md`)
