# Page Spec — Finance

Status: v1.0 (documentation-only; nothing implemented). Visual language: `docs/design/DESIGN-SYSTEM.md`.
Reference: `docs/design/references/README.md` (Screen 4). Route: `/finance` — the **Finance** tab.

---

## 1. Purpose

The money surface: what came in, what went out, what remains, where balances stand, and how the money
goal is progressing. Built on the house financial-safety rules (`AGENTS.md` → Financial safety):

- **Never conflate** revenue, profit, cash balance, receivables, or payables — every displayed number
  carries a label that says exactly what it is.
- **Historical records are never silently deleted or edited** — corrections are reversal/adjustment
  entries (the schema enforces this: financial tables have **no DELETE** policy).
- Aggregates are computed **in SQL** and verified before display; amounts arrive from `numeric`
  columns as **strings** (never float math in JS); a failed aggregate renders an **error state,
  never ₹0**.

## 2. Information hierarchy (top → bottom, mobile)

1. **Header** — title "Finance" + one-line subtitle; **month selector pill** ("November 2026 ▾")
   opening a bottom-sheet picker; defaults to the current month (org timezone `Asia/Kolkata`).
2. **Income hero card** — deep `green-900` gradient, `radius-lg`: label **"Income received"** (month
   name beneath), large white amount (`metric-lg`, `tabular-nums`), embedded area chart (cumulative
   received income per day in the month), month chip.
3. **Stat tiles (2×2)** — `Expenses (paid)` · `Remaining` · `Cash balance` · `Receivables`
   — each with its exact label (§4); tiles are not shortcuts to each other's numbers.
4. **Recent transactions** — last ~8 rows + "View all" (→ full ledger, later phase).
5. **Money goal card** — active goal progress + link to the Money Goals module.
6. **Editor payables card** — totals by status (`pending`, `partially_paid`) → Editors module.
7. **FAB** ("Record transaction") + bottom nav (Finance active).

## 3. Layout structure

- **Mobile (< 768px)** — single column in the order above; transactions are rows, not tables.
- **Tablet (768–1023px)** — centered 720px; tiles 4-across ≥ 768.
- **Desktop (≥ 1024px)** — sidebar; chart row up top (income area + payables summary side by side),
  tiles row, then a **full-width transactions table** (columns: date · type · description · status ·
  method · signed amount) with type/status filter dropdowns; right rail holds the goal card.
  Transactions-as-cards fallback under `md` (existing house rule).

## 4. Components & exact metric definitions (proposed — owner confirms, see §9)

| Component | Definition |
|---|---|
| `IncomeHero` | **Income received (month)** = `SUM(amount)` from `payment_records` where `status = 'completed'` AND `payment_type IN ('client_payment','company_income')` AND `payment_date` falls in the selected month. **Cash basis, received — not revenue, not profit.** |
| `StatTile: Expenses (paid)` | Money that actually left accounts in the month. **Canonical source must be settled first** — see §9.1 (`payment_records.company_expense` rows vs the separate `company_expenses` table; both exist and can overlap via `company_expenses.payment_id`). Until settled, this tile shows a *defined* source only. |
| `StatTile: Remaining` | Income received − Expenses paid, **same month, cash basis**. It is a flow delta — **not** profit and **not** the cash balance. |
| `StatTile: Cash balance` | `SUM(financial_accounts.current_balance) where is_active` — a **stock** ("where we stand today"), never merged into flow figures; shown as-of-now regardless of the selected month, with an explicit "as of today" label. |
| `StatTile: Receivables` [proposed] | Invoiced money not yet collected: `invoices` in `sent`/`partially_paid`/`overdue`, minus completed payments allocated to them (`payment_allocations`). Never called "income". |
| `TransactionRow` | Tinted icon tile by `payment_type` (`client_payment`/`company_income` green · `company_expense`/`editor_payment` red · `transfer`/`founder_transaction`/`other` neutral) · label (`description`, else the type's label) · date caption · signed `Amount`: `+` green for income types, `−` red for outflow types, **no sign and neutral styling for `transfer`** (internal movement between the company's own accounts — excluded from all income/expense totals). Status chip when ≠ `completed` (`Pending`, `Failed`, `Refunded`). |
| `MoneyGoalCard` | Active `money_goals` row: title, `ProgressBar`, caption "₹X of ₹Y · Z%". Progress = `SUM(money_goal_contributions.amount) / target_amount` — **contributions only** (a contribution may reference a `payment_id`, but goal progress is never derived from income aggregates). |
| `PayablesCard` | `editor_payables` totals grouped by `status` (`pending`, `partially_paid` — `paid`/`cancelled` excluded). Label: "Editor payments outstanding". |
| `AddTransactionSheet` (FAB) | Type (7-value select: client_payment, editor_payment, company_income, company_expense, founder_transaction, transfer, other) · amount (`> 0`, numeric-string input, Indian grouping as typed) · date (default today) · account (active `financial_accounts`) · method · `transaction_reference` · description · notes · status (default `completed`; `pending` for expected/announced money). |
| `TransactionDetail` | All fields + status pill + recorded-by + notes; actions: **Correct entry** (creates a compensating/reversal record referencing the original in `transaction_reference`/`notes` — never deletes or silently edits), and for `pending` records: mark completed / failed (explicit user action). |
| Month picker | Bottom sheet (mobile) / dropdown (desktop); months generated from the earliest `payment_date` to now. |

## 5. Interactions

- **Month change** → refetches every month-scoped aggregate (query keys include the month).
- **Add transaction** → validated form (`amount > 0`, type required); duplicate guard warns when an
  identical (type, amount, date, account) row exists; on success invalidate `payment_records`,
  tiles, and the goal (if a contribution is attached later).
- **Balance updates are explicit, not implicit**: `financial_accounts.current_balance` is
  app-managed (no triggers). Recording a transaction does **not** silently move balances in v1 —
  see §9.2 before any auto-update behavior is built.
- **Correct entry** → confirm dialog explaining that a reversal record will be created and the
  original kept; the list shows both, linked by reference.
- **Row tap** → detail sheet (mobile) / opens in the detail panel (desktop).
- Goal card → Money Goals; payables card → Editors module.

## 6. Responsive behavior

| Breakpoint | Behavior |
|---|---|
| < 768 | Reference layout: hero, 2×2 tiles, transaction rows, FAB |
| 768–1023 | Tiles 4-across; centered content |
| ≥ 1024 | Sidebar; chart + tiles row; transactions as a sortable full-width table; month picker inline |

## 7. Loading / empty / error states

| State | Pattern |
|---|---|
| Loading | Hero skeleton + tile skeletons + 4 transaction-row skeletons (per-section) |
| Empty month | "No transactions in November 2026" + CTA "Record a transaction" |
| Empty workspace | Positive onboarding copy + "Record your first payment" |
| Error — aggregates | **Error card with Retry on the hero/tiles — never render ₹0 from a failed aggregate** (`DESIGN-SYSTEM.md` §14) |
| Error — list | Section-level error card + Retry, independent of the hero |
| Pending / failed rows | Rendered with their status chip; `failed` rows never silently hidden |

## 8. Data requirements

Sources (per `docs/db/TABLES.md`): `payment_records` (types, `status`
`pending|completed|failed|refunded`, `amount > 0`, `payment_date`, `account_id`,
`transaction_reference`, `recorded_by`), `financial_accounts` (`current_balance`, `is_active`,
`account_type`), `company_expenses` (categories, `receipt_storage_path` → `receipts` bucket,
`status` `recorded|pending|reimbursed|cancelled`, optional `payment_id` link), `invoices` +
`invoice_items` (client-linked; **default currency USD** — display must respect each record's
currency), `payment_allocations` (payment → invoice / editor_payable attribution), `editor_payables`
(`pending|partially_paid|paid|cancelled`), `money_goals` + `money_goal_contributions` +
`money_goal_milestones`, `founder_transactions` (`withdrawal|contribution|reimbursement|salary|other`,
linked via `payment_id`).

Rules: all month math in `Asia/Kolkata`; aggregates via SQL (service layer / RPC / view) — the client
renders strings; every aggregate gets a label naming its definition; mixed currencies render the
original currency code next to the amount (`₹` assumed only for INR, per `DESIGN-SYSTEM.md` §12).

## 9. Dependencies & open questions (owner confirmation required before build)

1. **Canonical expense source** — `payment_records` rows typed `company_expense` vs the
   `company_expenses` table (which can itself link to a `payment_records` row via `payment_id`).
   Counting both would double-count the same outflow. Proposal: the transaction **ledger** is
   `payment_records` (single source for flow aggregates), while `company_expenses` remains the
   operational expense log (categories, receipts) linked by `payment_id`; the Expenses tile counts
   completed ledger rows only. Needs explicit confirmation.
2. **Account balance update flow** — `current_balance` is app-managed with no trigger. Proposal: a
   service-layer SQL transaction that inserts the record and applies the balance delta atomically
   (and refuses rows without a valid account for balance-affecting types). Decide before the
   add-transaction flow ships.
3. **"Remaining" definition** — cash-basis income − expenses for the month (proposed). Confirm;
   rename the tile if the owner prefers a different word (e.g., "Net (received − paid)").
4. **`founder_transaction` treatment** — excluded from income/expense totals (proposed); shown as
   neutral rows in the list, with a founders-view (drawings/contributions) as a later addition.
5. **Receivables tile** — proposed inclusion (§4); confirm scope (invoices only, or also un-invoiced
   expected money — the latter does not exist in the schema, so invoices-only is the honest v1).
6. **Editor payables ↔ ledger link** — paying an editor creates a `payment_records.editor_payment`
   row and an allocation to the `editor_payables` row (`payment_allocations.editor_payable_id`);
   the Editors module owns that flow — Finance only displays the totals. Confirm this split.
