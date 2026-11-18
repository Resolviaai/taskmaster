# Taskmaster — Master Build Plan & Architecture Blueprint

**Product:** Taskmaster — Resolvia Founder Operations Hub  
**Users:** Exactly two peer founders — **Rohit Bag** & **Adarsh Singh Chauhan** (enforced in DB via `private.founder_allowlist`)  
**Workspace / Org:** Resolvia (`INR`, `Asia/Kolkata`)  
**Status:** Canonical Build Plan (Wave 0 → Wave 4)  
**Sources of Truth:** `BUILD-BRIEF.md` (precedence #1) · `PRODUCT-SPEC.md` (#2) · `docs/design/DESIGN-SYSTEM.md` + `reference-four-screens.jpeg` (UI authority) · `docs/db/TABLES.md` + `supabase/migrations/0001–0004` (live DB schema) · `c:\CODE\Dispatch\docs\builders-knowledge-map.md` & `ENGINEERING_MISTAKE_MAP.md` (engineering discipline).

---

## Table of Contents
1. [Executive Product Audit (Built vs Unbuilt)](#1-executive-product-audit-built-vs-unbuilt)
2. [Strategic Product PRD & Outcome Roadmap](#2-strategic-product-prd--outcome-roadmap)
3. [Wave 0 — Foundation & Schema Prep (Pre-Parallel Gate)](#3-wave-0--foundation--schema-prep-pre-parallel-gate)
4. [Wave 1 — Core Work & CRM (PRD, Epics & User Stories)](#4-wave-1--core-work--crm-prd-epics--user-stories)
5. [Wave 2 — Operations & Communication (PRD, Epics & User Stories)](#5-wave-2--operations--communication-prd-epics--user-stories)
6. [Wave 3 — Knowledge, Assets, Goals & AI (PRD, Epics & User Stories)](#6-wave-3--knowledge-assets-goals--ai-prd-epics--user-stories)
7. [API, Data Layer & Financial Safety Architecture Rules](#7-api-data-layer--financial-safety-architecture-rules)
8. [UI/UX Visual Fidelity Specification](#8-uiux-visual-fidelity-specification)
9. [Swarm Execution Partitioning & Non-Overlapping File Ownership](#9-swarm-execution-partitioning--non-overlapping-file-ownership)
10. [Release Readiness & Verification Protocol](#10-release-readiness--verification-protocol)

---

## 1. Executive Product Audit (Built vs Unbuilt)

Audited directly against `src/`, `supabase/migrations/`, and `docs/db/TABLES.md`.

### 1.1 Platform & Infrastructure Status

| Layer | Current State | Verified Files / Evidence | Critical Gaps Found |
|---|---|---|---|
| **Database Schema** | **77 live tables** (74 core + 3 from Migration `0004`) | `docs/db/TABLES.md`, `supabase/migrations/0001–0004` | `tasks` lacks `client_id`, `project_id`, and AI prioritization columns (Audit F5, F10). Finance lacks parameterized month summary & atomic balance-delta RPCs. |
| **RLS & Auth Security** | **Live & Verified** (105 policies + `private.founder_allowlist` + 3 private storage buckets) | `0001_org_rls_policies.sql`, `0002_two_founder_registration.sql`, `0003_storage_buckets.sql`, `0004_notifications_availability.sql` | Confirm `post_journal_entry` validates org membership before exposing UI posting. Manual toggle to disable public signups in Supabase Dashboard after both founders register. |
| **TypeScript DB Types** | **Partial (11/77 tables)** | `src/types/database.types.ts` | Only types `profiles`, `organization_members`, `organizations`, `tasks`, `task_assignees`, `projects`, `project_deliverables`, `clients`, `payment_records`, `notifications`, `money_goals` + 2 RPCs. **Blocks Waves 1–3 until expanded in Wave 0.** |
| **Auth Flow** | **Built** | `src/pages/auth.tsx`, `src/hooks/use-session.ts` | `useSession()` creates independent React state per caller (`App`, `Topbar`, `MoreSheet`, `Dashboard`), causing duplicate network fetches. Convert to shared `SessionProvider` context in Wave 0. |
| **AppShell & Design Tokens** | **Built (Light + Dark)** | `src/components/layout/*`, `src/index.css`, `tailwind.config.ts`, `src/components/ui/*` | Missing reusable common components: `PageHeader`, `StatusBadge`, `ConfirmDialog`, `Modal`, `Toast`, `Money`, `EmptyState`, `ErrorState`, `FilterChipRow`, `SearchField`. Topbar ⌘K is a disabled button. |

### 1.2 Module-by-Module Audit Matrix (18 Modules + Settings + ⌘K + AI Priority)

| # | Module / Capability | Route | Status | Backing DB Tables (Live) | Target Wave |
|---|---|---|---|---|---|
| 1 | **Dashboard** | `/` | **Built (v1.1)** | Aggregates across tasks, projects, clients, `payment_records`, `money_goals`, `notifications` (`get_month_money_summary`, `get_active_money_goal`) | Live (polish: remove `🎉` at `dashboard.tsx:619`; wire `/tasks?filter=overdue` & `/tasks?filter=today`) |
| 2 | **Tasks** | `/tasks`, `/tasks/:id` | **Stub (`PlaceholderPage`)** | `tasks`, `task_assignees`, `task_checklists`, `task_checklist_items`, `task_comments`, `task_dependencies`, `task_activity` | **Wave 1** |
| 2b | **AI Task Prioritization (BUILD-BRIEF §5)** | Embedded in `/tasks` & `/` | **Unbuilt** | Needs additive Migration `0005` (`task_priority_recommendations` + columns on `tasks`) with graceful fallback | **Wave 1** |
| 3 | **Clients (CRM)** | `/clients`, `/clients/:id` | **Stub (`PlaceholderPage`)** | `clients`, `client_contacts`, `client_notes`, `client_rates`, `client_status_history`, `projects`, `invoices`, `payment_allocations`, `client_shared_items` | **Wave 1** |
| 4 | **Finance** | `/finance` | **Stub (`PlaceholderPage`)** | `payment_records`, `financial_accounts`, `financial_categories`, `invoices`, `invoice_items`, `payment_allocations`, `company_expenses`, `founder_transactions`, `journal_entries`, `journal_lines`, `editor_payables`, `money_goals` | **Wave 1** |
| 5 | **Projects** | `/projects`, `/projects/:id` | **Stub (`PlaceholderPage`)** | `projects`, `project_members`, `project_milestones`, `project_deliverables`, `project_updates`, `project_status_history` | **Wave 1** |
| 6 | **Shared Inbox** | `/inbox` | **Stub (`PlaceholderPage`)** | `inbox_items`, `inbox_conversions` | **Wave 2** |
| 7 | **Workflows** | `/workflows`, `/workflows/templates/:id`, `/workflows/runs/:id` | **Stub (`PlaceholderPage`)** | Templates: `workflow_templates`, `workflow_template_versions`, `workflow_stages`, `workflow_stage_tasks` · Runs: `workflow_runs`, `workflow_run_stages`, `workflow_run_tasks`, `workflow_run_events` | **Wave 2** |
| 8 | **Editors** | `/editors`, `/editors/:id` | **Stub (`PlaceholderPage`)** | `editors`, `editor_payables`, `payment_records`, `payment_allocations` | **Wave 2** |
| 9 | **Client Info-Sharing Tracker** | `/client-sharing` | **Stub (`PlaceholderPage`)** | `client_shared_items`, `client_share_events`, `client_share_recipients` | **Wave 2** |
| 10 | **Notifications & Reminders** | `/notifications` | **Stub (`PlaceholderPage`)** | `notifications`, `notification_preferences` (from Migration `0004`) | **Wave 2** |
| 11 | **Saved Links & Resources** | `/resources` | **Stub (`PlaceholderPage`)** | `resources`, `resource_categories`, `resource_category_assignments`, `resource_collections`, `resource_collection_items` | **Wave 3** |
| 12 | **Voice Notes** | `/voice-notes` | **Stub (`PlaceholderPage`)** | `voice_notes`, `voice_note_listeners` (`voice-notes` private storage bucket). **`voice_note_transcripts` has NO service — never fake transcription.** | **Wave 3** |
| 13 | **Money Goals** | `/money-goals` | **Stub (`PlaceholderPage`)** | `money_goals`, `money_goal_contributions`, `money_goal_milestones` | **Wave 3** |
| 14 | **Important Details Vault** | `/vault` | **Stub (`PlaceholderPage`)** | `vault_items`, `vault_versions`, `vault_access_logs` | **Wave 3** |
| 15 | **Knowledge & SOP Library** | `/knowledge`, `/knowledge/:id` | **Stub (`PlaceholderPage`)** | `knowledge_categories`, `knowledge_documents`, `knowledge_document_versions`, `knowledge_tags`, `knowledge_tag_assignments`, `knowledge_comments` | **Wave 3** |
| 16 | **Team** | `/team` | **Stub (`PlaceholderPage`)** | `organizations`, `organization_members`, `profiles` (two-founder profiles + arrangements ONLY — no invites/role-admin) | **Wave 3** |
| 17 | **Availability** | `/availability` | **Stub (`PlaceholderPage`)** | `availability_entries` (from Migration `0004`) | **Wave 3** |
| 18 | **AI Assistant** | `/ai-assistant` | **Stub (`PlaceholderPage`)** | `ai_conversations`, `ai_messages`, `ai_tool_executions`, `ai_feedback`, `ai_usage_logs`, `ai_memory_items` | **Wave 3** |
| 19 | **Settings** | `/settings` | **Stub (`PlaceholderPage`)** | `profiles`, `organizations`, `notification_preferences` | **Wave 3** |
| 20 | **Global ⌘K Search** | Global modal overlay | **Disabled affordance** | Cross-module read-only query over Tasks, Clients, Projects, Resources, Knowledge, Vault titles | **Wave 3** |

---

## 2. Strategic Product PRD & Outcome Roadmap

### 2.1 Executive Summary
We are completing **Taskmaster**, Resolvia's private internal operations hub for founders Rohit Bag and Adarsh Singh Chauhan, to eliminate dropped client commitments, fragmented spreadsheets, and invisible financial liabilities across 18 interconnected operational modules. Delivering Waves 1–3 on top of the verified Supabase RLS backend and reference visual system gives both founders a single mobile-first and desktop-capable command center where every client request is captured, prioritized with explainable AI + human override, linked to projects/deliverables, and reconciled with audit-safe finances.

### 2.2 Problem Statement
- **Who has this problem:** Rohit Bag and Adarsh Singh Chauhan, peer co-founders running Resolvia's client delivery, video editing production, and company finances.
- **What is the problem:** Today, only Auth and the Dashboard are live; 17 of 18 operational modules route to `PlaceholderPage`. High-stakes commitments (e.g., promising a client sample while juggling another call), editor payouts, shared files, and cash-flow visibility cannot yet be executed inside the hub.
- **Why it is painful:**
  - *Operational impact:* Client commitments slip when buried in chat; founders lack visibility into who owns a task, what is overdue, or when the other founder is unavailable.
  - *Financial impact:* Mixing cash balance, profit, receivables, and editor payables risks over-promising or missing payouts.
- **Evidence:** `BUILD-BRIEF.md` §1 & §5 explicitly cite the "promised client sample forgotten during another call" scenario and establish two-founder access, AI prioritization with human overrides, and financial accuracy as non-negotiable launch criteria.

### 2.3 Target Users & Personas
- **Primary Persona 1 — Founder Rohit Bag:** Peer co-founder; switches rapidly between desktop (deep CRM, Finance, Kanban, SOPs) and mobile (quick task capture, voice memos, checking daily focus and payments). Needs zero-friction capture (<10 seconds) and immediate clarity on overdue/P0 work.
- **Primary Persona 2 — Founder Adarsh Singh Chauhan:** Peer co-founder; coordinates production, editors, deliverables, client communication, and shared inbox triage. Needs instant visibility into Rohit's availability, editor payables, and workflow runs.
- **Jobs-to-be-Done:**
  1. Capture any commitment in ≤2 taps before memory fails.
  2. Know the single most consequential task to work on next (and why).
  3. See complete client health (projects, shared deliverables, invoices, payments) on one screen.
  4. Record and reconcile every rupee in/out without ever losing audit history.

### 2.4 Strategic Context & Outcome Roadmap

We sequence delivery by **business consequence and cross-module dependency** (per `roadmap-planning` & `BUILD-BRIEF.md` §8):

```
Wave 0 (Foundation Prep — Sequential, S)
  └─ Full database.types.ts · enums.ts · SessionProvider · Common UI · Migrations 0005–0006
        │
        ▼
Wave 1 (Core Work & CRM — 4 Parallel Builders, L)
  ├─ Tasks + AI Prioritization (P0–P4, overrides, escalation)
  ├─ Clients CRM (Cards, Pipeline, Detail, Rates, Status History)
  ├─ Finance (Hero, Chart, 2×2 Tiles, Ledger, Reversals, Invoices, Expenses, Founders, Journal)
  └─ Projects (List, Detail, Milestones, Deliverables, Updates, Status History)
        │  [Gate 1: tsc + build + unit tests + runtime check]
        ▼
Wave 2 (Operations & Communication — 5 Parallel Builders, M)
  ├─ Shared Inbox (Triage + Convert to Task/Resource)
  ├─ Workflows (Templates/Versions STRICTLY SEPARATE from Runs/Events)
  ├─ Editors (Roster + Assignments + Payables → Finance link)
  ├─ Client Info-Sharing Tracker (Items + Share Events + Recipients)
  └─ Notifications & Reminders (Feed + Preferences + Escalation alerts)
        │  [Gate 2: tsc + build + unit tests + cross-module handoff check]
        ▼
Wave 3 (Knowledge, Assets, Goals & AI — 5 Parallel Builders, M)
  ├─ Saved Links & Resources (Categories + Collections + Favorites)
  ├─ Voice Notes (Private audio upload/playback + Convert to Task; NO fake transcription)
  ├─ Money Goals (Goals + Contributions + Milestones)
  ├─ Vault + Knowledge/SOP Library (Sensitivity gating + Versions + Access logs + Markdown SOPs)
  └─ Availability/Team + AI Assistant + Settings + Global ⌘K Search
        │  [Gate 3: Full Release Readiness Check (Level 2/3)]
        ▼
Wave 4 (Polish & Verification — S)
  └─ Mobile/Desktop responsive audit, Light/Dark parity, RLS boundary verification, Dashboard deep-link wiring
```

### 2.5 Success Metrics
- **Primary Metric:** **100% of core founder workflows** (capture → AI prioritize/override → execute → client delivery → invoice/payment reconciliation) executable end-to-end inside Taskmaster with zero `PlaceholderPage` routes remaining.
- **Secondary Metrics:**
  - Quick task capture time: ≤ 10 seconds on mobile & desktop (`QuickAddSheet`).
  - Zero unhandled runtime errors or broken contracts across all 19 routes on desktop (1280px) and mobile (375px).
  - Unit test coverage on all priority scoring/escalation calculations, Zod schemas, money formatting, and financial reversal guards.
- **Guardrail Metrics:**
  - **Zero** RLS bypasses or third-party account access (strictly 2 founders).
  - **Zero** JS floating-point arithmetic on currency values; **zero** hard-deletes on financial/audit tables.
  - **Zero** `tsc` errors, **zero** `vite build` errors, **zero** decorative emojis in UI chrome.

### 2.6 Explicitly Out of Scope (v1)
- Native iOS/Android binaries (responsive web only, safe-area ready for future wrap).
- Public signup, invites, guest access, client portals, editor logins, or multi-tenant team admin (`BUILD-BRIEF.md` §2).
- Automated audio transcription for Voice Notes (`AGENTS.md` — no transcription service exists).
- External third-party SaaS/API integrations (Stripe/Razorpay/Slack/WhatsApp webhooks — `BUILD-BRIEF.md` §7).
- Storing plaintext passwords/API secrets in `vault_items` (credentials belong in Supabase Vault / dedicated secrets manager).

### 2.7 Open Questions & Assumptions Log
- 🔶 **Assumption (Migrations Timing):** Additive Migration `0005_ai_priority_and_finance_rpcs.sql` (authored by `db-foundation` in Wave 0) covers both Task client/project links + AI prioritization (`tasks` nullable columns + `task_priority_overrides`) and atomic Finance RPCs (`record_payment_with_balance`, `reverse_payment_with_balance`, `get_finance_month_overview`). Every Wave 1 service implements graceful degradation if live Supabase has not yet applied `0005` (see §7.8).
- 🔶 **Assumption (AI Priority & Assistant Runtime):** Until a dedicated server-side LLM proxy Edge Function is configured with an API key, AI Prioritization ships with a **deterministic explainable multi-factor scoring engine** (`src/lib/priority-engine.ts`, matching every factor in `BUILD-BRIEF.md` §5: client impact, blocking status, deadline proximity vs estimated duration, waiting time, promised commitment, dependency downstream count, founder availability) and optional Gemini Edge/API enhancement hook; AI Assistant queries live workspace data via read-only RLS-bound services with structured summarization & confirmed-only task drafts, logging usage to `ai_*` tables.
- 🔵 **Open Question (Founder Approval Needed Before Prod Enablement):** Confirm whether `post_journal_entry(uuid)` in live Postgres currently validates `public.is_org_member(organization_id)` internally before exposing the "Post Journal Entry" CTA in Finance (tracked from `docs/IMPLEMENTATION-CHECKLIST.md` Phase 1).
- ⚠️ **Live Schema Naming Guard (Verified against `docs/db/TABLES.md`):** There is **no** `editor_assignments` table (editor work is tracked via `editors` + `editor_payables.project_id`) and the Knowledge tag junction table is `knowledge_tag_assignments` (not `document_tags`). Always use exact live table names from `docs/db/TABLES.md`.

---

## 3. Wave 0 — Foundation & Schema Prep (Pre-Parallel Gate)

**Why Wave 0 runs first (sequential, owned by `db-foundation` + coordinator shell-polish pass):** Eliminates merge conflicts, type drift, and P0 shell bugs found in `@verifier`'s Phase 1 audit (#5) before parallel Wave 1–3 builders launch.

### 3.1 `db-foundation` Deliverables (Live In Progress — Board #3)
1. **`src/types/database.types.ts` (Complete 77-table coverage):** Exact `Row`/`Insert`/`Update`/`Relationships` for all 74 tables in `docs/db/TABLES.md` + 3 tables from `0004_notifications_availability.sql` + existing RPCs (`get_month_money_summary`, `get_active_money_goal`, `post_journal_entry`). All `NUMERIC` columns strictly typed as `string`.
2. **`src/schemas/enums.ts`:** Single source of truth for all DB `CHECK` constraints, Zod enums, display labels (e.g., `prospect` → `"Pipeline"`), and badge variants per `DESIGN-SYSTEM.md` §2.5–§2.6.
3. **`src/lib/api.ts`:**
   - `AppError` & `normalizeSupabaseError(err)` (maps `42501`/RLS, `23505`/duplicate, `23503`/FK, `42703`/`42P01`/`PGRST202` missing-migration, and offline/network errors without leaking internals).
   - `validateInput(schema, data)` (Zod boundary validation) & `nowIso()` (app-managed `updated_at`).
   - Exact `BigInt` scaled-integer decimal math (`addDecimalStrings`, `subDecimalStrings`, `compareDecimalStrings`, `percentOfDecimalStrings`) — **zero** JS floating-point arithmetic.
   - Centralized `queryKeys` factory covering all 18 modules.
   - Private storage upload & signed-URL helpers scoped to `{organizationId}/{folder}/{uuid}-{sanitizedName}` with MIME/size validation matching `0003_storage_buckets.sql`.
4. **`src/lib/priority-engine.ts`:** Deterministic explainable AI Task Prioritization engine (`BUILD-BRIEF.md` §5): P0–P4 mapping to DB `urgent|high|medium|low`, itemized 0–100 score breakdown, risk/escalation state (`on_track`, `at_risk`, `escalated`, `overdue`), latest-safe-start calculation, uncertainty detection, and separate override record builder.
5. **`src/components/common/*` (Light + Dark parity, Lucide-only, ≥44px targets):**
   - `page-header.tsx`, `status-badge.tsx`, `priority-pill.tsx`, `filter-chips.tsx`, `money.tsx`, `progress-bar.tsx`, `search-input.tsx`, `empty-state.tsx`, `error-state.tsx`, `loading-skeleton.tsx`, `confirm-dialog.tsx`, `modal-sheet.tsx`, `toast.tsx` (`ToastProvider` + `useToast`), and `index.ts` barrel.
6. **`supabase/migrations/0005_ai_priority_and_finance_rpcs.sql` (Additive & Idempotent):**
   - Nullable columns on `tasks` (`client_id`, `project_id`, `ai_priority_level`, `ai_priority_score`, `ai_reasoning`, `ai_confidence`, `escalation_state`, `last_acted_at`) + `task_priority_overrides` audit table with org-member RLS.
   - Atomic Finance RPCs (`record_payment_with_balance`, `reverse_payment_with_balance`, `get_finance_month_overview`) validating `is_active_org_member` and using SQL `NUMERIC` arithmetic.
7. **Unit Tests:** `src/lib/__tests__/priority-engine.test.ts` and `src/lib/__tests__/api.test.ts`.

### 3.2 Shell & Dashboard P0/P1 Remediation Pass (From Verifier Audit #5 — Before/Alongside Wave 1)
Owned by a dedicated `shell-polish` worker or `@coordinator` (never edited by feature builders):
- **P0-1:** Wire `onSelect` inside `DropdownMenuItem` (`src/components/ui/dropdown-menu.tsx`) and exclude `triggerRef` in outside-click handler so desktop Topbar Sign Out & Theme Toggle actually work.
- **P0-2:** Lift `useSession()` (`src/hooks/use-session.ts`) into a single `SessionProvider` Context wrapping `<App />` (`src/main.tsx`), exposing `orgMembers` (both founders' profiles) and holding `loading` until `profile` + `organization` settle (eliminates 4× duplicate fetches and the `"Workspace unavailable"` flash).
- **P0-3:** Fix mobile FAB sizing (`src/components/ui/button.tsx` / `mobile-nav.tsx`) so `variant="fab"` renders at true `56×56px` (`h-14 w-14`) instead of shrinking to `40×40px` (`size="icon"`).
- **P0-4:** Fix midnight 12h/24h bugs in `formatClockTime` (`dashboard.tsx:175`) and `orgHourOfDay` (`use-dashboard-day.ts:79`) using `hourCycle: 'h23'`.
- **P0-5:** Wrap `signInWithPassword` and `signUp` in `try/catch` inside `src/pages/auth.tsx`.
- **P1 Visual/Data fixes:** Mobile Dashboard header two-row layout + visible org subtitle; Today's Focus banner contrast scrim + dark gradient + lime `ArrowUpRight` CTA; compact horizontal stat tiles + compact INR (`₹41.6K`); bottom-nav inactive contrast (`text-foreground/75`) & active More-route highlight; remove `🎉` from `dashboard.tsx:619`; add `"View All →"` on Transactions; fix `useDashboardActiveClientNames` dropping `prospect`/`paused` client names; add `.eq('organization_id', orgId)` to task completion mutation; unify unread notification query key; replace dual `<h1>` in Topbar with `<p>`; add `ErrorBoundary` + `React.lazy` route code-splitting in `App.tsx`.

---

## 4. Wave 1 — Core Work & CRM (PRD, Epics & User Stories)

All epics below were validated against **INVEST** and vertically sliced using **Humanizing Work** patterns (cited per epic). Every story follows **Mike Cohn + Gherkin** format with one trigger (`When`) and one verifiable outcome (`Then`).

---

### Epic 1A: Task Management & AI Prioritization (`/tasks`)
- **Epic Hypothesis:** We believe that building unified task management (List + Kanban + QuickAdd + Detail) paired with explainable P0–P4 AI prioritization, human overrides, and escalation alerts will prevent client commitments from slipping unnoticed, measured by 100% of captured commitments carrying an owner, priority score, and escalation guard.
- **Splitting Patterns Applied:** Pattern 1 (Workflow Steps: capture → list/board → detail enrichment) · Pattern 2 (CRUD) · Pattern 3 (Business Rules: AI scoring vs human override vs escalation).
- **DB Tables:** `tasks`, `task_assignees`, `task_checklists`, `task_checklist_items`, `task_comments`, `task_dependencies`, `task_activity`, `task_priority_overrides` (Migration `0005`, graceful fallback).

#### User Story T-01: Quick Task Capture (Mobile FAB & Desktop Quick Add)
- **Summary:** Capture a task in under 10 seconds from anywhere via QuickAddSheet
- **Use Case:**
  - **As a** founder on a client call
  - **I want to** tap the lime `+` FAB (or sidebar Quick Add) and enter a title, optional due date, priority, client-commitment flag, and assignee
  - **so that** an incoming commitment is persisted immediately before I forget it
- **Acceptance Criteria:**
  - **Scenario:** Founder captures a new task via QuickAddSheet
  - **Given:** I am signed in and navigate to `/tasks?quick-add=1` or tap the `+` FAB
  - **and Given:** the QuickAddSheet opens with autofocus on the title input and default priority `medium`
  - **When:** I enter `"Send BlockEdge crypto edit sample"`, set due date to today 6:00 PM, select assignee, and submit
  - **Then:** a row is inserted in `tasks` (`status='todo'`), `task_assignees` is written, a `task_activity` event (`created`) is appended, an initial priority recommendation is computed, and the task appears in the Today bucket immediately.

#### User Story T-02: Time-Bucketed Task List & Status Filters
- **Summary:** View tasks grouped by urgency buckets matching the reference screen
- **Use Case:**
  - **As a** founder starting my workday
  - **I want to** filter tasks via `My Tasks`, `Shared`, `Today`, `Overdue`, `Upcoming`, `Inbox`, and `Completed` chips plus search and status/priority filters
  - **so that** I can immediately focus on what is overdue or due today without clutter
- **Acceptance Criteria:**
  - **Scenario:** Founder switches filter chips and toggles task completion optimistically
  - **Given:** I am on `/tasks` with open tasks across Overdue, Today, and Upcoming buckets
  - **and Given:** each chip displays its inline count (e.g., `My Tasks (5)`)
  - **When:** I tap a task row's 44px circular checkbox
  - **Then:** the task optimistically marks `status='completed'` with `completed_at=now()`, appends a `task_activity` row, updates Dashboard counts via query invalidation, and rolls back with an error toast if the server write fails.

#### User Story T-03: Desktop Kanban Board View
- **Summary:** Manage workflow progression across task statuses on desktop Kanban
- **Use Case:**
  - **As a** founder planning the week on desktop
  - **I want to** toggle between `List` and `Board` views and move task cards across columns (`Inbox`, `To do`, `In progress`, `Blocked / Waiting`, `Completed`)
  - **so that** I can visualize bottlenecks and advance task status cleanly
- **Acceptance Criteria:**
  - **Scenario:** Founder moves a task card to another status column
  - **Given:** I am on `/tasks` at `≥ 1024px` with `Board` view active
  - **When:** I drag or select-move a task card from `To do` to `In progress`
  - **Then:** `tasks.status` updates to `'in_progress'` with explicit `updated_at` and `updated_by`, and a `task_activity` audit row (`status_changed`) is recorded.

#### User Story T-04: Rich Task Detail (Subtasks, Checklists, Dependencies, Comments, Activity)
- **Summary:** Inspect and collaborate on all task context inside a right panel (desktop) or bottom sheet (mobile)
- **Use Case:**
  - **As a** founder executing a multi-step deliverable
  - **I want to** edit description, estimated minutes, assignees, subtasks (`parent_task_id`), checklists (`task_checklists` / `task_checklist_items`), blocking dependencies (`task_dependencies`), comments (`task_comments`), and view audit history (`task_activity`)
  - **so that** all execution context stays attached to one source of truth
- **Acceptance Criteria:**
  - **Scenario:** Founder adds a blocking dependency and checks off a checklist item
  - **Given:** I have a task open in `TaskDetailPanel` (desktop) or `TaskDetailSheet` (mobile)
  - **When:** I add an incomplete dependency task and toggle a checklist item
  - **Then:** the task row displays a `"Blocked by 1 task"` indicator, `task_checklist_items.is_completed` persists with `completed_by`/`completed_at`, and deleting the task performs a confirmed soft delete (`deleted_at = now()`).

#### User Story T-05: Explainable AI Task Prioritization (P0–P4) with Human Override & Escalation
- **Summary:** Evaluate every task with an explainable P0–P4 score stored separately from founder decisions
- **Use Case:**
  - **As a** busy founder juggling multiple clients
  - **I want to** see an AI-recommended priority (`P0 Immediate` → `P4 Someday`), numeric score (0–100), plain-English explanation ("Client commitment · 3h est · due in 5h · blocking deliverable"), escalation badge (`At risk` / `Escalated`), and one-click `Accept` or `Override (with reason)`
  - **so that** critical promises never sit unnoticed while I stay in full control of final priorities
- **Acceptance Criteria:**
  - **Scenario:** Founder overrides an AI P0 recommendation with a reason
  - **Given:** a client-commitment task receives an AI recommendation `P0 (Score 92)` stored separately from `tasks.priority`
  - **and Given:** the AI explanation and confidence level are visible in the detail panel
  - **When:** I click `Override`, choose `Medium`, enter `"Client moved call to Friday"`, and save
  - **Then:** `tasks.priority` updates to `'medium'`, the original AI recommendation remains preserved with `founder_decision='overridden'` and `override_reason`, and a `task_activity` (`priority_overridden`) event is logged; AI never auto-completes or silently reassigns the task.

---

### Epic 1B: Client Management — CRM (`/clients`, `/clients/:id`)
- **Epic Hypothesis:** We believe that a single client directory and relationship hub (contacts, projects, invoices, allocated payments, rates, notes, shared items, status history) will give founders instant context before any client call, eliminating scattered notes.
- **Splitting Patterns Applied:** Pattern 2 (CRUD) · Pattern 4 (Data Variations: contacts, rates in USD/INR, invoices/allocations, status history).
- **DB Tables:** `clients`, `client_contacts`, `client_notes`, `client_rates`, `client_status_history`, `projects`, `invoices`, `payment_allocations`, `payment_records`, `client_shared_items`.

#### User Story C-01: Client Directory Cards, Search & Status Pipeline Chips
- **Summary:** Browse and filter clients matching reference Screen 3
- **Use Case:**
  - **As a** founder preparing for outreach or delivery
  - **I want to** view client cards with dark forest-green monogram tiles, industry/source meta, active project progress bar, status pill, quick `tel:`/`mailto:` actions, debounced search, and status chips (`All`, `Active`, `Pipeline` → DB `prospect`, `Paused`, `Completed`, `Lost`)
  - **so that** I can locate any client and their active delivery status in seconds
- **Acceptance Criteria:**
  - **Scenario:** Founder filters by Pipeline chip and searches by company name
  - **Given:** I am on `/clients` with clients in `active` and `prospect` statuses
  - **When:** I tap the `Pipeline` chip
  - **Then:** only clients with `status = 'prospect'` and `deleted_at IS NULL` are displayed with amber `"Pipeline"` pills, sorted alphabetically, and disabled call/email buttons appear at 50% opacity when phone/email is missing.

#### User Story C-02: Create, Edit, Status-Transition & Soft-Delete Client
- **Summary:** Capture and evolve client lifecycle with immutable status audit history
- **Use Case:**
  - **As a** founder closing a prospect
  - **I want to** create a client with fast-capture defaults (`name` required; `status='prospect'`), transition their status (`prospect → active`), and soft-delete obsolete records
  - **so that** our CRM stays current while preserving all historical projects and invoices
- **Acceptance Criteria:**
  - **Scenario:** Founder transitions a client from Prospect to Active
  - **Given:** I am viewing a `prospect` client's detail page `/clients/:id`
  - **When:** I select `Change Status → Active`
  - **Then:** `clients.status` updates to `'active'` (with `updated_at`), an append-only `client_status_history` row (`old_status='prospect'`, `new_status='active'`, `changed_by=auth.uid()`) is inserted, and the Dashboard active clients count invalidates.

#### User Story C-03: Client 360° Detail Hub (Contacts, Projects, Invoices/Payments, Rates, Notes, Sharing)
- **Summary:** Inspect complete relationship history in a two-pane desktop / stacked mobile view
- **Use Case:**
  - **As a** founder reviewing a client account
  - **I want to** view and add `client_contacts` (`is_primary` badge), `client_rates` (displaying each rate's own currency, e.g., USD/minute — never assuming INR), `client_notes`, linked `projects`, `invoices` with `"Outstanding (invoiced)"` calculation (invoiced minus allocated completed payments), `client_shared_items`, and `client_status_history`
  - **so that** I have full commercial and operational context in one place
- **Acceptance Criteria:**
  - **Scenario:** Founder adds a primary contact and reviews multi-currency rates
  - **Given:** I am on `/clients/:id`
  - **When:** I add a contact marked `is_primary = true` and view the Rates tab containing a `$120 / minute` USD rate
  - **Then:** the primary contact sorts first with a `"Primary"` badge, the rate renders as `USD 120 / minute` (never `₹120`), and `"Outstanding (invoiced)"` is labeled explicitly (never called "revenue" or "balance").

---

### Epic 1C: Financial Management (`/finance`)
- **Epic Hypothesis:** We believe that an audit-safe Finance hub — with unambiguous cash-basis metrics, atomic balance updates, reversal-only corrections, invoices, expenses, founder ledger, and double-entry journal — will give founders 100% trustworthy visibility into income, profit, cash, receivables, and payables.
- **Splitting Patterns Applied:** Pattern 6 (Major Effort: core ledger + atomic balance RPC first) · Pattern 4 (Data Variations: Accounts, Invoices, Expenses, Founder Tx, Journal) · Pattern 3 (Business Rules: reversal-only, never conflate metrics).
- **DB Tables:** `payment_records`, `financial_accounts`, `financial_categories`, `invoices`, `invoice_items`, `payment_allocations`, `company_expenses`, `founder_transactions`, `journal_entries`, `journal_lines`, `editor_payables`, `money_goals`.

#### User Story F-01: Monthly Financial Overview (Income Hero, Area Chart & 2×2 Stat Tiles)
- **Summary:** View unambiguous monthly cash flow and current stock balances matching reference Screen 4
- **Use Case:**
  - **As a** founder checking company financial health
  - **I want to** select a month (Asia/Kolkata boundaries) and see the deep-green `Income received` hero card with daily cumulative area chart, plus four distinct tiles: `Expenses (paid)`, `Profit (received − paid)`, `Cash balance (as of today)`, and `Receivables (open invoices)`, plus Money Goal & Editor Payables summary cards
  - **so that** I never confuse profit with cash balance or unpaid invoices
- **Acceptance Criteria:**
  - **Scenario:** Finance aggregates load cleanly or fail honestly
  - **Given:** I am on `/finance` for the selected month
  - **When:** the SQL aggregate query succeeds (or fails due to network error)
  - **Then:** on success, all figures render from SQL `NUMERIC` strings with `tabular-nums` and Indian lakh formatting (`en-IN`) without JS float math; on error, affected hero/tiles display an explicit Error card with `Retry` and **never** render `₹0`.

#### User Story F-02: Record Transaction with Duplicate Guard & Atomic Account Balance Update
- **Summary:** Record incoming/outgoing/transfer transactions safely into the canonical ledger
- **Use Case:**
  - **As a** founder recording a client payment or operating expense
  - **I want to** submit `AddTransactionSheet` (type, amount > 0, account, date, method, reference, description, status) with a duplicate warning and atomic account balance delta
  - **so that** our cash balances stay synchronized with the ledger without double-counting
- **Acceptance Criteria:**
  - **Scenario:** Founder records a completed client payment
  - **Given:** I open `AddTransactionSheet` and an active `financial_accounts` record exists
  - **and Given:** no identical `(type, amount, date, account)` row exists (or I confirm past the duplicate warning)
  - **When:** I submit `client_payment` for `"12200"` INR with `status='completed'`
  - **Then:** `payment_records` inserts the row and `financial_accounts.current_balance` increments atomically (via `record_payment_transaction` RPC or guarded sequential fallback), and the transaction displays `+ ₹12,200` in green (transfers display neutral with no sign and are excluded from income/expense totals).

#### User Story F-03: Reversal-Only Transaction Correction (Zero Silent Delete)
- **Summary:** Correct historical ledger mistakes via compensating reversal entries
- **Use Case:**
  - **As a** founder who logged an incorrect payment amount
  - **I want to** click `Correct / Reverse Entry` on a transaction detail view and confirm creation of a compensating reversal record
  - **so that** the financial audit trail remains intact and immutable
- **Acceptance Criteria:**
  - **Scenario:** Founder reverses a recorded payment
  - **Given:** I am viewing a completed `payment_records` entry in `TransactionDetail`
  - **When:** I click `Correct entry`, enter a reason `"Wrong amount entered"`, and confirm in `ConfirmDialog`
  - **Then:** no `DELETE` is attempted, the original row remains visible, a linked compensating/reversal record is inserted referencing the original ID, and the account balance applies the inverse delta.

#### User Story F-04: Finance Sub-Tabs (Accounts, Invoices, Expenses, Founder Transactions, Journal)
- **Summary:** Manage accounts, multi-currency client invoices + allocations, categorized expenses with receipts, founder withdrawals/contributions, and double-entry journal posting
- **Use Case:**
  - **As a** founder managing full company accounting
  - **I want to** switch tabs in `/finance` (`Overview & Ledger` · `Accounts` · `Invoices` · `Expenses` · `Founders` · `Journal`) to create/edit accounts, issue invoices with line items and allocate payments, log `company_expenses` with receipt uploads to the private `receipts` bucket (linked by `payment_id`, never double-counted in Expenses tile), track `founder_transactions`, and draft/post balanced `journal_entries`
  - **so that** every financial dimension of Resolvia is traceable in one module
- **Acceptance Criteria:**
  - **Scenario:** Founder posts a balanced double-entry journal entry
  - **Given:** I am on the `Journal` tab with a `draft` entry having ≥2 `journal_lines` where `SUM(debit) == SUM(credit) > 0`
  - **When:** I click `Post Entry` and confirm in `ConfirmDialog`
  - **Then:** `supabase.rpc('post_journal_entry', { entry_id })` runs, status transitions to `'posted'`, and edit/delete controls are permanently locked (matching the DB immutability trigger).

---

### Epic 1D: Project Management (`/projects`, `/projects/:id`)
- **Epic Hypothesis:** We believe that organizing client delivery into Projects with milestones, deliverables (driving the Dashboard progress bar), updates, and status history will make delivery health obvious without administrative overhead.
- **Splitting Patterns Applied:** Pattern 2 (CRUD) · Pattern 4 (Data Variations: milestones, deliverables, updates, members).
- **DB Tables:** `projects`, `project_members`, `project_milestones`, `project_deliverables`, `project_updates`, `project_status_history`.

#### User Story P-01: Projects Directory & Health Overview
- **Summary:** View all projects with client monograms, deliverable progress bars, status/priority pills, and filters
- **Use Case:**
  - **As a** founder overseeing active client work
  - **I want to** filter projects by status (`All`, `Active`, `Planning`, `On hold`, `Completed`, `Cancelled`) and client, seeing delivered/total deliverable progress bars (`8 / 12 deliverables`) and due dates
  - **so that** I can spot at-risk deliveries at a glance
- **Acceptance Criteria:**
  - **Scenario:** Founder creates a new project linked to a client
  - **Given:** I am on `/projects`
  - **When:** I submit `AddProjectModal` with name, client (optional), status `'active'`, priority `'high'`, start/due dates, and assigned founder(s)
  - **Then:** `projects`, `project_members`, and an initial `project_status_history` row are created, and Dashboard's active projects tile & section invalidate.

#### User Story P-02: Project Detail (Milestones, Deliverables, Updates & Status History)
- **Summary:** Track concrete milestones, deliverable approval pipeline, attachment uploads, and narrative updates
- **Use Case:**
  - **As a** founder managing client deliverables
  - **I want to** manage `project_milestones` (`pending → in_progress → completed`), advance `project_deliverables` (`pending → in_progress → review → approved → delivered`) with optional file upload to `{org_id}/deliverables/...` in the private `attachments` bucket, post `project_updates`, and change project status
  - **so that** both founders and the Dashboard progress bar reflect real delivery progress
- **Acceptance Criteria:**
  - **Scenario:** Founder marks a deliverable as delivered
  - **Given:** I am on `/projects/:id` with 3 of 4 deliverables delivered
  - **When:** I change the 4th deliverable's status to `'delivered'`
  - **Then:** `project_deliverables.status` updates to `'delivered'` with `delivered_at=now()`, the project progress bar animates to `4/4 (100%)`, and Dashboard progress cache invalidates.

---

## 5. Wave 2 — Operations & Communication (PRD, Epics & User Stories)

---

### Epic 2A: Shared Inbox (`/inbox`)
- **Epic Hypothesis:** We believe that a fast Shared Inbox with one-click conversion to a Task or Saved Resource will eliminate commitments lost in WhatsApp/email/calls.
- **Splitting Patterns Applied:** Pattern 1 (Workflow Steps: capture → triage → convert).
- **DB Tables:** `inbox_items`, `inbox_conversions`, `tasks`, `resources`.

#### User Story IN-01: Capture & Triage Shared Inbox Items
- **Summary:** Record incoming messages/requests and filter by triage status
- **Use Case:**
  - **As a** founder receiving a client request or useful reference
  - **I want to** log an inbox item (title, content, sender, source type/URL, priority, assigned founder) and filter by `Unprocessed`, `Pending`, `In progress`, `Completed`, `Archived`
  - **so that** nothing incoming is ever lost in personal chats
- **Acceptance Criteria:**
  - **Scenario:** Founder captures an unprocessed inbox item
  - **Given:** I am on `/inbox`
  - **When:** I submit the capture form with title `"Client asked for Q4 reel pricing"` and sender `"BlockEdge"`
  - **Then:** a row is inserted into `inbox_items` with `status='unprocessed'` and appears at the top of the Unprocessed list.

#### User Story IN-02: Convert Inbox Item to Task or Saved Resource
- **Summary:** Turn raw inbox items into tracked Tasks or Resources with full conversion provenance
- **Use Case:**
  - **As a** founder triaging the Shared Inbox
  - **I want to** convert an inbox item into either a `Task` (with due date & priority) or a `Saved Resource` (with URL/category) in one flow
  - **so that** actionable items enter the Tasks/AI-priority queue while references go to Resources without re-typing
- **Acceptance Criteria:**
  - **Scenario:** Founder converts an inbox item into a task
  - **Given:** I am viewing an unprocessed `inbox_items` record
  - **When:** I click `Convert to Task`, confirm title/due date/assignee, and submit
  - **Then:** a new row is created in `tasks`, a provenance row is inserted into `inbox_conversions` (`inbox_item_id`, `task_id`, `converted_by`), the inbox item's status updates to `'completed'`, and the item displays a clickable link to the created task.

---

### Epic 2B: Workflow Management (`/workflows`)
- **Epic Hypothesis:** We believe that strictly separating reusable Workflow Templates (versioned blueprints) from Workflow Runs (live executions) will let founders standardize repeatable operations (client onboarding, video production) without corrupting templates during active work.
- **Splitting Patterns Applied:** Pattern 7 (Simple/Complex: Template Builder vs Active Run Execution).
- **DB Tables:** **Templates:** `workflow_templates`, `workflow_template_versions`, `workflow_stages`, `workflow_stage_tasks` · **Runs:** `workflow_runs`, `workflow_run_stages`, `workflow_run_tasks`, `workflow_run_events`. *(CRITICAL: Never mix template records and run records; run tasks are workflow-local, NOT rows in `public.tasks`.)*

#### User Story WF-01: Manage Versioned Workflow Templates, Stages & Stage Tasks
- **Summary:** Author, version, and publish reusable process templates
- **Use Case:**
  - **As a** founder standardizing client onboarding
  - **I want to** create a `workflow_template`, manage versioned `workflow_template_versions`, define ordered `workflow_stages` and `workflow_stage_tasks` (with `default_priority`), and publish a version
  - **so that** repeatable processes can be instantiated cleanly without mutating past runs
- **Acceptance Criteria:**
  - **Scenario:** Founder creates and publishes v1 of a workflow template
  - **Given:** I am on `/workflows` in the `Templates` tab
  - **When:** I create template `"Client Onboarding"`, add 2 stages with 3 stage tasks, and click `Publish v1`
  - **Then:** `workflow_template_versions.is_published` becomes `true` with `published_at=now()`, `workflow_templates.status` updates to `'active'`, and the published version becomes available to launch runs.

#### User Story WF-02: Launch & Execute Workflow Runs with Event Audit Trail
- **Summary:** Instantiate a run from a published template version and track live stage/task completion
- **Use Case:**
  - **As a** founder running onboarding for a new client
  - **I want to** start a `workflow_run` from a published template version (snapshotting stages into `workflow_run_stages` and tasks into `workflow_run_tasks`), assign owners/due dates, update task statuses (`pending → in_progress → completed/skipped/blocked`), and inspect the `workflow_run_events` timeline
  - **so that** every live execution is tracked independently of the template definition
- **Acceptance Criteria:**
  - **Scenario:** Founder launches a run and completes a run task
  - **Given:** a published template version exists with 2 stages and 3 stage tasks
  - **When:** I click `Start Run`, name it `"Onboarding — BlockEdge"`, and mark the first run task `'completed'`
  - **Then:** `workflow_runs`, `workflow_run_stages`, and `workflow_run_tasks` snapshot the template structure, `workflow_run_events` logs `run_started` and `task_completed`, and the source template tables remain untouched.

---

### Epic 2C: Editor Management (`/editors`)
- **Epic Hypothesis:** We believe that tracking video editors as internal records with payables directly wired to Finance (`payment_records` + `payment_allocations`) will eliminate missed or duplicate editor payouts.
- **Splitting Patterns Applied:** Pattern 2 (CRUD) · Pattern 1 (Workflow Steps: payable creation → payment allocation).
- **DB Tables:** `editors`, `editor_payables`, `projects`, `payment_records`, `payment_allocations`, `financial_accounts`. *(CRITICAL: Editors are internal records ONLY — zero login accounts.)*

#### User Story ED-01: Internal Editor Roster & Status Management
- **Summary:** Maintain internal directory of video editors without creating user logins
- **Use Case:**
  - **As a** founder coordinating video production
  - **I want to** create, search, filter (`active`, `inactive`, `on_leave`, `blacklisted`), and edit editor profiles (name, email, phone, status, rate/performance notes)
  - **so that** both founders know which editors are available and reliable
- **Acceptance Criteria:**
  - **Scenario:** Founder adds an editor to the roster
  - **Given:** I am on `/editors`
  - **When:** I submit `AddEditorModal` with name, phone, email, and rate notes
  - **Then:** a row is inserted in `editors` with `status='active'`, no auth account or invite is created, and the editor appears in the roster with quick `tel:`/`mailto:` actions.

#### User Story ED-02: Editor Payables & Finance-Linked Payout Recording
- **Summary:** Track amounts owed per editor/project and record payouts into the Finance ledger
- **Use Case:**
  - **As a** founder paying an editor for delivered videos
  - **I want to** create an `editor_payables` entry (editor, optional project, description, amount, currency, due date) and click `Record Payout` to create a `payment_records` (`payment_type='editor_payment'`) + `payment_allocations` (`editor_payable_id`) and update payable status (`pending → partially_paid → paid`)
  - **so that** Finance expenses, account balances, and outstanding payables stay 100% reconciled
- **Acceptance Criteria:**
  - **Scenario:** Founder records a partial payout against an editor payable
  - **Given:** an editor has a `pending` payable of `₹15,000`
  - **When:** I click `Record Payout`, enter `₹10,000`, select an active bank/UPI account, and submit
  - **Then:** a `payment_records` (`editor_payment`, `completed`, `10000`) row is created, `payment_allocations` links it to `editor_payable_id`, account balance updates atomically, `editor_payables.status` transitions to `'partially_paid'`, and Finance's `Expenses (paid)` & `Editor payments outstanding` cards invalidate.

---

### Epic 2D: Client Info-Sharing Tracker (`/client-sharing`)
- **Epic Hypothesis:** We believe that tracking every requested/shared deliverable, version, channel, and recipient across clients will prevent communication gaps and missed promises.
- **Splitting Patterns Applied:** Pattern 1 (Workflow Steps: register item → log share event with recipients → update version/status).
- **DB Tables:** `client_shared_items`, `client_share_events`, `client_share_recipients`, `clients`.

#### User Story CS-01: Track Shared Items, Pending Commitments & Share Events
- **Summary:** Log what was requested from or delivered to each client, with version and recipient audit
- **Use Case:**
  - **As a** founder managing client deliverables and samples
  - **I want to** create `client_shared_items` (client, title, information type, version, status `pending|shared|updated|withdrawn`), filter a dedicated `"Pending delivery"` view, and log `client_share_events` (channel e.g. Email/WhatsApp/Drive, version shared, notes, and `client_share_recipients`)
  - **so that** both founders know exactly what version was sent to whom and what is still pending
- **Acceptance Criteria:**
  - **Scenario:** Founder logs a share event for a pending client item
  - **Given:** a `pending` item `"Crypto sample cut"` exists for client BlockEdge
  - **When:** I click `Log Share`, enter channel `"WhatsApp"`, version `"v1.0"`, recipient name/email, and submit
  - **Then:** a `client_share_events` row and `client_share_recipients` row(s) are inserted, `client_shared_items.status` updates to `'shared'` with `current_version='v1.0'`, and the item moves out of `"Pending delivery"`.

---

### Epic 2E: Notifications & Reminders (`/notifications`)
- **Epic Hypothesis:** We believe that an actionable, low-noise notification center with preference controls and automated overdue/escalation alerts will ensure urgent work is seen before deadlines slip.
- **Splitting Patterns Applied:** Pattern 2 (CRUD: read/mark-read/dismiss) · Pattern 3 (Business Rules: preferences + de-duplicated overdue/escalation surfacing).
- **DB Tables:** `notifications`, `notification_preferences` (Migration `0004`).

#### User Story NF-01: Actionable Notifications Feed, Read State & Preferences
- **Summary:** Review, act on, dismiss, and configure notification categories without noise
- **Use Case:**
  - **As a** founder checking the topbar bell badge
  - **I want to** view my notifications (`All` / `Unread`), deep-link directly to the referenced entity (`entity_type`/`entity_id`), mark single or all notifications read, dismiss items, and toggle category preferences in `notification_preferences`
  - **so that** every alert leads directly to action and clears cleanly once handled
- **Acceptance Criteria:**
  - **Scenario:** Founder marks notifications read and updates preferences
  - **Given:** I have 3 unread notifications (`read_at IS NULL`) and the bell shows a red unread dot
  - **When:** I click `Mark all read` on `/notifications` and disable `system_alerts` in Preferences
  - **Then:** `notifications.read_at` is set for my rows, the bell unread dot disappears immediately via query invalidation, and `notification_preferences` upserts `(organization_id, user_id)` with `system_alerts=false`.

#### User Story NF-02: Founder-to-Founder Nudge & Escalation Alert Deduplication
- **Summary:** Trigger actionable alerts on task assignment, overdue escalation, or explicit founder nudge without spam
- **Use Case:**
  - **As a** founder assigning an urgent task or escalating an overdue commitment
  - **I want to** automatically send a notification to the assigned founder (respecting `task_updates`/`due_reminders`) and deduplicate repeated escalation alerts for the same task within 24 hours
  - **so that** critical reminders are never missed and never spammy
- **Acceptance Criteria:**
  - **Scenario:** Escalation check avoids duplicate alerts
  - **Given:** an overdue P0/urgent task already generated an unread escalation notification within the last 24 hours
  - **When:** the escalation check runs again on app session refresh
  - **Then:** no duplicate `notifications` row is inserted for that `(recipient_user_id, entity_id, type)`.

---

## 6. Wave 3 — Knowledge, Assets, Goals & AI (PRD, Epics & User Stories)

---

### Epic 3A: Saved Links & Resources (`/resources`)
- **Splitting Patterns Applied:** Pattern 2 (CRUD) · Pattern 4 (Categories & Collections).
- **DB Tables:** `resources`, `resource_categories`, `resource_category_assignments`, `resource_collections`, `resource_collection_items`.

#### User Story RS-01: Save, Categorize, Collect, Favorite & Archive Resources
- **Summary:** Maintain a searchable shared library of URLs, references, and notes
- **Use Case:**
  - **As a** founder saving research links, client references, or tools
  - **I want to** add resources (title, URL, type, description, notes), assign `resource_categories`, group them into `resource_collections`, toggle `is_favorite`, search by title/URL/notes, and archive old links (`archived_at`)
  - **so that** both founders can retrieve shared references instantly
- **Acceptance Criteria:**
  - **Scenario:** Founder saves a link into a collection and favorites it
  - **Given:** I am on `/resources`
  - **When:** I save a link with URL `"https://example.com/brief"`, assign category `"Production"`, add to collection `"Q4 Research"`, and toggle Favorite
  - **Then:** `resources`, `resource_category_assignments`, and `resource_collection_items` persist the records, and filtering by `Favorites` or `"Q4 Research"` displays the item; external URLs validate `http://` or `https://` only (preventing `javascript:` XSS).

---

### Epic 3B: Voice Note Manager (`/voice-notes`)
- **Splitting Patterns Applied:** Pattern 1 (Workflow Steps: record/upload → listen/mark-listened → convert to task).
- **DB Tables:** `voice_notes`, `voice_note_listeners` + private storage bucket `voice-notes`. *(CRITICAL: NO auto-transcription exists — do NOT render fake transcription buttons or stubbed processing states.)*

#### User Story VN-01: Upload / Record Audio Memo & Secure Playback
- **Summary:** Store and listen to private voice notes with listener tracking
- **Use Case:**
  - **As a** founder on the move
  - **I want to** upload an audio file (or record via browser `MediaRecorder` if supported) to the private `voice-notes` bucket at `{organization_id}/{uuid}.{ext}` (≤25 MB, validated MIME), play it back via short-lived signed URLs, see who has listened (`voice_note_listeners`), and convert the memo into a Task
  - **so that** verbal context is preserved securely and turned into tracked action
- **Acceptance Criteria:**
  - **Scenario:** Founder uploads a voice note and the co-founder listens to it
  - **Given:** I am on `/voice-notes`
  - **When:** I upload a 2 MB `audio/webm` or `audio/mpeg` file with title `"Client call recap"` and play it
  - **Then:** the file uploads to `voice-notes/{org_id}/...`, `voice_notes` inserts with `status='uploaded'`, playback uses `createSignedUrl(path, 3600)`, `voice_note_listeners` records `listened_at`/`completed`, and the UI explicitly states `"Manual notes only — automatic transcription is not enabled"` (never faking transcription).

---

### Epic 3C: Money Goals & Targets (`/money-goals`)
- **Splitting Patterns Applied:** Pattern 2 (CRUD) · Pattern 4 (Contributions + Milestones).
- **DB Tables:** `money_goals`, `money_goal_contributions`, `money_goal_milestones`, `payment_records`.

#### User Story MG-01: Manage Financial Goals, Contributions & Milestones
- **Summary:** Define monetary targets and track verified progress via contributions and milestones
- **Use Case:**
  - **As a** founder tracking Resolvia's revenue and savings goals
  - **I want to** create `money_goals` (`company|founder|savings|revenue|other`, target amount > 0, target date), log `money_goal_contributions` (optionally linking a `payment_records.id`), define `money_goal_milestones`, and see progress bars aligned with the Dashboard & Finance goal cards
  - **so that** both founders see real progress toward financial milestones without conflating goals with raw income
- **Acceptance Criteria:**
  - **Scenario:** Founder records a contribution linked to a completed client payment
  - **Given:** an active goal `"₹25,00,000 by Dec 31"` exists
  - **When:** I add a contribution of `"500000"` INR linked to a `payment_records` row
  - **Then:** `money_goal_contributions` inserts the row, the goal progress updates (`₹5,00,000 / ₹25,00,000 · 20%`), and `dashboardKeys.activeGoal` invalidates.

---

### Epic 3D: Important Details Vault (`/vault`)
- **Splitting Patterns Applied:** Pattern 3 (Business Rules: sensitivity gating + mandatory access logging + versioning + secret hygiene).
- **DB Tables:** `vault_items`, `vault_versions`, `vault_access_logs`. *(CRITICAL: No DELETE policy on `vault_items`; `vault_versions` & `vault_access_logs` are append-only; NEVER log vault content to console; NEVER store raw passwords/API keys as plain notes.)*

#### User Story VT-01: Sensitivity-Gated Operational Vault with Versioning & Access Audit
- **Summary:** Store critical company details (GST, bank details, entity registrations, critical links) with reveal-gating, version history, and access logs
- **Use Case:**
  - **As a** founder accessing sensitive company details
  - **I want to** store operational records tagged `normal`, `confidential`, or `restricted`, require explicit click-to-reveal for `confidential`/`restricted` items, automatically append a `vault_access_logs` entry on every reveal/copy/edit, preserve every edit as an immutable `vault_versions` snapshot, and see a clear guardrail warning against pasting raw passwords or API keys
  - **so that** critical operational facts are accessible yet strictly auditable
- **Acceptance Criteria:**
  - **Scenario:** Founder reveals and updates a restricted vault item
  - **Given:** a `restricted` item `"Company PAN & GST Details"` exists in `vault_items`
  - **When:** I click `Reveal`, then edit the content and save
  - **Then:** content stays masked until reveal, `vault_access_logs` records `action='viewed'` and `action='updated'` with `user_id=auth.uid()`, `vault_versions` appends version `N+1`, and zero delete button is offered (items expire via `expires_at` only).

---

### Epic 3E: Knowledge & SOP Library (`/knowledge`, `/knowledge/:id`)
- **Splitting Patterns Applied:** Pattern 2 (CRUD) · Pattern 4 (Categories, Tags, Versions, Comments).
- **DB Tables:** `knowledge_categories`, `knowledge_documents`, `knowledge_document_versions`, `knowledge_tags`, `knowledge_tag_assignments`, `knowledge_comments`.

#### User Story KN-01: Author, Version, Tag & Search Internal SOPs
- **Summary:** Maintain searchable Markdown SOPs with revision snapshots and founder comments
- **Use Case:**
  - **As a** founder documenting repeatable operating procedures
  - **I want to** create and edit SOP documents in clean Markdown (sanitized safe rendering — zero `dangerouslySetInnerHTML` XSS), organize by `knowledge_categories` and `knowledge_tags`, switch lifecycle `draft → published → archived`, snapshot every edit into `knowledge_document_versions`, and discuss revisions in `knowledge_comments`
  - **so that** institutional knowledge stays searchable, versioned, and actionable
- **Acceptance Criteria:**
  - **Scenario:** Founder updates a published SOP and views version history
  - **Given:** a published SOP `"Video QA Checklist"` exists at version 1
  - **When:** I edit its content and save
  - **Then:** `knowledge_documents` updates with explicit `updated_at`, `knowledge_document_versions` inserts version `2` with `changed_by=auth.uid()`, and clicking `History` shows both versions side-by-side.

---

### Epic 3F: Availability & Team (`/availability`, `/team`)
- **Splitting Patterns Applied:** Pattern 2 (CRUD on own availability) · Pattern 3 (Business Rules: two-founder peer model, org-wide read / own-only write).
- **DB Tables:** `availability_entries` (Migration `0004`), `organizations`, `organization_members`, `profiles`. *(CRITICAL: No invites, no third accounts, no role-admin UI per `BUILD-BRIEF.md` §2.)*

#### User Story AV-01: Shared Founder Availability Calendar & Assignment Awareness
- **Summary:** Record unavailable windows and view co-founder availability before assigning work
- **Use Case:**
  - **As a** founder going offline for travel or deep work
  - **I want to** add `availability_entries` (`available|unavailable`, `starts_at`, `ends_at > starts_at`, `all_day`, `reason`) for myself and view both founders' schedules on a shared weekly/monthly calendar
  - **so that** neither founder assigns urgent deadlines during the other's unavailable window
- **Acceptance Criteria:**
  - **Scenario:** Founder logs an unavailable block and sees co-founder status
  - **Given:** I am on `/availability`
  - **When:** I add an `unavailable` entry from tomorrow 10:00 AM to 4:00 PM with reason `"Client shoot"`
  - **Then:** `availability_entries` persists the entry (enforcing `ends_at > starts_at`), both founders see the block on the shared calendar, edit/delete controls appear ONLY on my own entries (matching RLS), and Tasks displays an unavailability hint when assigning during that window.

#### User Story TM-01: Two-Founder Workspace Team Overview
- **Summary:** View both founders' profiles, live availability badge, and open task/project load
- **Use Case:**
  - **As a** founder reviewing workload balance
  - **I want to** open `/team` and see Rohit Bag and Adarsh Singh Chauhan as peer co-founders with current availability status, open task count, overdue count, and assigned active projects
  - **so that** we balance responsibilities fairly without bloated HR administration
- **Acceptance Criteria:**
  - **Scenario:** Founder opens Team overview
  - **Given:** I am on `/team`
  - **When:** the page loads
  - **Then:** only active `organization_members` (the two founders) render with their profile details, current availability status, and open workload metrics — with zero invite buttons or role-management controls.

---

### Epic 3G: AI Assistant (`/ai-assistant`)
- **Splitting Patterns Applied:** Pattern 7 (Simple/Complex: Read-Only Operational Copilot + Confirmed-Only Draft Actions).
- **DB Tables:** `ai_conversations`, `ai_messages`, `ai_tool_executions`, `ai_feedback`, `ai_usage_logs`, `ai_memory_items`.

#### User Story AI-01: Permission-Aware Read-Only Operational Copilot & Memory
- **Summary:** Summarize tasks, overdue risks, client context, and cash flow with full transparency and zero destructive power
- **Use Case:**
  - **As a** founder needing a fast operational briefing
  - **I want to** start conversations in `/ai-assistant`, ask questions or trigger quick prompts (`"Today's urgent priorities"`, `"Overdue & at-risk commitments"`, `"Client delivery status"`, `"This month's cash flow summary"`, `"Draft a task from notes"`), rate answers (`ai_feedback`), and manage approved workspace context (`ai_memory_items`)
  - **so that** I can synthesize cross-module state quickly without risking unauthorized or destructive mutations
- **Acceptance Criteria:**
  - **Scenario:** Founder requests a summary and confirms a drafted task
  - **Given:** I am on `/ai-assistant`
  - **When:** I ask `"What needs attention today and draft a follow-up task for BlockEdge"`
  - **Then:** the assistant executes strictly read-only RLS-scoped queries (logged in `ai_tool_executions`), persists user/assistant messages in `ai_conversations`/`ai_messages`, displays a reviewable task draft card with an explicit `Confirm & Create Task` button, and NEVER executes any write or destructive DB operation without explicit user click confirmation.

---

### Epic 3H: Settings (`/settings`) & Global ⌘K Search
- **DB Tables:** `profiles`, `organizations`, `notification_preferences` + read-only search across `tasks`, `clients`, `projects`, `resources`, `knowledge_documents`, `vault_items` (titles/categories only — never exposing restricted content in search previews).

#### User Story ST-01: Founder Profile, Workspace Info, Theme & Notification Settings
- **Summary:** Manage personal profile, theme preference, password update, and workspace metadata
- **Use Case:**
  - **As a** founder
  - **I want to** edit my `profiles` (`full_name`, `phone`), switch Light/Dark theme, review organization details (`Resolvia`, `INR`, `Asia/Kolkata`), update my password via `supabase.auth.updateUser`, and toggle notification preferences from `/settings`
  - **so that** my account and preferences stay accurate without developer intervention
- **Acceptance Criteria:**
  - **Scenario:** Founder updates profile display name
  - **Given:** I am on `/settings`
  - **When:** I change `full_name` and save
  - **Then:** `profiles` updates with explicit `updated_at`, `SessionProvider` refreshes the header greeting/monogram immediately, and a success toast appears.

#### User Story SR-01: Global ⌘K Command Palette & Cross-Module Search
- **Summary:** Jump to any record or module instantly via `⌘K` / `Ctrl+K`
- **Use Case:**
  - **As a** founder on desktop or mobile
  - **I want to** press `⌘K` (or tap the enabled Topbar Search pill) and type a query to search Tasks, Clients, Projects, Resources, Knowledge SOPs, Vault titles, and quick navigation actions
  - **so that** I can reach any record in 2 seconds from anywhere in the app
- **Acceptance Criteria:**
  - **Scenario:** Founder searches and jumps to a client via ⌘K
  - **Given:** I am on any signed-in route
  - **When:** I press `Ctrl+K` (or `⌘K`), type `"BlockEdge"`, and press `Enter` on the matching client result
  - **Then:** the command palette closes and navigates to `/clients/:id`; restricted Vault item contents are never shown in search snippets (titles/categories only).

---

## 7. API, Data Layer & Financial Safety Architecture Rules

Grounded directly in `builders-knowledge-map.md` (§2.2, §4.4, §5.1, §5.5, §6.7, §6.8) and `ENGINEERING_MISTAKE_MAP.md`. **Every builder agent MUST follow these rules without exception.**

### 7.1 Service & Hook Boundaries (No Direct Supabase Calls in UI)
- **Strict 3-layer separation:**
  1. `src/schemas/*.schema.ts` — Zod input validation + TypeScript types (mirroring DB `CHECK` constraints via `src/schemas/enums.ts`).
  2. `src/services/*.service.ts` — Pure async functions calling `supabase`, validating inputs with Zod, selecting explicit columns (no `SELECT *` in new services), scoping every query with `.eq('organization_id', organizationId)`, and normalizing errors into friendly `Error` messages (never leaking raw Postgres/SQL internals to users).
  3. `src/features/<module>/hooks/*.ts` — TanStack Query `useQuery` / `useMutation` wrappers using canonical query keys `[module, scope, orgId, params]`.
- **Forbidden:** Calling `supabase.from(...)` inside `.tsx` page/component files.

### 7.2 Query Efficiency & No N+1 Queries
- **Never loop queries per row.** Batch related lookups with `.in('id', ids)` or single SQL RPCs.
- **PostgREST `auth.users` embed gotcha (verified in Dashboard v1.1):** PostgREST cannot embed `profiles` through FKs pointing to `auth.users(id)` (`task_assignees.user_id`, `created_by`, `assigned_to`). Always resolve founder names from `SessionProvider.orgMembers` (already cached — 0 extra queries!) or a single batched `profiles.in('id', uniqueIds)` lookup.
- **Bound all lists:** Default limit (e.g., 50–100 rows) with search/filter or load-more pagination for unbounded tables (`payment_records`, `notifications`, `task_activity`, `ai_messages`).

### 7.3 Financial Safety Invariants (Business-Critical)
1. **String-only NUMERIC money:** Postgres `numeric` columns arrive as strings. **NEVER** use JS floating-point arithmetic (`parseFloat(a) + parseFloat(b)`) to compute totals, balances, profit, receivables, or percentages.
   - All aggregates MUST come from SQL RPCs (`get_month_money_summary`, `get_finance_month_overview`, `get_active_money_goal`) or the exact `BigInt` scaled-integer helpers in `src/lib/api.ts` (`addDecimalStrings`, `subDecimalStrings`, `compareDecimalStrings`, `percentOfDecimalStrings`) solely when a fallback is required.
2. **Never conflate metrics:** Every card/tile uses its exact owner-confirmed label (`Income received`, `Expenses (paid)`, `Profit (received − paid)`, `Cash balance (as of today)`, `Receivables (open invoices)`, `Editor payments outstanding`).
3. **Zero DELETE on financial tables:** RLS denies `DELETE` on all 12 financial/vault tables (`0001_org_rls_policies.sql`). UI MUST NEVER expose Delete buttons on `payment_records`, `invoices`, `editor_payables`, `company_expenses`, `founder_transactions`, `journal_entries`, `financial_accounts`, or `vault_items`. Use compensating reversal entries or `cancelled` status transitions only.
4. **Honest error states:** A failed financial aggregate query MUST render an Error card + Retry — **NEVER** `₹0`.
5. **Multi-currency honesty:** `client_rates` and `invoices` default to `USD`, while `payment_records` and `organizations` default to `INR`. Always render the record's own `currency` — never assume `₹` for non-INR rows, and never sum mixed currencies together without grouping by currency.

### 7.4 `updated_at`, Soft Deletes & Immutable Audit Trails
- **App-managed `updated_at` (Audit F6):** Every `UPDATE` payload on any table with an `updated_at` column MUST include `updated_at: new Date().toISOString()`.
- **Soft deletes:** `tasks` and `clients` use `deleted_at`; `resources` uses `archived_at`. All list queries MUST filter `.is('deleted_at', null)` / `.is('archived_at', null)`. Delete UI actions always open `ConfirmDialog` and write `deleted_at: new Date().toISOString()`.
- **Append-only audit writes owned by services:**
  - Task create/status/priority/override → insert `task_activity`.
  - Client status change → insert `client_status_history`.
  - Project status change → insert `project_status_history`.
  - Workflow run start/stage/task transition → insert `workflow_run_events`.
  - Vault reveal/copy/create/edit → insert `vault_access_logs` + `vault_versions` (on content save).
  - Knowledge doc save → insert `knowledge_document_versions`.

### 7.5 Security & Privacy Guardrails
- Anon key only (`VITE_SUPABASE_ANON_KEY`); zero privileged secrets in frontend code.
- Explicit `organization_id` filter on every query (defense-in-depth alongside RLS).
- Validate external URLs (`resources.url`, `inbox_items.source_url`) to allow `http:` / `https:` protocols only.
- Markdown rendering in Knowledge/SOP and AI Assistant MUST escape HTML / use safe structured React rendering (zero raw `dangerouslySetInnerHTML`).
- Never log `vault_items.content`, passwords, or JWT tokens to `console.*`.
- Storage paths MUST start with `${organizationId}/` (enforced by `is_org_storage_object` in Migration `0003`) and validate MIME type + file size client-side before upload. Retrieval uses short-lived signed URLs (`createSignedUrl`).

### 7.6 Optimistic Updates & Cache Invalidation
- Fast toggles (task completion checkbox, checklist item toggle, resource favorite, notification mark-read) use TanStack Query `onMutate` snapshot → optimistic cache patch → `onError` rollback + error toast → `onSettled` invalidate affected module prefix + `dashboardKeys.all` when Dashboard aggregates are impacted.

### 7.7 Timezone Consistency
- All `"Today"`, `"Overdue"`, `"Upcoming"`, and `"This Month"` boundaries MUST use `Asia/Kolkata` (from `organization.timezone`, reusing the DST-safe helper in `src/hooks/use-dashboard-day.ts`), never browser-local `new Date().toDateString()` hacks.

### 7.8 Graceful Fallback for Optional Unpushed Migration (`0005_ai_priority_and_finance_rpcs.sql`)
Because live Supabase has `0001–0004` applied while `0005` is authored by `db-foundation` in Wave 0:
- `src/lib/api.ts` exposes `normalizeSupabaseError` / missing-schema detection for Postgres codes `42703` (undefined column), `42P01` (undefined table), `42883` (undefined function), and PostgREST `PGRST202`/`PGRST204`.
- **Tasks (`0005`):**
  - If `task_priority_overrides` or `tasks.client_id`/`project_id`/`ai_*` columns are absent on live DB:
    - Tasks CRUD continues using the exact live `tasks` columns without throwing.
    - The deterministic AI Prioritization engine (`src/lib/priority-engine.ts`) computes P0–P4 scores, explanations, and escalation flags live from task fields (`due_at`, `estimated_minutes`, `priority`, `status`, `created_at`, `updated_at`, dependencies, founder availability) and persists overrides into `task_activity` (`event_type='ai_priority_override'`, `old_value`/`new_value` JSONB — which ALREADY exists in live DB!).
    - Once `0005` is applied, `tasks.service.ts` automatically persists AI fields, `client_id`/`project_id`, and `task_priority_overrides` rows with zero UI changes.
- **Finance (`0005`):**
  - If `get_finance_month_overview` is absent: current month falls back to live `get_month_money_summary` RPC + exact `BigInt` decimal helpers (`src/lib/api.ts`) from scoped table reads for non-current months and daily chart points.
  - If `record_payment_with_balance` / `reverse_payment_with_balance` is absent: falls back to guarded service mutation (insert `payment_records`, then update `financial_accounts.current_balance` using `addDecimalStrings`/`subDecimalStrings`, surfacing a clear warning toast if the balance step fails).

### 7.9 Engineering Discipline (Karpathy Guidelines & Anti-Audit-Loop Rules)
- **Think before coding:** Read exact DB table columns from `TABLES.md` before writing any query.
- **Simplicity first:** Minimum clean code that satisfies every acceptance criterion. No speculative abstractions or unused config layers.
- **Surgical ownership:** Each agent edits ONLY its assigned files (see §9).
- **No plausible fake functionality:** Every button, filter, tab, form, and conversion MUST execute real Supabase reads/writes and pass verification.
- **Audit-Fix-Audit Escape Rule:** Exit condition per wave = `npm run typecheck` clean + `npm run build` clean + `npm run test` green + runtime verification of happy/empty/error paths with zero P0/P1 bugs. Never enter endless P2/P3 cosmetic loops.

---

## 8. UI/UX Visual Fidelity Specification

Directly calibrated against `docs/design/references/reference-four-screens.jpeg` and `docs/design/DESIGN-SYSTEM.md`.

### 8.1 Core Visual System (Reference Fidelity)
| Element | Light Mode (Primary Reference) | Dark Mode (Day-One Parity) | Implementation Token |
|---|---|---|---|
| **App Canvas** | `#F6F7F2` warm off-white | `#0F1A13` deep forest charcoal | `bg-background` |
| **Card Surface** | `#FFFFFF`, `radius-md` (16px), borderless + `shadow-card` | `#16241B`, `radius-md` (16px), subtle `border-border` | `bg-card rounded-md shadow-card` |
| **Hero Surface (Finance Income / Primary Anchor)** | `#1D3B2A` → `#142A1E` gradient, `radius-lg` (24px), white text | `#1D3B2A` → `#142A1E` gradient, subtle white/10 ring | `bg-green-900 rounded-lg text-white` |
| **Focus Banner** | Sage mountain/sun gradient `#A9C5A0 → #7EA878`, `radius-lg` | Same calm sage-forest depth | `.sage-banner rounded-lg` |
| **Active Filter Chip & FAB** | `#C9E97E` (`lime-300`) bg + `#1D3B2A` (`green-900`) text/icon (matching Screens 1–3) | `lime-300` FAB (`green-900` glyph); `bg-accent text-accent-foreground` or `lime-300 text-green-900` active chip | `bg-lime-300 text-green-900` |
| **Active Nav Pill** | `#1D3B2A` squircle (`56×36px` mobile / full pill desktop) + white glyph + `shadow-brand` | `#338A4D` (`--primary`) + white glyph | `bg-primary text-primary-foreground shadow-brand` |
| **Client Monograms** | `44–48px` `#1D3B2A` rounded-square (`radius-sm`) + white 700 initials | `#1D3B2A` + subtle border + white 700 initials | `bg-green-900 rounded-sm text-white font-bold` |
| **Tinted Icon Tiles** | `36–40px` `radius-sm` tinted bg (`green-100`, `amber-100`, `teal-100`, `red-100`) + semantic Lucide glyph | Translucent semantic fill + AA-safe light glyph | `<IconTile tint="green|amber|teal|red|neutral" />` |
| **Progress Bars** | `h-2` pill track (`#E5EAE2`) + `green-500 → green-600` fill + right-aligned `X / Y` & `%` | `bg-secondary` track + `.progress-fill` | `<ProgressBar />` |

### 8.2 Strict Iconography & Anti-Emoji Rule
- **Zero decorative emojis in UI chrome.** Never render native OS emojis (`🚀`, `🔥`, `💡`, `🎉`, `📦`, `⚡`, `👋`) inside headings, empty states, pills, tabs, or buttons.
- **Lucide React exclusively** (`lucide-react`), 2px rounded stroke, consistent sizing (`16px` inline meta, `20px` card/tile, `24px` primary nav).
- *Cleanup item (Wave 4 / Dashboard polish):* Remove `🎉` from `src/pages/dashboard.tsx:619` (`"Nothing due today"`).

### 8.3 Typography, Numeric Alignment & Accessibility
- **Font:** Self-hosted `Inter` (`@fontsource/inter`). Sentence case everywhere.
- **Numeric discipline:** All currency, counts, percentages, and table numeric columns MUST apply `tabular-nums`. Currency amounts in rows and tables MUST be **right-aligned** with explicit `+` (green) or `−` (red) signs (`transfer` stays neutral, unsigned).
- **Touch targets:** Every interactive control (checkboxes, chips, icon buttons, rows, tabs) MUST meet `≥ 44×44px` hit area.
- **Responsive rules:**
  - `< 768px`: Single column, bottom tab bar + safe-area padding, FAB on Dashboard/Tasks/Clients/Finance (contextual per screen), `BottomSheet` for forms/details, horizontal scroll chips, **never** horizontal-scrolling tables (cards instead).
  - `768–1023px`: Sidebar appears, 4-across stat tiles, centered readable content.
  - `≥ 1024px`: Sidebar + Topbar + max-width `1200px` two-pane / table / Kanban layouts; centered modals instead of bottom sheets.
- **Four mandatory states on every view/section:** Shape-matched loading skeletons (no spinners for lists), constructive empty states with CTA, section-level error cards with Retry, and clear offline/disabled feedback.

---

## 9. Swarm Execution Partitioning & Non-Overlapping File Ownership

Designed using `agent-orchestration-advisor`: **Hybrid Topology** (Wave 0 sequential foundation → parallel feature waves → verification gate between waves). **Zero two agents ever edit the same file.**

### 9.1 Coordinator-Owned Integration Files (Builders NEVER Edit These)
Only `@coordinator` (or a designated `integrator` agent after each wave finishes) edits:
- `src/App.tsx` (wiring completed module routes in place of `PlaceholderPage`)
- `src/components/layout/topbar.tsx` (enabling ⌘K trigger in Wave 3)
- `src/components/layout/mobile-nav.tsx` (if contextual FAB paths expand)
- `src/pages/dashboard.tsx` (Wave 4 polish: deep-link query params + emoji removal)

### 9.2 Wave 0 — Foundation (`db-foundation`) & Shell Polish (`shell-polish`)

| Agent Roster Name | Scope Owned | Exclusive File Paths |
|---|---|---|
| `db-foundation` *(active, #3)* | Full DB types, enums, API layer, AI priority engine, shared common UI, Migration `0005`, unit tests | `src/types/database.types.ts`, `src/schemas/enums.ts`, `src/lib/api.ts`, `src/lib/priority-engine.ts`, `src/lib/__tests__/*.test.ts`, `src/components/common/*`, `supabase/migrations/0005_ai_priority_and_finance_rpcs.sql` |
| `shell-polish` *(or `@coordinator`)* | Verifier #5 P0/P1 fixes (SessionProvider, DropdownMenu `onSelect`, FAB 56px, midnight fix, Auth `try/catch`, Dashboard visual fidelity + ErrorBoundary + ToastProvider mount) | `src/main.tsx`, `src/hooks/use-session.ts`, `src/providers/session-provider.tsx`, `src/components/ui/dropdown-menu.tsx`, `src/components/ui/button.tsx`, `src/components/layout/*`, `src/pages/auth.tsx`, `src/pages/dashboard.tsx`, `src/hooks/use-dashboard-*.ts`, `src/index.css` |

### 9.3 Wave 1 — 4 Parallel Builders (Zero Overlap)

| Agent Roster Name | Module Owned | Exclusive File Paths |
|---|---|---|
| `tasks-builder` | Tasks + AI Prioritization UI (consuming `src/lib/priority-engine.ts`) | `src/schemas/tasks.schema.ts`, `src/services/tasks.service.ts`, `src/features/tasks/**` (`hooks/`, `components/`, `pages/tasks-page.tsx`, `__tests__/`) |
| `clients-builder` | Clients CRM (Directory + Detail Hub) | `src/schemas/clients.schema.ts`, `src/services/clients.service.ts`, `src/features/clients/**` (`hooks/`, `components/`, `pages/clients-page.tsx`, `pages/client-detail-page.tsx`, `__tests__/`) |
| `finance-builder` | Finance (Hero, Chart, Tiles, Ledger, Reversals, Accounts, Invoices, Expenses, Founders, Journal) | `src/schemas/finance.schema.ts`, `src/services/finance.service.ts`, `src/features/finance/**` (`hooks/`, `components/`, `pages/finance-page.tsx`, `__tests__/`) |
| `projects-builder` | Projects (List + Detail, Milestones, Deliverables, Updates, History) | `src/schemas/projects.schema.ts`, `src/services/projects.service.ts`, `src/features/projects/**` (`hooks/`, `components/`, `pages/projects-page.tsx`, `pages/project-detail-page.tsx`, `__tests__/`) |

*Handoff Contract after Wave 1:* Each builder exports its page component(s) cleanly and passes `tsc --noEmit` + Vitest on its own tests. `@coordinator` wires `/tasks`, `/tasks/:id`, `/clients`, `/clients/:id`, `/finance`, `/projects`, `/projects/:id` in `src/App.tsx`, then runs **Gate 1**.

### 9.4 Wave 2 — 5 Parallel Builders (Zero Overlap)

| Agent Roster Name | Module Owned | Exclusive File Paths |
|---|---|---|
| `inbox-builder` | Shared Inbox + Convert to Task/Resource | `src/schemas/inbox.schema.ts`, `src/services/inbox.service.ts`, `src/features/inbox/**` |
| `workflows-builder` | Workflows (Templates/Versions vs Runs/Events) | `src/schemas/workflows.schema.ts`, `src/services/workflows.service.ts`, `src/features/workflows/**` |
| `editors-builder` | Editors Roster + Payables (Finance-linked) | `src/schemas/editors.schema.ts`, `src/services/editors.service.ts`, `src/features/editors/**` |
| `sharing-builder` | Client Info-Sharing Tracker | `src/schemas/client-sharing.schema.ts`, `src/services/client-sharing.service.ts`, `src/features/client-sharing/**` |
| `notifications-builder` | Notifications & Reminders + Preferences + Escalation Sync | `src/schemas/notifications.schema.ts`, `src/services/notifications.service.ts`, `src/features/notifications/**` |

*Cross-module reuse rule (read-only imports):* `inbox-builder` may import `tasks.service.ts` (read-only, never edit); `editors-builder` may import `finance.service.ts` (read-only, never edit); `sharing-builder` may import `clients.service.ts` (read-only, never edit). `@coordinator` wires routes in `src/App.tsx`, then runs **Gate 2**.

### 9.5 Wave 3 — 5 Parallel Builders (Zero Overlap)

| Agent Roster Name | Module Owned | Exclusive File Paths |
|---|---|---|
| `resources-builder` | Saved Links & Resources | `src/schemas/resources.schema.ts`, `src/services/resources.service.ts`, `src/features/resources/**` |
| `voice-notes-builder` | Voice Notes (Private bucket upload/playback + convert to task) | `src/schemas/voice-notes.schema.ts`, `src/services/voice-notes.service.ts`, `src/features/voice-notes/**` |
| `goals-builder` | Money Goals & Targets | `src/schemas/money-goals.schema.ts`, `src/services/money-goals.service.ts`, `src/features/money-goals/**` |
| `vault-knowledge-builder` | Important Details Vault + Knowledge & SOP Library | `src/schemas/vault.schema.ts`, `src/services/vault.service.ts`, `src/features/vault/**`, `src/schemas/knowledge.schema.ts`, `src/services/knowledge.service.ts`, `src/features/knowledge/**` |
| `ops-ai-settings-builder` | Team + Availability + AI Assistant + Settings + Global ⌘K Palette | `src/schemas/availability.schema.ts`, `src/services/availability.service.ts`, `src/features/availability/**`, `src/features/team/**`, `src/schemas/assistant.schema.ts`, `src/services/assistant.service.ts`, `src/features/assistant/**`, `src/features/settings/**`, `src/features/search/**` |

*Handoff Contract after Wave 3:* `@coordinator` wires all remaining routes in `src/App.tsx`, mounts `<CommandPalette />` inside `AppShell` and enables the ⌘K button in `topbar.tsx`, removes `PlaceholderPage` from active routes, and runs **Gate 3**.

### 9.6 Dedicated Verifier (`verifier` — active, #4/#5)
- Runs after each Wave Gate (read-only audit + test execution — reports findings with `file:line` + reproduced evidence; authors fix).
- Checks: `npm run typecheck`, `npm run build`, `npm run test`, static scan for forbidden patterns (`SELECT *`, `dangerouslySetInnerHTML`, `parseFloat` money math, `delete()` on financial/vault tables, decorative emojis in UI chrome, raw `supabase.from` inside `.tsx`), and desktop (1280px) + mobile (375px) light/dark layout check.

---

## 10. Release Readiness & Verification Protocol

Following the `release-readiness` skill, risk level is right-sized to blast radius and reversibility:
- **Level 2 (Standard):** UI modules (Tasks, Clients, Projects, Inbox, Workflows, Editors, Sharing, Resources, Voice Notes, Goals, Knowledge, Team, Availability, Settings, ⌘K).
- **Level 3 (Heavy):** Financial Management, Vault, Auth/RLS boundaries, and additive SQL Migrations (`0005`, `0006`).

### 10.1 Pre-Agreed Go / Hold Criteria (Agreed BEFORE Checking Status)

**MUST-PASS (Any failure = HOLD):**
1. `npm run typecheck` exits `0` with strict TypeScript and zero unsafe `any` leaks.
2. `npm run build` (`tsc -b && vite build`) exits `0` with clean bundle output.
3. `npm run test` (Vitest) passes 100% — specifically covering:
   - AI priority scoring (P0–P4), deadline-risk/waiting-time escalation thresholds, and human override preservation (`BUILD-BRIEF.md` §8.14).
   - Exact `BigInt` decimal helper & INR/multi-currency formatting (zero float drift).
   - Financial reversal guard (no DELETE calls) and Zod schema boundary validation.
4. Zero `PlaceholderPage` routes remain among the 18 modules + Settings.
5. Zero decorative emojis in UI chrome; light & dark mode both render with WCAG AA contrast.
6. All 4 states (Loading skeleton, Empty, Error + Retry, Success) exist on every module; failed Finance aggregates NEVER render `₹0`.
7. Access & security checks: anon key only, zero secrets logged, private storage paths prefixed with `{org_id}/`, Voice Notes never fakes transcription, AI Assistant never executes destructive writes without explicit confirmation, Vault never exposes restricted content without reveal + `vault_access_logs` write.

**WATCH-ONLY (Does not block Go, tracked for Wave 4 polish):**
- Fine-tuning chart tick spacing on ultra-narrow viewports (`320px`).
- Adding optional `pg_stat_statements`-driven indexes (Migration `0007`, deferred until real founder data volume exists per `docs/IMPLEMENTATION-CHECKLIST.md`).

### 10.2 The Seven Release Checks (Target State Before Ship)
1. **What changes (and what does not):** All 17 remaining modules + AI Prioritization + ⌘K + Settings replace `PlaceholderPage`. Existing `0001–0004` migrations, RLS policies, and `private.founder_allowlist` are **untouched**.
2. **Testing:** Automated Vitest suite (unit + service + component tests) + manual browser walkthrough across 375px mobile and 1280px desktop in both light and dark modes.
3. **Rollout:** Staged by Wave (Wave 0 → Wave 1 → Wave 2 → Wave 3 → Wave 4). Each wave is independently shippable and verified before starting the next.
4. **Monitoring:** Console error audit (zero unhandled promise rejections), React ErrorBoundary fallback, and Supabase Logs/Advisors check (`0 rls_enabled_no_policy` findings) watched by founders during first 48h of daily operations.
5. **Rollback Plan (Concrete & Tested):**
   - *Frontend:* `git revert` of wave commit(s) restores prior working build in < 2 minutes.
   - *Database (`0005`):* Migration `0005_ai_priority_and_finance_rpcs.sql` is strictly additive (`IF NOT EXISTS` columns/table/functions). Dropping the new table/columns/functions cleanly reverts without touching any existing table or data. Frontend graceful fallback ensures zero downtime even if the migration is rolled back first.
6. **Support & Founder Handoff:** Update `docs/IMPLEMENTATION-CHECKLIST.md` and `docs/design/pages/*.md` per wave; provide founders a concise operational checklist (including the manual Supabase Dashboard step to disable public signups after both founders register).
7. **Dependencies & Timing:** Apply `0005` only after explicit verification via Supabase MCP (or rely on graceful fallback until applied). Never push schema changes mid-billing or without backup verification.
