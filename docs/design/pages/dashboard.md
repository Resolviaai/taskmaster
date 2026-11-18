# Page Spec — Dashboard (Home)

Status: **v1.2 — implemented & verified (2026-11-18)**. Code: `src/pages/dashboard.tsx` +
`src/hooks/use-dashboard-*.ts` (8 hooks) + live co-founder mascot notifications in `AppShell`; implementation decisions recorded in §10. Visual
language: `docs/design/DESIGN-SYSTEM.md`.
Reference: `docs/design/references/README.md` (Screen 1). Route: `/` — the **Home** tab.

---

## 1. Purpose

The single glance that answers "what needs my attention right now, and is the business OK?".
Per PRODUCT-SPEC §2.A it prioritizes **actionable information over vanity statistics**: today's and
overdue tasks, upcoming deadlines, active projects and their progress, latest financial movement, and
unread notifications. Every element is an entry point into the module that owns it.

## 2. Information hierarchy (top → bottom, mobile)

1. **Header** — hamburger (module drawer) · greeting + one-line subtitle · bell (unread dot) · avatar.
2. **Today's Focus** hero banner — the one thing to act on first (sage gradient + illustration).
3. **Stat tiles** 2×2 — open Tasks · active Projects · active Clients · Income received (this month).
4. **Today** section — tasks due today **plus an overdue strip above it** (owner-confirmed
   2026-11-16; not in the reference but product-required).
5. **Upcoming** (next 7 days) — compact deadline list [below the reference fold; proposed order].
6. **Active projects** — top 3 by priority with progress.
7. **Recent transactions** — last 5 records (read-only).
8. **Money goal** — the active goal's progress card.
9. **FAB** (quick add) + **bottom nav** (Home active).

Order follows the reference for everything above the fold (1–4); items 5–8 extend the scroll and may
be reordered after real usage. **Shipped v1.1 exactly in this order** (mobile: banner → tiles →
Today+strip → Upcoming → Projects → Transactions → Goal); revisit only after real usage.

## 3. Layout structure

- **Mobile (< 768px)** — single column, 20px gutters, 12px card gaps, sections 24px apart. Stat tiles
  2×2. Lists are stacked rows in white cards. FAB bottom-right above the nav bar.
- **Tablet (768–1023px)** — content column max 720px centered; stat tiles go 4-across at ≥ 768 (the
  shell's max-w-1200 column beside the ≥768 sidebar lands the content near this width naturally —
  no page-level constraint added).
- **Desktop (≥ 1024px)** — bottom nav replaced by the sidebar (`DESIGN-SYSTEM.md` §9); content max
  1200px on a 12-col grid. **Shipped v1.1 shape** (corrects the v1.0 draft — v1.0's auto-placement
  left an empty hole beside the banner):
  1. **Row 1** — stat tiles, full-width 4-across.
  2. **Left main column (cols 1–7, xl 1–8)** — Focus banner (row 2), then Today · Upcoming ·
     Active projects (row 3).
  3. **Right rail (cols 8–12, xl 9–12, spanning rows 2–3)** — Recent transactions, Money goal.

  Placement uses explicit `col-start`/`row-start` utilities: auto-placement cannot fit the span-7
  main column beside the span-7 banner and would leave a hole next to it. Mobile order (banner
  before tiles) is preserved via flex `order-*` below `lg`.

## 4. Components

| Component | Spec |
|---|---|
| `AppHeader` (variant A) | Circular hamburger opens the module drawer (More-sheet content in a left drawer on desktop it is always visible instead). Bell shows an unread dot (`notifications.read_at IS NULL` count > 0); tap → Notifications. Avatar → profile menu. Greeting: time-aware, first name from `profiles.full_name`. |
| `FocusBanner` (HeroCard) | `radius-lg` sage gradient + illustration, white text, trailing circular light button. Content: highest-urgency actionable item (see §9 open question for the exact selection rule). Whole banner navigates to the target (task/project/goal). |
| `StatTile` ×4 | Icon tile (36px, tinted: green-100 green, amber, teal, green) + `metric` number (`tabular-nums`) + muted label. Whole tile navigates: Tasks · Projects · Clients · Finance. Income tile label must be explicit: **"Income received (month)"** — never bare "Income". |
| `OverdueStrip` (confirmed) | Slim red-tinted bar: "3 tasks overdue" + chevron; links to Tasks pre-filtered to Overdue. |
| `TaskRow` | Circle checkbox · title (`body` 600) · meta line: calendar icon + relative date ("Today 6:00 PM", "Nov 13") · trailing `PriorityPill`. Checkbox toggles completion (see §5). Tap → task detail. |
| `ProjectRow` | Client monogram or project icon tile · project name · `StatusBadge` · `ProgressBar` with caption "X/Y deliverables" (`tabular-nums`). **Shipped v1.1**: progress = delivered/total `project_deliverables` — integer counts from SQL rows used purely as a display ratio (never money math); a project with no deliverables renders **no bar**; the milestone fallback is not implemented (no backing table exists yet). |
| `TransactionRow` | Tinted icon tile by type (§8) · label (`description`, else type label) · date caption · signed `Amount` (`+ ₹…` green / `− ₹…` red; transfers shown neutral, no sign). |
| `GoalCard` | Target icon tile · goal title · `ProgressBar` + caption "₹X of ₹Y" · tap → Money Goals. |
| `FAB` / `BottomNav` | Per `DESIGN-SYSTEM.md` §7/§9. FAB opens `QuickAddSheet`. |

## 5. Interactions

- **Pull to refresh / refetch on window focus** (TanStack Query default): sections refetch independently.
- **Checkbox on TaskRow** → optimistic toggle `status ⇄ completed` + `completed_at`; rollback + error
  toast on failure; invalidates `tasks` and Dashboard counts.
- **Tile/banner/row taps** navigate to the owning module (Tasks, Projects, Clients, Finance, Money Goals).
- **"View All"** (Today) → Tasks pre-filtered to Today.
- **FAB** → `QuickAddSheet` (quick task capture; default status `todo`, priority `medium`).
- **Bell** → notifications list; badge clears when all read (count query invalidation).
- No destructive actions anywhere on the Dashboard.

## 6. Responsive behavior

| Breakpoint | Behavior |
|---|---|
| < 768 | Exactly the reference: bottom nav + FAB, 2×2 tiles, stacked sections, chips not needed here |
| 768–1023 | Centered 720px column; tiles 4-across ≥ 768; bottom nav persists |
| ≥ 1024 | Sidebar + topbar (no bottom nav, no FAB — "Quick add" lives in the sidebar foot); two-pane grid; tiles row on top |

Touch targets ≥ 44×44 at all sizes; safe-area inset under the bottom nav.

## 7. Loading / empty / error states

Every section loads **independently** — one failing query never blanks the page.

| State | Pattern |
|---|---|
| Loading | Skeletons matching final shapes per section: banner block, 2×2 tile grid, 3 task rows, 3 project rows, 3 transaction rows, goal card. No spinners inside cards. |
| Empty — tasks today | Positive empty state: "Nothing due today 🎉" + "Plan your day" secondary action (FAB). |
| Empty — projects / transactions / goal | Per-scope message + primary CTA ("No active projects yet" → Projects; "No transactions yet" → Finance; "No active goal — set one" → Money Goals). |
| Empty — whole workspace (fresh org, 0 rows everywhere) | Onboarding-flavored empty state suggesting the first actions (add a client, capture a task) — since the founders start from an empty DB. |
| Error (content section) | Section-level error card + Retry. |
| **Error (financial figures)** | The income tile and transaction rows render an **error state, never ₹0** — a failed aggregate must not be displayable as a real balance (financial-safety rule). |
| Offline | Error pattern + "You're offline" note; FAB/write actions disabled with an explanation. |

## 8. Data requirements

All queries are organization-scoped (RLS enforces; still pass `organization_id` explicitly) and
respect soft deletes (`deleted_at IS NULL`). "Today"/"this month" boundaries are computed in the org
timezone (**Asia/Kolkata**). Amounts are `numeric` → strings; all aggregates computed **in SQL**
(service layer / RPC), never float math in JS.

| Widget | Source | Query shape |
|---|---|---|
| Greeting | `profiles.full_name` (auth user's row) | single row |
| Bell badge | `notifications` | `count(*) where recipient_user_id = auth.uid() and read_at is null` (partial index exists) |
| Focus banner | tasks/goals | resolved rule (§9): overdue count → top task due today → active money goal → calm default |
| Tasks tile | `tasks` | `count(*) where status not in ('completed','cancelled')` |
| Projects tile | `projects` | `count(*) where status = 'active'` |
| Clients tile | `clients` | `count(*) where status = 'active'` |
| Income tile | `payment_records` | `sum(amount) where payment_type in ('client_payment','company_income') and status = 'completed' and payment_date in month` — label "Income received (month)"; **cash basis, not revenue/profit**. Shipped v1.1 via the `get_month_money_summary(org)` SQL RPC (org-local month) |
| Overdue / Today / Upcoming rows | `tasks` + `task_assignees` (assignee names via a second `profiles`-by-id lookup — no embed exists through `task_assignees.user_id`) | `status not in ('completed','cancelled')`, `deleted_at is null`; overdue: `due_at < start_of_today`; today: `[today 00:00, tomorrow 00:00)`; upcoming: `[tomorrow 00:00, +7d)` — all org-local (Asia/Kolkata); Today ordered `sort_order, due_at`, Upcoming by `due_at`; **5 rows each**, window count from a separate `count:'exact'` query |
| Active projects | `projects`, `clients`, `project_deliverables` | org-scoped fetch of `status = 'active'` (limit 30), **top 3 ranked client-side** (PostgREST cannot order the text `priority` semantically); client names via a separate `.in('id', …)` lookup (no embeds); progress via a `project_deliverables` count query keyed by the exact project ids (see §4 `ProjectRow`) |
| Recent transactions | `payment_records` | last **5** by `payment_date desc, created_at desc`; income types (+), `company_expense`/`editor_payment` (−), `transfer`/`founder_transaction`/`other` neutral; **pending/failed/refunded rows render with a status badge and are NOT excluded** (list ≠ totals, financial-safety rule) |
| Money goal | `money_goals` + `money_goal_contributions` | active goal (earliest target date), via the `get_active_money_goal(org)` SQL RPC; `progress_percent` computed in SQL, rendered as-is (bar width + % text), never recomputed in JS |

**Known limitation (documented, not a bug):** task rows cannot show "Client: BlockEdge"-style context —
`tasks` has no client/project link column yet (audit finding F5, deferred additive migration). Until it
ships, rows show task-type/due/assignee only. See `pages/tasks.md` §9.

## 9. Decisions & remaining questions

Resolved 2026-11-16:

- **Overdue strip** — confirmed as a visible strip (§2.4).
- **Income tile** — confirmed: completed `client_payment` + `company_income` in the month, cash
  basis; transfers and founder transactions excluded.

Resolved at implementation (2026-11-17):

3. **Focus banner selection rule** — shipped exactly as proposed: (a) overdue tasks exist →
   "N tasks overdue", else (b) the top task due today (Today's first row by `sort_order, due_at`;
   subtitle "Due today [at HH:MM]"), else (c) the active money goal ("₹X of ₹Y raised"), else
   (d) calm default "All clear — plan your day". Loading/error states only surface when the rule
   actually reaches that source (an error in today's tasks fails the banner; a goal error only
   matters when no tasks qualify).
4. **Section order below the fold** (§2 items 5–8) — shipped in the order §2 lists; revisit after
   first real usage.

No further open questions for this page.

## 10. Implementation notes (v1.1 — shipped 2026-11-17)

Code: `src/pages/dashboard.tsx` (page + all section components) and eight data hooks,
`src/hooks/use-dashboard-{day,money,goal,notifications,projects,shared,stats,tasks}.ts`.
Query keys live in `use-dashboard-shared.ts` (`dashboardKeys`, module prefix `['dashboard', …]`,
30 s staleTime); every section is an independent react-query consumer — one failing query never
blanks the page.

- **Money** — month income via the `get_month_money_summary(org)` SQL RPC (org-local month,
  completed `payment_records` only); goal via `get_active_money_goal(org)` with `progress_percent`
  computed in SQL. NUMERIC arrives as strings and is only ever rendered (`formatInr`) — never
  summed, differenced or percentaged in JS. A failed money read renders the section error state,
  **never ₹0**; a successful `"0"` is a legitimate ₹0 on a fresh workspace.
- **Stat tiles** — four independent `head: true, count: 'exact'` queries (integers only; money
  never travels this path).
- **Day boundaries** — computed in the org timezone (Asia/Kolkata) with a DST-safe two-pass offset
  refinement (`use-dashboard-day.ts`). overdue = `due_at < start of today`; today =
  `[today 00:00, tomorrow 00:00)`; upcoming = `[tomorrow 00:00, today+7d 00:00)`. Boundaries are
  part of the query keys, so data rolls over at org midnight even inside the staleTime window.
- **Tasks sections** — exact window count from a `count:'exact'` query; 5 rows fetched separately
  and merged with assignees: `task_assignees` fetched org-wide, then a second data-dependent
  `profiles` lookup by id (PostgREST cannot embed through `task_assignees.user_id → auth.users`).
  A profiles failure degrades rows to no-name (logged); a tasks/assignees failure fails the section
  with Retry.
- **Completion checkbox** — optimistic `status ⇄ completed` + `completed_at` on Today's rows with
  rollback + a section-inline error ("Couldn't mark the task complete…") on failure — no toast
  library exists yet; the page does not silently swallow a failed toggle. `onSettled` invalidates
  the whole `dashboardKeys.all` prefix. (Spec §5 said "error toast" — inline error is the v1.1
  substitution until a toast system ships.)
- **Workspace-fresh onboarding card** — rendered above Today only when every section is
  simultaneously `isSuccess` and empty; loading or any error never shows it.
- **Overdue strip** — page-level count query; rendered above Today only when count > 0; links to
  Tasks. Today's "View all" links to `/tasks` (Tasks has no filter param to pre-select "Today" yet —
  add it when Tasks filter chips ship).
- **Bell dot** — head-count of `notifications` where `read_at is null` (per-recipient RLS + explicit
  org scope); a failure just means no dot, never a broken header.
- **Known limitation (audit F5)** — `tasks` has no client/project link columns yet; rows show
  type/due/assignee only (see `pages/tasks.md` §9).
