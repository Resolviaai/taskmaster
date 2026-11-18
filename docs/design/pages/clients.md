# Page Spec — Clients (CRM)

Status: **v1.2 — implemented & verified (2026-11-18)**. Code: `src/pages/clients.tsx`, `src/pages/client-detail.tsx`, `src/features/clients/*`, `src/services/clients.service.ts` (CRM cards, status pipeline, contacts, rates, notes, status history, linked projects, invoices & client-sharing tracker). Visual language: `docs/design/DESIGN-SYSTEM.md`.
Reference: `docs/design/references/README.md` (Screen 3). Route: `/clients` — the **Clients** tab;
detail at `/clients/:id`.

---

## 1. Purpose

The CRM core: who the company serves, how to reach them, what work is running for them, what has been
invoiced/paid, and what sensitive information has been shared. Feeds Projects (clients → projects →
tasks) and Finance (invoices → payments). A client's lifecycle follows the DB status:
`prospect → active → paused → completed / lost`.

## 2. Information hierarchy (top → bottom, mobile)

1. **Header** — title "Clients" + one-line subtitle; circular icon actions right (search, add).
2. **Search field** — pill input with leading icon, filters as you type.
3. **Status chips** — `All` · `Active` · `Pipeline` · `Paused` · `Completed` · `Lost`
   (see the mapping note in §9 — the chip label "Pipeline" reads DB status `prospect`).
4. **Client cards list** — monogram tile, name, company, status badge, contact meta, action row.
5. **FAB / add CTA** + bottom nav (Clients active).

Client **detail** is a second level: overview → contacts → projects → invoices & payments →
notes → sharing tracker.

## 3. Layout structure

- **Mobile (< 768px)** — single column of cards; chips scroll horizontally; detail page pushes.
- **Tablet (768–1023px)** — centered 720px list; detail centered page.
- **Desktop (≥ 1024px)** — 2–3 column card grid (sorted, §4); detail becomes a two-pane
  (client overview left, tabbed content right).

## 4. Components

| Component | Spec |
|---|---|
| `ClientCard` | 48px dark `green-900` rounded-square **monogram tile** (initials, white 700 text) · name (`h3` 700) · `company_name` (secondary, when present) · `StatusBadge` · meta line (primary email or phone) · trailing chevron. Tap → detail. |
| `StatusBadge` | DB mapping per `DESIGN-SYSTEM.md` §2.5: `active` green tint · `prospect` → **"Pipeline"** amber tint · `paused` neutral · `completed` green-700 tint · `lost` red tint. One shared component fed by the generated enum file — never hand-typed per page. |
| Card action row (as in reference) | Small circular icon buttons: call (`tel:`), email (`mailto:`), more. Disabled (50% opacity) when the client has no phone/email. |
| `SearchField` | Pill input, leading icon, clear (×) button, 250 ms debounce. |
| `AddClientSheet` (FAB / header +) | `name` (required) · `company_name` · `email` · `phone` · `status` (default `prospect`) · `payment_terms` · `industry` · `source`. Everything except name optional — fast capture. |
| `ClientDetail` | Header (monogram, name, badge, edit · status change · delete actions) then sections below. |
| Detail — overview | Contact fields (`email`, `phone`, `country`, `timezone`, `industry`, `source`), `payment_terms`, `internal_notes` (founders-only, flagged "Internal"). |
| Detail — contacts | `client_contacts` list; `is_primary` first, marked "Primary". |
| Detail — projects | `projects` where `client_id = this` (note: `client_id` is nullable — projects without a client are not listed here); row: name, `StatusBadge`, due date, priority. |
| Detail — invoices & payments | `invoices` for the client (number, status, total) and money actually received: `payment_allocations` joined to completed `payment_records` on those invoices' payments. An **"Outstanding (invoiced)"** figure = invoiced totals minus allocated payments for `sent`/`partially_paid`/`overdue` invoices — labeled precisely, never called "revenue" or "balance". |
| Detail — notes | `client_notes` (append feed, newest first). |
| Detail — sharing tracker | `client_shared_items` grouped by status (`pending`/`shared`/`updated`/`withdrawn`), each with `information_type`, `current_version`, and latest `client_share_events` (channel, when, recipients count). |
| Detail — status history | `client_status_history` timeline (old → new, by whom, when). |

## 5. Interactions

- **Search** filters `name`, `company_name`, `email` (client-side over the org's clients or
  server-side `ilike` — one pattern, decided at implementation).
- **Chips** filter by `status`; cross-fade 150 ms; counts inline.
- **Add client** → sheet form, optimistic insert, invalidates `clients` (and Dashboard clients tile).
- **Status change** → action menu → sets `clients.status` **and inserts a `client_status_history`
  row** (old → new) — the app owns both writes (insert-only table, no trigger).
- **Delete** → confirm dialog → soft delete (`deleted_at`); deleted clients vanish from all lists;
  their projects/payments remain intact and are still visible from those modules.
- **Call / email** buttons use `tel:`/`mailto:` links (44px targets).
- Tap card → detail; detail actions: edit fields, change status, add contact/note.

## 6. Responsive behavior

| Breakpoint | Behavior |
|---|---|
| < 768 | Reference layout: chips scroll, single-column cards, detail as a page |
| 768–1023 | Centered 720px list; 2-col card grid may start here if it reads cleanly |
| ≥ 1024 | 2–3 col grid; detail two-pane; add/edit as centered modal instead of sheet |

## 7. Loading / empty / error states

| State | Pattern |
|---|---|
| Loading | 4–6 skeleton `ClientCard`s + chip row skeleton |
| Empty — no clients | "No clients yet" + primary CTA (Add client) |
| Empty — filtered chip / search | "No {status} clients" / "No results for 'query'" |
| Error | Section-level error card + Retry (list and detail independently) |
| Detail not found (deleted client link) | "This client is deleted" + back action — not a crash/blank |

## 8. Data requirements

Primary table `clients` (per `docs/db/TABLES.md`): `name` (required), `company_name`, `email`,
`phone`, `country`, `timezone`, `industry`, `source`,
`status` CHECK(`prospect|active|paused|completed|lost`, default `prospect`), `payment_terms`,
`internal_notes`, `deleted_at`. Support tables: `client_contacts`, `client_notes`,
`client_rates` (**note: default currency is USD, pricing unit default `minute`** — display must use
each rate's own currency, not assume INR), `client_shared_items` + `client_share_events` +
`client_share_recipients` (the Info-Sharing Tracker module's storage), `client_status_history`
(insert-only), `projects` (`client_id` nullable), `invoices` (client-linked), and
`payment_records` reached **through** `payment_allocations` (`payment_records` itself has no
`client_id`).

Query shapes: list = org scope, `deleted_at IS NULL`, optional status filter, order `active →
prospect → paused → completed → lost`, alphabetical within groups; counts per status for chips.

## 9. Dependencies & open questions

1. **"Pipeline" chip label — RESOLVED (2026-11-16):** keep the label "Pipeline"; it reads DB status
   `prospect` (no `pipeline` value exists).
2. **Client logos — RESOLVED (2026-11-16):** monograms only in v1 (per the reference, no upload
   flow). If real logos are wanted later: `attachments` storage bucket exists; needs a URL column
   (additive migration).
3. **Outstanding (invoiced) figure on detail** — proposed definition above (invoiced − allocated for
   open invoices). Confirm before it renders anywhere (financial-safety rule).
4. **Where does Money Goal / client value tracking live** — out of scope here; Finance owns money.
5. **Sort order** — status-priority then alphabetical (proposed); switchable later if usage differs.
