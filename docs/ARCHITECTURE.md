# Application Architecture — Proposed (awaiting approval)

Greenfield frontend. The database (see `docs/db/AUDIT.md`) is the existing foundation; the app is built around its actual schema.

## 1. Stack (per product spec)

| Concern | Choice |
|---|---|
| Build | Vite + React 18 + TypeScript (strict) |
| Routing | React Router v7 (data mode not required; simple protected routes) |
| Server state | TanStack Query v5 (all Supabase reads/writes go through it — caching, invalidation, retries) |
| Client/UI state | Zustand (small stores: sidebar, filters) — no global redux |
| Forms | react-hook-form + zod (schemas co-located with features) |
| Styling/UI | Tailwind CSS + shadcn/ui (CLI-generated into `src/components/ui`) |
| Data | supabase-js v2 with generated `Database` types; singleton client |
| Utils | date-fns, lucide-react icons, clsx/tailwind-merge (shadcn convention) |
| Tests | Vitest + React Testing Library (services, schemas, critical components) |

No heavy extra deps without justification (house rule).

## 2. Folder structure

```
src/
  app/                    # app bootstrap: router, providers, error boundary
  lib/                    # supabase client, query client, utils (cn, formatters, money)
  types/                  # database.types.ts (generated), app-level types
  components/
    ui/                   # shadcn primitives (button, card, table, dialog, ...)
    common/               # cross-feature: PageHeader, EmptyState, LoadingState,
                          # ErrorState, StatusBadge, DataTable, ConfirmDialog, Money
  layouts/                # AppShell (sidebar+topbar), AuthLayout
  providers/              # AuthProvider, OrgProvider (org + role), ThemeProvider
  services/               # one file per module: pure supabase calls + zod-validated
                          # inputs (e.g. tasks.service.ts, finance.service.ts)
  schemas/                # zod schemas mirroring DB CHECK constraints
  features/               # one folder per module: pages/, components/, hooks/
    dashboard/  tasks/  projects/  clients/  editors/  finance/
    workflows/  inbox/  resources/  voice-notes/  client-sharing/
    vault/  money-goals/  team/  notifications/  knowledge/  availability/
    assistant/  auth/  settings/
supabase/migrations/      # versioned SQL for every approved DB change
```

## 3. Key patterns

- **Org context**: `OrgProvider` resolves the active org (single org today, multi later). Every service call passes `organization_id` — never hardcoded, never assumed.
- **Role context**: role comes from `organization_members.role`; UI gates + server RLS both enforce. Frontend gating is UX only — RLS is the real boundary.
- **Query keys**: `['tasks','list',orgId,filters]` convention; mutations invalidate by module prefix. No direct supabase calls inside components — always via `services/`.
- **Money**: NUMERIC from DB arrives as string; format once in a `Money` component; never do float math — sum in SQL views/queries or with a decimal helper.
- **Status unions**: generated from DB CHECK constraints into `schemas/enums.ts` (single source; UI badges map 1:1).
- **updated_at**: every update payload sets `updated_at` (no DB triggers attached — audit F6).
- **Soft deletes**: `deleted_at` columns (tasks, clients) → list queries filter `is null`; delete buttons archive, never hard-delete.
- **States**: every list/detail view renders Loading / Empty / Error from `components/common`; no naked tables.
- **A11y & responsive**: sidebar collapses to top-nav drawer; tables get card fallback under `md`.

## 4. Routes (initial)

```
/login  /auth/callback
/(app)            → AppShell
  /               → Dashboard
  /tasks          (+ /tasks/:id)
  /projects  /projects/:id
  /clients   /clients/:id
  /editors   (+ editor payables tab)
  /finance   (accounts | invoices | payments | expenses | founders | journal tabs)
  /workflows (templates | runs)  /workflows/templates/:id  /workflows/runs/:id
  /inbox  /resources  /voice-notes  /sharing  /vault  /goals
  /team  /knowledge  /knowledge/:id  /notifications  /availability
  /assistant  /settings
```

All `(app)` routes require auth; org membership required to load data (empty state + sign-out fallback if memberless — covers F3).

## 5. Build order (adjusts to audit findings)

0. **Approvals** (audit §7) → DB hardening migration: RLS policies, revoke `post_journal_entry` from anon, hot-path indexes, storage buckets, founder #2 onboarding resolution.
1. Scaffold: Vite + TS strict + Tailwind + shadcn init + env + `git init` + first commit (OneDrive-safe: exclude node_modules/.env).
2. Generate `database.types.ts`; write `schemas/enums.ts` from CHECK constraints.
3. Auth: login (email/password only), session bootstrap, AuthProvider, protected routes, OrgProvider.
4. AppShell + design system primitives (PageHeader, DataTable, StatusBadge, Empty/Loading/Error).
5. Dashboard (aggregates via SQL select views/queries).
6. Tasks → Projects → Clients → Editors → Finance → Workflows → Inbox → Resources → Voice Notes → Client Sharing → Vault → Money Goals → Team → Knowledge.
7. Notifications, Availability (pending missing tables — blocked on approvals).
8. AI Assistant (respects RLS through the user's JWT; destructive ops impossible via read-only service surface + confirmation UX).
9. Quality passes per module (typecheck, build, states, responsive, regression).

## 6. Testing & verification per module (gate before "done")

- Service unit tests (zod + supabase call shape).
- Component test for one critical flow (e.g., create task → appears in list).
- Manual verify checklist: loading/empty/error, responsive, RLS-denied behavior, existing features still work.
- Typecheck + build clean.

## 7. Environment

- `.env` (never committed, excluded from OneDrive sync): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- Anon key only in frontend; service-role key never leaves server/CLI contexts (we have none — everything rides RLS).
