# Productivity & Operations Platform — Agent Instructions

## Product
- Internal company OS for founders **Rohit Bag** and **Adarsh Singh Chauhan**: tasks, projects, clients, finance, knowledge, workflows, reminders in one platform. NOT a generic to-do app.
- **Exactly two founder accounts** (Rohit Bag, Adarsh Singh Chauhan) sharing one workspace — enforced in the backend (auth allowlist / signup restriction), not just hidden UI. No public registration, invites, guest, or third accounts in the initial product. Founders are peers; no admin-vs-member hierarchy needed. (Per `BUILD-BRIEF.md` §2, which supersedes the earlier "scale to more members" requirement.)
- Modules interconnect — consider cross-module impact before changing one: clients → projects → tasks → workflows; editors → assignments → editor payables; client payments → clients/projects → financial summaries; relevant events → notifications.
- **Before the first implementation task, inspect the actual codebase and the connected database. Never create anything blindly.** Where code and this file differ, trust the code.

## Modules
Dashboard · Tasks · Shared Inbox · Saved Links & Resources · Voice Notes · Workflows · Clients (CRM) · Client Info-Sharing Tracker · Projects · Editors · Finance · Important Details Vault · Money Goals · Team · Notifications & Reminders · Knowledge/SOP Library · AI Assistant · Availability.

Non-obvious gotchas:
- Workflow **templates** (reusable definitions) and **instances** (actual runs) are separate concepts and separate storage. Never mix them.
- Voice-note transcription does **not** exist — do not assume it or stub it as working.
- Vault stores sensitive company info: never log secrets, never expose them in frontend code or query results.
- AI Assistant must respect user permissions and never run destructive DB operations without explicit confirmation.
- Editor payments belong to the Finance module, not an isolated feature.

## Stack (fixed — don't change without strong reason + approval)
React + TypeScript + Vite + Tailwind CSS + ShadCN UI; Supabase (PostgreSQL) for backend, database, and auth. Auth is Supabase email/password **only** — no Google/social login unless explicitly requested.

## Environment & setup (verified 2026-11-13)
- Repo root: `C:\Users\PC\OneDrive\Desktop\taskmaster`, inside **OneDrive sync**. Exclude `node_modules` and `.env` from OneDrive sync (file locks / sync conflicts break builds); prefer `git init` + push to GitHub early so the repo survives OneDrive issues.
- The repo was empty as of 2026-11-13: the Vite + React + TS app must be scaffolded before feature work. Supabase env vars go in `.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (anon key only — never the service-role key).
- Supabase MCP is configured in `C:\Users\PC\.config\opencode\opencode.jsonc`: remote server, project ref `dffnfmtlbevwnqstlqmg`, **write-capable** (user removed `read_only=true` on 2026-11-15 to allow direct migration application), features database/docs/debugging.

## Database state (verified 2026-11-15 via MCP)
- 74 organization-scoped tables exist (full column/PK/FK reference: `docs/db/TABLES.md`). Audit: `docs/db/AUDIT.md`. Architecture proposal: `docs/ARCHITECTURE.md`. Plan: `docs/IMPLEMENTATION-CHECKLIST.md`.
- RLS layer is now **complete** (migration `20261115171257 org_rls_policies`, applied 2026-11-15): 105 policies cover all 74 tables — members full CRUD on standard tables, financial tables have no DELETE (reversals only), activity/log/version tables are insert-only. Anon can no longer execute `post_journal_entry`. Migration history now recorded (previously zero). Runtime check with a real founder login still to do at auth setup.
- Founder-only registration is **live** (migration `20261115173730 two_founder_registration`): `private.founder_allowlist` holds exactly the two founder emails; `private.handle_new_user` rejects every other email BEFORE any write and auto-joins allowlisted signups as active founders (simulated signup test passed: stranger rejected 42501, founder auto-joined). Original hook archived at `docs/db/handle_new_user_original_20261115.sql`. Manual step after both founders register: disable public signups in Dashboard → Authentication.
- Storage is **ready** (migration `20261115173933 storage_buckets`): 3 private buckets — `voice-notes` 25 MB audio, `receipts` 10 MB images/PDF, `attachments` 50 MB docs — with 4 authenticated-only `storage.objects` policies scoped to the `{organization_id}/` path prefix (uuid-format guarded; zero anon policies).
- 0 auth users (founders register via the app UI at auth setup), 0 org_members. Org "Resolvia" exists (INR, Asia/Kolkata). All amounts NUMERIC; statuses are `text` + CHECK constraints (no native enums); soft deletes via `deleted_at`.
- `updated_at` is **app-managed** (no triggers attached).
- Notifications/preferences/availability **exist** (migration `20261115174002 notifications_availability`): `notifications` (per-recipient RLS), `notification_preferences` (own-only), `availability_entries` (org-wide read, own-only write). Tasks still have no project/client link columns, no recurrence fields, no tags (deferred to Tasks phase). AI prioritization (BUILD-BRIEF §5) additionally needs: numeric priority score, AI recommendation stored separately from the founder's decision, override audit, and escalation state — none exist yet (additive migrations, Phase 3). Performance indexes: deferred until real query patterns exist (pg_stat_statements installed).

## Database (highest-risk area)
- Supabase MCP is connected **read-only**. Use it to inspect tables, columns, keys, relationships, RLS policies, indexes, functions, triggers, and enums. Propose SQL for changes; migrations must be additive and reversible; verify through MCP after applying.
- Existing tables are the source of truth. Never assume a table is empty or nonexistent, create duplicates, rename columns casually, or break relationships.
- RLS stays on. Never disable it to bypass an error; never rely on frontend-only authorization; never expose the service-role key to the frontend or commit credentials to source.
- DROP/TRUNCATE or any destructive SQL requires explicit user approval.
- Money: PostgreSQL `NUMERIC`, never floating point; use transactions for multi-step financial operations.

## Financial safety (business-critical)
- Never silently delete or modify historical transactions — prefer reversal/adjustment entries.
- Never conflate revenue, profit, cash balance, outstanding receivables, or outstanding payables.
- Prevent duplicate payment records; distinguish pending / completed / failed / cancelled; keep records traceable and auditable.
- Verify every financial calculation before displaying it.

## Workflow for every task
1. **Understand → investigate**: inspect existing components, hooks, tables, relationships before touching code. Use MCP for anything DB-related.
2. **Plan**: files to change, DB changes, risks. Explain the architecture for larger changes.
3. **Implement**: follow existing conventions; targeted changes only, no broad refactors.
4. **Verify**: typecheck/build, queries, loading + empty + error states, responsive layout, existing features still work.
5. **Report**: what changed · files modified · DB changes required? · what was tested · remaining issues. Never claim something works without verifying it.

## Never
Recreate the whole app · replace the Supabase project · rebuild/drop/truncate the database without permission · disable security policies to bypass errors · change auth methods without approval · hardcode founder accounts into business logic · delete existing functionality to simplify · assume schema from memory · modify unrelated modules · leave placeholder/stub implementations · install large deps without justification. When a DB error occurs, find the real cause before changing SQL.

## Priorities (in order)
1. Data integrity & security 2. Business-logic correctness 3. Reliability 4. Maintainability 5. UX 6. Performance 7. Scalability 8. Speed. Never trade integrity or security for faster delivery.

## Uncertainty
Never invent missing information. Inspect code → database (MCP) → docs first. Make the safest reasonable call when impact is low; ask before decisions affecting architecture, security, data, or existing functionality.

## UI & code conventions
- Minimal, clean, information-dense internal-tool feel. Reuse ShadCN components; consistent spacing/typography; always provide loading, empty, and error states; don't redesign unrelated screens when implementing one feature.
- TypeScript strictly: no `any` unless unavoidable; validate user inputs; separate presentation from business logic; secrets in environment variables only.

## Design documentation (UI source of truth)
- `docs/design/DESIGN-SYSTEM.md` governs all visual and interaction decisions (tokens, components, navigation, responsive rules). Per-page specs live in `docs/design/pages/`; reference material in `docs/design/references/`. Consult them before building or changing any UI.
- Page specs are living documents: a shipped UI change updates its page spec in the same change; a new screen gets a spec before implementation.
- On visual/navigation conflicts with older docs (e.g., ARCHITECTURE.md §3's sidebar-drawer line vs the owner reference's bottom tab bar), `DESIGN-SYSTEM.md` wins.

## Full product spec
Sources, in precedence order:
1. **`BUILD-BRIEF.md`** (root) — core product source of truth: exactly-two-founders access model, AI task prioritization (P0–P4 + explainable score + human overrides + escalation), responsive web-only, visual polish as a major requirement, build phases. Follow unless the user explicitly changes a requirement.
2. `PRODUCT-SPEC.md` (root) — full module-by-module feature requirements from the original system prompt; still applies where the brief is silent.
3. `docs/` — database audit, proposed architecture, implementation checklist.

Read them when working on a specific module — don't guess features from module names alone.
