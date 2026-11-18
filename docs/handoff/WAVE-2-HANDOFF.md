# Wave 2 handoff — Tasks · Clients · Finance

Status: continuation prompt. Written 2026-11-18 at the desktop switch.
Branch to continue on: **`wave-2-wip`** (pushed to origin, commit `1371734`; `main` is at `69d8782`).
Written by the previous agent (free model, quota exhausted). You are the successor with more headroom —
the previous agent's *reports* are trustworthy, but its *code* has never been compiled.

---

## 0. One-paragraph brief

Wave 1 (app shell + Dashboard) is shipped on `main` and green. Wave 2 adds three modules: **Tasks**
(kanban v1), **Clients** (CRM), and **Finance**. Tasks and Finance are fully written on disk but
**never typechecked or built**. Clients is ~80% written: 11 of 15 components exist, the last 4
components and the page are missing (`src/pages/clients.tsx` is still the stub). Your job: finish
Clients, make the whole wave compile, verify it, update the design docs, and land it on `main` in
per-module commits. No schema work is required — all wave-2 migrations are already applied and verified.

---

## 1. Get set up

```powershell
cd <repo>
git fetch origin
git checkout wave-2-wip          # contains all unverified wave-2 work
npm install                      # node_modules is gitignored / excluded from OneDrive
```

- Env: `.env` at repo root with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (anon key only —
  never the service-role key). Project ref `dffnfmtlbevwnqstlqmg`.
- Windows + PowerShell. Repo lives inside **OneDrive** — builds can exceed 240 s, so run
  `npm run typecheck` / `npm run build` as **background** shell commands with no timeout.
- Supabase MCP is connected and **write-capable** for project `dffnfmtlbevwnqstlqmg`. Org is
  "Resolvia" (`676acfbf-0f5f-4319-98ea-b275038c5984`, INR, Asia/Kolkata).
- Read `AGENTS.md` first — it is binding. Then `BUILD-BRIEF.md` §2 for the two-founder access model.

---

## 2. What is already on the branch

### Pre-work (done by the previous main thread)
- **Migration `wave2_money_rpcs` applied and verified live.** 9 functions:
  `get_money_summary_for_month`, `get_month_income_series`, `get_cash_balances`, `get_org_receivables`,
  `get_client_money_summary`, `get_editor_payables_outstanding`, `record_payment`, `reverse_payment`,
  `set_payment_status`. All return zeros/empty on a fresh workspace; guards raise correctly; **no test
  rows were written**. Do not re-apply.
- `src/types/database.types.ts` extended to **33 tables + 11 functions** (including the 9 RPCs above).
  Verified against the live DB. Do not hand-edit it — if a type looks wrong, check the DB via MCP first.
- `src/App.tsx` routes wired: `/tasks`, `/clients`, `/clients/:clientId`, `/finance`.
  `/clients` page still renders the placeholder stub.

### Tasks — complete, unverified
- Hooks: `use-tasks-shared.ts` (types, `taskKeys`, labels, org-tz wall/ISO helpers, bucketing,
  cache patch/restore, activity appender, `useMediaQuery`, `DashboardDay` re-export),
  `use-tasks-list.ts`, `use-task-detail.ts`, `use-task-assignees.ts`, `use-task-comments.ts`,
  `use-task-checklist.ts`.
- Components (`src/components/tasks/`): `priority-pill`, `filter-chips`, `task-row`, `task-board`,
  `task-form-fields`, `confirm-dialog`, `task-detail-panel` (exports `TaskDetailPanel` +
  `TaskDetailSurface`), `task-detail-sheet`, `quick-add-sheet`.
- Page: `src/pages/tasks.tsx` (list + board, buckets, detail sheet <1024 / persistent two-pane ≥1024,
  `?quick-add=1` deep link, search).

### Finance — complete, unverified
- Hooks: `use-finance-shared` (keys, month helpers, `useIsDesktop`), `use-finance-summary` (all RPC
  reads), `use-finance-transactions` (month-scoped ledger slice), `use-finance-mutations`
  (`useRecordPayment`, `useReversePayment`, `useSetPaymentStatus`, duplicate guard). All money writes go
  through the atomic RPCs — no optimistic money updates.
- Components (`src/components/finance/`): `display.ts` (per-currency formatting — never assumes INR),
  `centered-modal`, `confirm-dialog`, `month-picker`, `primitives`, `income-hero` (hand-rolled SVG area
  chart), `stat-tiles`, `transaction-row`, `transaction-detail`, `form-fields`, `add-transaction-sheet`.
- Page: `src/pages/finance.tsx` (hero + 4 tiles sharing ONE `get_money_summary_for_month` call,
  month switcher, transactions, goal card, payables card, FAB, onboarding card, saved-message strip).

### Clients — partial (this is your build queue)
Hooks (all 11 complete, defines the data API): `use-clients-shared`, `use-clients-list`,
`use-client-detail`, `use-client-mutations`, `use-client-contacts`, `use-client-notes`,
`use-client-projects`, `use-client-money`, `use-client-sharing`, `use-client-status-history`,
`use-client-profiles`.

Components present in `src/components/clients/`: `client-status.tsx` (§2.5 badge maps + `StatusPill`),
`section-primitives.tsx` (`SectionHeading`, `EmptyState`, `SectionError`, `SectionActionButton`,
`SkeletonRows`, `FieldRow`), `centered-modal.tsx` (`CenteredModal`, `ResponsiveOverlay`, `useMediaQuery`),
`client-card.tsx` (`ClientMonogram`, `ClientCard`, `ClientCardSkeleton`),
`client-form-sheet.tsx` (`ClientFormSheet`), `contact-form.tsx` (`ContactFormSheet`),
`note-form.tsx` (`NoteFormSheet`), `confirm-sheet.tsx` (`ConfirmSheet`),
`overview-section.tsx` (`OverviewSection`), `contacts-section.tsx` (`ContactsSection`),
`projects-section.tsx` (`ProjectsSection`).

**Missing — 4 components + the page** (details in §3).

---

## 3. Finish Clients (exact remaining work)

Binding spec: **`docs/design/pages/clients.md`** (read it fully before writing). Also read
`docs/design/DESIGN-SYSTEM.md` §2.5 (status badge maps) and §13 (touch targets).
Read the existing hooks/components you will consume — do not re-derive their APIs.

Build these in order, matching the style of `contacts-section.tsx` / `projects-section.tsx`:

1. **`src/components/clients/notes-section.tsx`** — notes feed, newest first, author names resolved via
   `useClientProfileNames`; "Add note" opens `NoteFormSheet`. Loading/empty/error via
   `section-primitives`. Section heading gets the count.
2. **`src/components/clients/client-money.tsx`** — three parts: (a) invoices list (number, status pill,
   total formatted with `moneyAmount(amount, currency)` — each row's own currency, never assumed INR),
   (b) an **"Outstanding (invoiced)"** card from `useClientMoneySummary` (this is the RPC-computed
   figure: open-invoice totals minus completed allocations) with its own loading/error/Retry,
   (c) received payments from `useClientReceivedPayments` (completed records reached through
   allocations). Never label these "revenue", "profit", or "balance".
3. **`src/components/clients/sharing-group.tsx`** — `client_shared_items` grouped by status
   (`pending` / `shared` / `updated` / `withdrawn`) in that order; each row shows `information_type`,
   `current_version`, and the latest `client_share_events` (channel, when, recipient count). No
   `created_at` on `client_share_recipients` — don't sort by it.
4. **`src/components/clients/status-history.tsx`** — timeline old → new status, changed-by name, when
   (`formatTimestampLabel` with the org time zone). Reads `useClientStatusHistory`.
5. **Replace `src/pages/clients.tsx` entirely** — it is currently a 12-line placeholder. Keep **both
   named exports**, because `src/App.tsx` imports them:
   - `ClientsPage`: header (title + subtitle + search/add icon actions), pill search with 250 ms
     debounce (matches name / company / email), status chips `All · Active · Pipeline · Paused ·
     Completed · Lost` with inline counts ("Pipeline" = DB `prospect`), responsive card grid
     (1 col <768, 2–3 cols ≥1024), skeleton / empty / filtered-empty / error states per spec §7,
     add sheet (`ClientFormSheet`), FAB on mobile.
   - `ClientDetailPage`: header with monogram, name, status badge, edit + status-change menu + delete
     (`ConfirmSheet`, soft delete → navigate back to `/clients`), then sections in order:
     overview → contacts → projects → invoices & payments → notes → sharing tracker → status history.
     Each section owns its loading/empty/error state. `≥1024`: two-pane per spec §3/§6. Deleted or
     missing client id → "This client is deleted" state with a back action, never a blank page.

Do not delete `src/pages/placeholder.tsx` — other unfinished modules still use it.

---

## 4. Verify (this is the gate — nothing is "done" until it passes)

No wave-2 file has ever been compiled. Expect a real error list on the first run; that is normal.

```powershell
npm run typecheck     # tsc -b --noEmit
npm run build         # tsc -b && vite build
```

Run both in the background with no timeout (OneDrive). Fix errors in this order — shared hooks first,
because they define the types the components consume:

1. `src/hooks/use-tasks-shared.ts`, `use-client-shared`/`use-clients-shared`, `use-finance-shared`
2. the remaining hooks
3. components, then pages

Likely causes, in order of probability:
- **react-query v5 narrowing**: `isPending` / `isLoading` / `data` unions — a component that checks only
  one flag and dereferences `data` fails. Add the missing guard; do not cast.
- Unused imports/locals (the project compiles strictly) left behind by agent edits.
- RPC result shapes not matching `Database['public']['Functions'][...]['Returns']`.
- **NUMERIC columns are strings** in Supabase types — format, never arithmetic-assign to `number`.
- Row literals typed with `satisfies ...Row` (e.g. optimistic quick-add / checklist inserts) — if the DB
  columns differ, the compiler flags it. Check the live table via MCP before changing the literal.

Then a runtime pass (needs auth — see §6). Minimum checklist: create/edit/delete a client, change status
(verifies the two sequential writes), add contact + note, open a project-linked client, create a task,
drag it across the board, edit detail + save, toggle a checklist item, record a payment with an account,
reverse it, switch months on Finance, and confirm Dashboard tiles still agree. Check mobile width and
≥1024. **Leave no test rows behind** in financial tables.

---

## 5. Docs, commits, merge

Update in the same change as the code:
- `docs/design/pages/tasks.md` → v1.1: implemented, plus implementation notes (§ "deviations" below).
- `docs/design/pages/finance.md` → same.
- `docs/design/pages/clients.md` → same once Clients is built; record the resolved open questions.
- `docs/design/DESIGN-SYSTEM.md` §15 decisions log: reversal semantics, "Receivables (invoiced)" label,
  explicit-Save in task detail, chip height deviation.
- `docs/IMPLEMENTATION-CHECKLIST.md`: tick wave-2 items.
- `AGENTS.md` "Database state": note the `wave2_money_rpcs` migration and that the wave-2 UI shipped.

Commit style: one commit per module ("Tasks module", "Clients module", "Finance module"), ASCII-only
commit messages (the PowerShell scanner rejects some Unicode), then:

```powershell
git checkout main
git merge --no-ff wave-2-wip
git push origin main
```

Keep `wave-2-wip` until `main` is green in CI/manually, then delete it.

---

## 6. Durable facts you must not re-derive wrongly

**Access model.** Exactly two founders (Rohit Bag, Adarsh Singh Chauhan) share one workspace. Registration
is enforced server-side by `private.founder_allowlist` + `private.handle_new_user`; strangers are rejected
before any write. Auth is Supabase email/password only. Public signup must be disabled in the Dashboard
**after both founders register**. Check auth user count via MCP before assuming any exist.

**Money semantics (business-critical, already decided):**
- Corrections are **reversals**, not edits or deletes: `reverse_payment` inserts a compensating
  `refunded` row referencing the original; the original stays. No editing/deleting completed rows.
- Balance delta: only the four business types count (`income` +, `expense` −). `transfer`,
  `founder_transaction`, `other` = **zero delta** (flagged for owner confirmation). Balance-affecting rows
  require an account.
- **Receivables = invoiced only**: open invoices (`sent` / `partially_paid` / `overdue`) minus completed
  allocations, always labeled "Receivables (invoiced)".
- Finance form currency comes from `organizations.default_currency`; it is not a per-payment choice in v1.
- Never conflate revenue / profit / cash balance / receivables / payables.

**Schema gotchas (verified):** `client_share_recipients` and `money_goal_milestones` have **no
`created_at`**; `projects` and `payment_records` have **no `deleted_at`**; `task_assignees.user_id` FKs
`auth.users` so names need a two-query profile merge; `updated_at` is app-managed (no triggers); statuses
are `text` + CHECK constraints, not enums; soft deletes via `deleted_at`.

**Quality rules.** RLS stays on — never disable it to clear an error. No destructive SQL without explicit
user approval. Secrets only in env vars. No `any` unless unavoidable. Follow `docs/design/` for anything
visual; do not redesign unrelated screens.

---

## 7. Decisions to record as implementation notes (do not relitigate)

**Tasks:** explicit Save in the detail panel (immediate saves only for checkbox toggles and board drags);
Upcoming bucket is unbounded (so no task is ever hidden); lists and head counts exclude subtasks; Blocked
and Waiting share one board column (all 7 statuses reachable via the card menu as the accessible DnD
fallback); delete = confirm → soft delete; checklist is lazy, items are hard-deleted per spec; comments
newest first.

**Tasks deviations:** chips are `h-9` (36 px, below the 44 px target — follow the owner's instruction);
header filter-icon sheet omitted; quick-add FAB has no offline guard (FAB is shell-owned); whitespace-only
detail edits normalize to an empty patch and Save becomes a silent no-op.

**Finance:** hero and the Expenses/Profit tiles share ONE `get_money_summary_for_month` call (consistency;
each still renders its own skeleton/error/Retry); the transactions list is month-scoped; no currency field
in the form; no full-ledger table or filters (later phase); a reversed original can still open "Correct
entry" — the RPC raises "already been reversed" and the UI surfaces it; the account select shows active
accounts only while the detail resolves inactive names via an all-accounts query.

**Finance deviations:** no full-ledger table/filters/"View all"; the 720 px tablet column is not enforced;
no live Indian digit grouping; flow tiles format each RPC row with `formatInr` (single-currency
assumption); the progress bar clamps at 100% while the % text may exceed it.

**Clients:** status change writes `clients.status` **and** inserts `client_status_history` (insert-only,
no trigger); delete is a soft delete where projects/payments stay intact and visible from their own
modules; monograms only, no logo upload; "Pipeline" is the display label for DB `prospect`.
