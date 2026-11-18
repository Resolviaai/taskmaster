# Page Spec — Tasks

Status: **v1.2 — implemented & verified (2026-11-18)**. Code: `src/pages/tasks.tsx`, `src/pages/task-detail.tsx`, `src/features/tasks/*`, `src/services/tasks.service.ts`, `src/lib/priority-engine.ts` (List + Kanban views, AI P0–P4 scoring, override audit, escalation, checklists, dependencies, comments, activity). Visual language: `docs/design/DESIGN-SYSTEM.md`.
Reference: `docs/design/references/README.md` (Screen 2). Route: `/tasks` — the **Tasks** tab.

---

## 1. Purpose

Capture, organize, and execute the founders' work. One place to see everything on the plate, work it
in priority order, and mark it done. The DB models a full lifecycle
(`inbox → todo → in_progress → blocked/waiting → completed/cancelled`) — the UI must make each stage
reachable and the priority system glanceable.

## 2. Information hierarchy (top → bottom, mobile)

1. **Header** — title "Tasks" + one-line subtitle ("Everything on your plate."); circular icon actions
   right (search, filter — per reference).
2. **Filter chip row** — horizontally scrollable, one active (green tint): `All (n)` · `Today` ·
   `Overdue` · `Inbox` · `Completed`. Counts render inline in the chip label, not as separate badges.
3. **Task list**, grouped by date bucket with small section headers:
   `Overdue` → `Today` → `Upcoming` → `No date` → `Completed (collapsed)`.
4. **FAB** (quick add) + bottom nav (Tasks active).

Status filtering (todo / in_progress / blocked / waiting / cancelled) lives behind the filter
icon button (sheet) — chips stay focused on time buckets, which is how the founders work.

## 3. Layout structure

- **Mobile (< 768px)** — single column; rows are white cards (`radius-md`, 12px gaps); chips scroll
  horizontally; FAB bottom-right.
- **Tablet (768–1023px)** — centered 720px list; chips fully visible.
- **Desktop (≥ 1024px)** — sidebar replaces bottom nav; two-pane: list (max 720) on the left,
  **selected task detail as a right panel** (instead of the mobile bottom sheet). **View toggle:
  List | Board** — the kanban board is included in v1 (owner decision 2026-11-16).

## 4. Components

| Component | Spec |
|---|---|
| `TaskRow` | Circle checkbox (44px target) · title (`body`, 600; struck-through + muted when completed) · meta line: calendar icon + date ("Today 6:00 PM", "Nov 13"; **red text when overdue**) · trailing `PriorityPill`. Optional status chip (`Blocked` amber / `Waiting` neutral) shown when status ∉ {todo, in_progress}. Tap row → detail. |
| `PriorityPill` | DB 4-level mapping per `DESIGN-SYSTEM.md` §2.6: `low` green tint · `medium` amber tint · `high` red tint · `urgent` **solid red, white text**. Always text-labeled. |
| `FilterChip` | h-36 pill; active `green-100` bg + `green-800` text 600; counts inline ("All (12)"). |
| `TaskDetailSheet` (mobile) / `TaskDetailPanel` (desktop) | Fields: title, description, status select (7 values), priority select (4 values), start/due datetime, `estimated_minutes`, assignees, subtasks (via `parent_task_id`), checklist, comments. Footer: Save / Delete (confirm). |
| `QuickAddSheet` (FAB) | Minimal capture: title (required, autofocus), due date+time (optional), priority (default `medium`), assignee (optional). Creates with `status = 'todo'`. Deep capture (description, subtasks, checklist) happens in the detail. |
| `CompletedGroup` | Collapsed section at the list end: completed tasks sorted by `completed_at desc`, restorable via checkbox toggle. |
| Empty/search states | §7. |

## 5. Interactions

- **Checkbox toggle** → optimistic update: complete sets `status='completed'`, `completed_at=now()`;
  un-complete sets `status='todo'`, clears `completed_at`. Roll back + error toast on failure;
  invalidate `tasks` (and Dashboard counts).
- **Chip tap** → filters the list (server-side query per filter; see §8); chip cross-fade 150 ms,
  no layout shift.
- **Row tap** → detail (bottom sheet mobile, right panel desktop).
- **Status/priority change** in detail → immediate save on change (or explicit Save — one pattern,
  decided at implementation; must also update `updated_by`).
- **Assign/unassign** → upsert/remove row in `task_assignees` (soft via `removed_at`).
- **Delete** → confirm dialog → soft delete (`deleted_at`), never a hard delete; completed/cancelled
  tasks are the preferred "removal" path in practice.
- **Search** (header icon) → filters `title` (+ description) client-side within the loaded org scope
  or via `ilike` server query.
- Overdue rows may also be edited; nothing on this page is insert-only — it is a working surface.

## 6. Responsive behavior

| Breakpoint | Behavior |
|---|---|
| < 768 | Reference layout: chips scroll, stacked rows, FAB, detail as bottom sheet |
| 768–1023 | Centered 720px list; detail still a sheet |
| ≥ 1024 | Sidebar + two-pane (list + persistent detail panel); FAB → "New task" primary button in the list header; view toggle List \| Board (board included in v1) |

## 7. Loading / empty / error states

| State | Pattern |
|---|---|
| Loading | 6 skeleton rows matching `TaskRow` anatomy; chips skeleton row |
| Empty — no tasks at all | "No tasks yet" + primary CTA (quick add) |
| Empty — filtered (e.g., Today) | Positive framing: "Nothing due today 🎉" / "No overdue tasks" |
| Empty — search | "No results for 'query'" |
| Error | Section-level error card + Retry; optimistic toggles roll back with an error toast |
| Offline | Error pattern + "You're offline"; FAB disabled with an explanation |

## 8. Data requirements

Primary table `tasks` (per `docs/db/TABLES.md`): `title`, `description`,
`status` CHECK(`inbox|todo|in_progress|blocked|waiting|completed|cancelled`, default `todo`),
`priority` CHECK(`low|medium|high|urgent`, default `medium`), `task_type` (free text, default
`general`), `start_at`, `due_at`, `completed_at`, `estimated_minutes`, `sort_order`,
`parent_task_id` (subtasks), `created_by`/`updated_by`, `deleted_at` (soft delete).

Supporting tables: `task_assignees` (task_id, user_id, assigned_by, assigned_at, removed_at),
`task_checklists` + `task_checklist_items` (`is_completed`), `task_comments`,
`task_dependencies` (blocked-by links → show a "Blocked by" indicator when a dependency is
incomplete), `task_activity` (insert-only audit — write an event on every status/priority change;
the app layer must append these, there is no trigger).

Query shapes:

- List: `deleted_at IS NULL` + org scope; buckets: overdue (`due_at < start_of_today` and status not
  completed/cancelled), today (`due_at::date = today`), upcoming (`due_at > today` within horizon),
  no-date, completed. Order `sort_order`, then `due_at asc`, then priority weight.
- Chip counts: four small `count(*)` queries (or one grouped count).
- Assignees joined with `profiles` (full_name, avatar) — `task_assignees` where `removed_at IS NULL`.

**Reference-image note:** task rows in the mock show "Client: BlockEdge". The `tasks` table has **no
client/project link column** — audit finding F5 (deferred additive migration). Until that migration
ships, rows cannot display client context and the mock is not implementable as shown. Do not fake it.

## 9. Dependencies & open questions

1. **tasks ↔ client/project link (F5)** — required for "Client: …" meta lines and client-based
   filtering. Additive migration in the Tasks implementation phase (per migration 0004's deferral note);
   must also cover recurrence fields and tags if wanted (currently neither exists — **do not render
   recurrence or tag UI until the columns exist**).
2. **AI prioritization (BUILD-BRIEF §5)** — reserved UI surface, no DB fields yet: a "Suggested:
   High" pill next to the founder's pill, an Accept/Override control, an explainable reason line
   ("why"), and an escalation badge. Phase 3 additive migration must store: numeric score, AI
   recommendation **separately from** the founder's decision, override audit, escalation state.
   The visual pill set (§2.6 mapping) does not change.
3. **Kanban/board view — included in v1 (owner decision 2026-11-16).** Board columns map to task
   statuses (Inbox · To do · In progress · Blocked/Waiting · Done); dragging a card updates
   `status` and appends a `task_activity` event.
4. **Save-on-change vs explicit Save** in the detail (§5) — pick one pattern at implementation.
5. **Assignee model** — both founders see all org tasks; `task_assignees` supports future members.
   Default the assignee to the creator in quick-add? (owner preference).
