# Database Audit — Productivity & Operations Platform

Audited 2026-11-13 via Supabase MCP (read-only), project `dffnfmtlbevwnqstlqmg`.
Companion files: `docs/db/TABLES.md` (full 74-table column/PK/FK reference).

## 1. Inventory

| Item | Value |
|---|---|
| Public tables | 74 (all with RLS enabled) |
| Other schemas | `private` (3 trigger functions), `vault` (Supabase Vault/pgsodium secrets store) |
| Rows | 1 (organizations: "Resolvia"), 0 auth users, 0 profiles, 0 members |
| Indexes | 172 in public |
| Native enums | None — all "enums" are `text` + CHECK constraints |
| Migrations recorded | **0** — schema was applied directly; no migration history exists |
| Storage buckets | **0** — none created |
| Installed extensions | uuid-ossp, pgcrypto, supabase_vault, pg_stat_statements |
| Available, not installed | pg_cron, vector, pg_net (candidates for later phases; install needs approval) |

## 2. Tenancy & identity model

- Every table is organization-scoped: mandatory `organization_id` FK → `organizations.id`, plus composite FK pattern `(organization_id, id)` where referenced by composite FKs. Clean multi-tenant design.
- Org exists: **Resolvia** (`resolvia`), currency INR, timezone Asia/Kolkata.
- Auth: Supabase `auth.users` → `profiles` (id = user id; full_name, email, avatar_url, phone).
- `private.handle_new_user()` (trigger on auth.users): creates profile from signup metadata, then — **only if the org currently has zero members** — inserts the signup as `founder` into `organization_members` for slug `resolvia` (hardcoded).
- `organization_members.role`: `founder | admin | member`; `status`: `active | invited | suspended`.
- `public.is_org_member(p_org_id)` — SECURITY DEFINER helper used by the existing RLS policies.

## 3. Module → table mapping

| Module | Tables |
|---|---|
| Tasks | `tasks` (+ `task_assignees`, `task_checklists`, `task_checklist_items`, `task_dependencies`, `task_comments`, `task_activity`) |
| Shared Inbox | `inbox_items`, `inbox_conversions` (converts to task OR resource) |
| Resources | `resources`, `resource_categories`(+assignments), `resource_collections`(+items) |
| Voice Notes | `voice_notes` (storage_path), `voice_note_transcripts` (modeled; **no service exists**), `voice_note_listeners` |
| Workflows | Templates: `workflow_templates`, `workflow_template_versions`, `workflow_stages`, `workflow_stage_tasks` · Instances: `workflow_runs`, `workflow_run_stages`, `workflow_run_tasks`, `workflow_run_events` — template/instance split is properly modeled; run tasks are workflow-local (NOT linked to `tasks`) |
| Clients (CRM) | `clients`, `client_contacts`, `client_notes`, `client_rates`, `client_status_history` |
| Client Info-Sharing | `client_shared_items`, `client_share_events`, `client_share_recipients` |
| Projects | `projects`, `project_members`, `project_milestones`, `project_deliverables`, `project_updates`, `project_status_history` |
| Editors | `editors`, `editor_payables` (status: pending/partially_paid/paid/cancelled) |
| Finance | `financial_accounts`, `financial_categories` (hierarchical), `invoices`(+`invoice_items`, org-unique invoice_number), `payment_records` (7 types, status pending/completed/failed/refunded, NUMERIC amounts, INR), `payment_allocations` (payment→invoice/editor_payable), `company_expenses`, `founder_transactions` (withdrawal/contribution/reimbursement/salary/other), `journal_entries`+`journal_lines` (double-entry) |
| Vault | `vault_items` (sensitivity: normal/confidential/restricted), `vault_versions`, `vault_access_logs` |
| Money Goals | `money_goals`, `money_goal_contributions` (can link a payment_record), `money_goal_milestones` |
| Team | `organizations`, `organization_members`, `profiles`, `teams`, `team_members` |
| Knowledge/SOP | `knowledge_categories`, `knowledge_documents`, `knowledge_document_versions`, `knowledge_tags`, `knowledge_tag_assignments`, `knowledge_comments` |
| AI Assistant | `ai_conversations`, `ai_messages`, `ai_tool_executions`, `ai_feedback`, `ai_usage_logs`, `ai_memory_items` |
| Notifications & Reminders | **MISSING — no tables** |
| Availability | **MISSING — no tables** |
| Dashboard | No own tables — aggregates from all of the above |

## 4. Existing business logic

| Object | Behavior |
|---|---|
| `public.post_journal_entry(uuid)` | SECURITY DEFINER. Validates ≥2 lines, debits = credits, total > 0, then marks entry `posted` (posted_at/posted_by = auth.uid()). Full definition reviewed via MCP. |
| `private.prevent_posted_journal_line_changes()` | Trigger on `journal_lines`: INSERT/UPDATE/DELETE blocked for posted entries — accounting immutability enforced at DB level. |
| `private.set_updated_at()` | Defined but **attached to no table** (see F6). |
| `private.handle_new_user()` | See §2. |
| Constraints | CHECK constraints on every status/type/priority/amount column (amounts > 0 etc.). Unique: org-scoped invoice_number, org slug, memberships, workflow template versions, vault versions, knowledge versions/tags. |

## 5. Findings (ranked)

### F1 — CRITICAL: RLS policy layer is missing (blocks everything)
RLS is enabled on all 74 tables, but only **4 policies** exist: `organizations` SELECT, `organization_members` SELECT, `profiles` SELECT/UPDATE. Supabase's security advisor reports **71 tables with RLS enabled but no policies**. With zero policies, Postgres denies every row to authenticated users — no module can read or write anything. Every table needs its policy layer before any feature can function. RLS stays ON; we add policies, never disable RLS.

### F2 — HIGH: `post_journal_entry` is publicly callable
Security advisor: `public.post_journal_entry` is SECURITY DEFINER and executable by `anon` **and** `authenticated` via `/rest/v1/rpc/post_journal_entry`. Unauthenticated users could attempt journal posting. Remediation: `REVOKE EXECUTE ... FROM anon` (and review authenticated grant). Requires approval.

### F3 — HIGH: Second founder cannot onboard — RESOLVED BY BUILD-BRIEF §2
`handle_new_user` only auto-joins the first signup (when org has zero members); user #2 would get a profile but no membership. The brief resolves this differently than either earlier option: **exactly two founder accounts, enforced in the backend** — disable public signups in Supabase Auth, allowlist the two founder emails, and revise `handle_new_user` to reject non-allowlisted signups and add allowlisted ones to `organization_members` as founder. No invite flow, no third accounts (Migration 002). The hardcoded `'resolvia'` slug is acceptable for a single-org internal tool; keep flagged.

### F4 — MEDIUM: No migration history
Schema applied directly; `supabase_migrations` empty. All future DB changes should be recorded as versioned SQL migration files in the repo (`supabase/migrations/`), applied through an approved writable channel (MCP here is read-only), then verified through MCP.

### F5 — MEDIUM: Spec features with no schema support
- **Notifications & reminders**: no tables (task/deadline/payment reminders, preferences).
- **Availability & unavailability**: no tables.
- **Task ↔ project / client links**: `tasks` has no project_id/client_id (spec: tasks connect to projects, clients, workflows). Workflow-run tasks are separate from the Tasks module by design.
- **Task tags/categories**: not modeled.
- **Task attachments**: no table/bucket wiring (expenses have receipt path only).
- **Recurring tasks + task reminders**: no fields anywhere.
These need additive migrations + explicit approval before use.

### F6 — MEDIUM: `updated_at` is app-managed
`set_updated_at` exists but is attached to no trigger. Every UPDATE from the app must set `updated_at = now()` explicitly. (Option: attach the trigger additively — needs approval.)

### F7 — LOW: Index coverage
90 FK columns lack covering indexes (fine while tables are empty; add org-scoped indexes for hot paths — tasks by org+status+due, payments by org+date/type, etc. — as part of the hardening migration). 43 "unused" indexes are a non-issue on empty tables.

### F8 — INFO: Secrets mechanism exists
Supabase Vault (`vault` schema, pgsodium) is installed — appropriate mechanism for credentials if the Vault module needs encrypted storage. App-level `vault_items` (sensitivity normal/confidential/restricted) is the operational vault; never store plaintext secrets in it or in logs/frontend.

### F9 — INFO: Storage empty
No buckets. Needed for: voice notes (`voice_notes.storage_path`), expense receipts (`receipt_storage_path`), future attachments. Bucket creation is additive; names + privacy + size/mime limits need a decision.

### F10 — MEDIUM: AI task prioritization has no schema support (from BUILD-BRIEF §5)
The brief makes AI prioritization a core feature (P0–P4 + numeric score + explanation, recommendation stored separately from the founder's decision, override audit, escalation/deadline-risk state). The current `tasks` table has only `priority` (4 levels) and `sort_order`. Requires an additive Phase-3 migration (fields on `tasks` and/or a `task_priority_recommendations` table + override records in `task_activity`). Do not improvise columns ad hoc when the module is built.

## 6. Proposed RLS policy shape (for approval)

- Helper stays: `is_org_member(org_id)` (SECURITY DEFINER, STABLE) — must remain EXECUTE-able by `authenticated` because policies invoke it; direct RPC exposure is acceptable/necessary here.
- Standard data tables (tasks, clients, projects, resources, inbox, voice notes, knowledge, money goals, teams, AI): `USING (is_org_member(organization_id))` for SELECT/INSERT/UPDATE/DELETE for active members.
- Financial tables (payment_records, invoices, editor_payables, journal_*, founder_transactions, company_expenses, financial_*): same read rule; writes restricted to `founder`/`admin` roles; DELETE denied (reversals only) — enforces the financial-safety rules at DB level.
- Append-only tables (`task_activity`, `*_status_history`, `vault_access_logs`, `vault_versions`, `ai_usage_logs`, `journal_lines`): INSERT allowed for members, UPDATE/DELETE denied.
- High-sensitivity (`vault_items`/`vault_versions`): members read normal items; confidential/restricted readable per policy decision (proposed: founders + admin only); DELETE denied (archive via sensitivity/status instead).
- Profiles: existing self/org SELECT + self UPDATE is sufficient.

## 7. Decisions needed before DB work (approval gate)

1. Approve the RLS policy set above (or adjust).
2. Approve `REVOKE EXECUTE ON FUNCTION post_journal_entry FROM anon` (and optionally restrict to authenticated).
3. ~~Founder #2 onboarding~~ **RESOLVED by BUILD-BRIEF §2**: backend two-account restriction — disable public signups + allowlist the two founder emails + revise `handle_new_user` (Migration 002; needs the two founder emails from the owner).
4. Add missing structures now or phase them with their modules? (notifications, availability, task↔project links, recurrence, task tags/attachments, storage buckets)
5. Storage bucket names/limits (proposed: `voice-notes` (private), `receipts` (private), `attachments` (private)).
6. Attach `set_updated_at` triggers app-wide, or keep `updated_at` app-managed?

## 8. What is solid (do not touch)

- Double-entry journal with posting validation + immutability trigger.
- Payment allocation model (payment_records ↔ invoices ↔ editor_payables ↔ money goals).
- Template/instance workflow separation with versioned templates.
- Organization-scoped composite FK pattern and CHECK-constraint "enums".
- Vault access logging structure.
