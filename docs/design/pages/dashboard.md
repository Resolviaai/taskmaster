# Page Spec — Dashboard (Home)

Status: v1.0 (documentation-only; nothing implemented). Visual language: `docs/design/DESIGN-SYSTEM.md`.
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
4. **Today** section — tasks due today **plus an overdue strip above it** (product requirement; the
   overdue strip is *not* in the reference — flagged as [proposed] addition).
5. **Upcoming** (next 7 days) — compact deadline list [below the reference fold; proposed order].
6. **Active projects** — top 3 by priority with progress.
7. **Recent transactions** — last 5 records (read-only).
8. **Money goal** — the active goal's progress card.
9. **FAB** (quick add) + **bottom nav** (Home active).

Order follows the reference for everything above the fold (1–4); items 5–8 extend the scroll and may
be reordered after real usage.

## 3. Layout structure

- **Mobile (< 768px)** — single column, 20px gutters, 12px card gaps, sections 24px apart. Stat tiles
  2×2. Lists are stacked rows in white cards. FAB bottom-right above the nav bar.
- **Tablet (768–1023px)** — content column max 720px centered; stat tiles may go 4-across at ≥ 768.
- **Desktop (≥ 1024px)** — bottom nav replaced by the sidebar (`DESIGN-SYSTEM.md` §9); content max
  1200px on a 12-col grid: left main column (focus banner, Today, Upcoming, Active projects) and a
  right rail (stat tiles 4-across on top, Recent transactions, Money goal).

## 4. Components

| Component | Spec |
|---|---|
| `AppHeader` (variant A) | Circular hamburger opens the module drawer (More-sheet content in a left drawer on desktop it is always visible instead). Bell shows an unread dot (`notifications.read_at IS NULL` count > 0); tap → Notifications. Avatar → profile menu. Greeting: time-aware, first name from `profiles.full_name`. |
| `FocusBanner` (HeroCard) | `radius-lg` sage gradient + illustration, white text, trailing circular light button. Content: highest-urgency actionable item (see §9 open question for the exact selection rule). Whole banner navigates to the target (task/project/goal). |
| `StatTile` ×4 | Icon tile (36px, tinted: brand-100 green, amber, teal, green) + `metric` number (`tabular-nums`) + muted label. Whole tile navigates: Tasks · Projects · Clients · Finance. Income tile label must be explicit: **"Income received (month)"** — never bare "Income". |
| `OverdueStrip` [proposed] | Slim red-tinted bar: "3 tasks overdue" + chevron; links to Tasks pre-filtered to Overdue. |
| `TaskRow` | Circle checkbox · title (`body` 600) · meta line: calendar icon + relative date ("Today 6:00 PM", "Nov 13") · trailing `PriorityPill`. Checkbox toggles completion (see §5). Tap → task detail. |
| `ProjectRow` | Client monogram or project icon tile · project name · `StatusBadge` · `ProgressBar` with right-aligned caption "8/12 deliverables" (§ caption, `tabular-nums`). |
| `TransactionRow` | Tinted icon tile by type (§8) · label (`description`, else type label) · date caption · signed `Amount` (`+ ₹…` green / `− ₹…` red; transfers shown neutral, no sign). |
| `GoalCard` | Target icon tile · goal title · `ProgressBar` + caption "₹X of ₹Y" · tap → Money Goals. |
| `FAB` / `BottomNav` | Per `DESIGN-SYSTEM.md` §7/§8.5. FAB opens `QuickAddSheet`. |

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
| Focus banner | tasks/goals | selection rule TBD (§9) |
| Tasks tile | `tasks` | `count(*) where status not in ('completed','cancelled')` |
| Projects tile | `projects` | `count(*) where status = 'active'` |
| Clients tile | `clients` | `count(*) where status = 'active'` |
| Income tile | `payment_records` | `sum(amount) where payment_type in ('client_payment','company_income') and status = 'completed' and payment_date in month` — label "Income received (month)"; **cash basis, not revenue/profit** |
| Overdue / Today / Upcoming rows | `tasks` + `task_assignees` (join `profiles` for assignee names) | `status not in ('completed','cancelled')`; overdue: `due_at < start_of_today`; today: `due_at::date = today`; upcoming: `due_at within 7 days`; order `sort_order, due_at`; limit ~5 per section |
| Active projects | `projects` + `project_deliverables` | `status = 'active'` (or top 3 by priority); progress = delivered/total deliverables (`status = 'delivered'` vs total); fallback to milestones if a project has no deliverables |
| Recent transactions | `payment_records` | last 5 by `payment_date desc, created_at desc`; income types (+), `company_expense`/`editor_payment` (−), `transfer`/`founder_transaction`/`other` neutral; **pending** rows shown with a "Pending" badge and excluded from nothing here (list ≠ totals) |
| Money goal | `money_goals` + `money_goal_contributions` | active goal (top 1); progress = `sum(contributions.amount) / target_amount` |

**Known limitation (documented, not a bug):** task rows cannot show "Client: BlockEdge"-style context —
`tasks` has no client/project link column yet (audit finding F5, deferred additive migration). Until it
ships, rows show task-type/due/assignee only. See `pages/tasks.md` §9.

## 9. Open questions (owner)

1. **Focus banner selection rule** — proposed: (a) if overdue tasks exist → "N tasks overdue", else
   (b) the next due task today/urgent, else (c) the active money goal, else a calm default
   ("All clear — plan your day"). Confirm.
2. **Overdue strip placement** (§2.4) — accept as a visible strip, or fold overdue into the Today list
   with red dates only?
3. **Income tile** — confirm the "Income received (month)" definition (completed client_payment +
   company_income in the month, cash basis). Transfers and founder transactions excluded.
4. **Section order below the fold** (§2 items 5–8) — confirm after first real usage.
