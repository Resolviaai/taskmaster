# Implementation Checklist

Legend: `[ ]` todo · `[~]` blocked on approval · `[x]` done

## Phase 0 — Approvals & decisions (owner: user)
- [~] Approve RLS policy set (AUDIT.md §6)
- [~] Approve revoke of `post_journal_entry` EXECUTE from anon
- [x] Founder #2 onboarding: **RESOLVED by `BUILD-BRIEF.md` §2** — no invite flow; exactly two founder accounts, enforced in the backend (disable public signups + DB allowlist of the two founder emails)
- [~] Decide missing-structure additions & timing (notifications, availability, task↔project links, recurrence, task tags/attachments)
- [~] Approve storage buckets: `voice-notes`, `receipts`, `attachments` (all private)
- [~] Decide `updated_at` strategy: app-managed vs attach triggers

## Phase 1 — Database hardening (after Phase 0)
- [x] Migration 001: org-member RLS policies — **APPLIED & VERIFIED** via MCP (migration `20261115171257 org_rls_policies`): 105 policies across all 74 tables (74/74 covered), financial + append-only tables restricted per plan, `post_journal_entry` no longer executable by anon, security advisor `rls_enabled_no_policy` = 0 findings. Remaining advisor WARNs (`is_org_member`/`post_journal_entry` callable by authenticated) are intentional; confirm org-membership validation inside `post_journal_entry` when the Finance module is built. Runtime RLS test with a real founder login happens during auth setup.
- [x] Migration 002: two-account restriction (BUILD-BRIEF §2) — **APPLIED & VERIFIED** (`20261115173730 two_founder_registration`): `private.founder_allowlist` = exactly the two founder emails (invisible to API roles); `handle_new_user` replaced — allowlist gate rejects strangers BEFORE any write, auto-joins allowlisted signups as active founders (fixes the "only first signup" flaw); org-row lock + unique constraint make it concurrency-safe. **Simulated signup test passed** (stranger → rejected 42501; founder → profile + active founder membership; zero residue). Original hook archived at `docs/db/handle_new_user_original_20261115.sql` for reversal. Manual belt-and-suspenders after both founders register: disable public signups in Dashboard → Authentication.
- [x] Migration 003: storage — **APPLIED & VERIFIED** (`20261115173933 storage_buckets`): 3 private buckets (voice-notes 25 MB audio / receipts 10 MB images+PDF / attachments 50 MB docs), 4 authenticated-only `storage.objects` policies scoped to `{org_id}/` prefix with uuid-format guard, anon blocked from the helper; smoke tests pass (malformed path / foreign bucket / non-member → all denied); `storage.objects` RLS confirmed already on. Positive access test with a real founder session happens at auth setup.
- [x] Migration 004: notifications + preferences + availability — **APPLIED & VERIFIED** (`20261115174002 notifications_availability`): 3 tables, RLS on, policy counts 4/1/4, all indexes + checks present, helper `is_active_org_member` granted to authenticated only. Task links/recurrence/tags/attachments deferred to the Tasks phase per owner modification #3.
- [~] Migration 005 (performance indexes): DEFERRED per owner modification #4 — create only once real query patterns exist; measure with pg_stat_statements (installed) + index advisor.
- Advisor note: 3 intentional WARNs (is_org_member, is_active_org_member, post_journal_entry callable by authenticated) — documented; validate `post_journal_entry` org-membership when the Finance module is built.
- [~] Founder #2 onboarding resolution executed
- [~] Verify all through MCP: `pg_policies`, advisor lint re-run (expect 0 rls_enabled_no_policy), spot SELECT as authenticated

## Phase 2 — Scaffold (no DB writes)
- [ ] git init + .gitignore (node_modules, .env, dist)
- [ ] Vite React-TS scaffold, strict TS, path aliases (@/)
- [ ] Tailwind + shadcn/ui init; generate core primitives
- [ ] supabase-js client; generate `database.types.ts`; `schemas/enums.ts` from CHECK constraints
- [ ] TanStack Query + Router + Zustand wiring; App providers; error boundary
- [ ] First commit; document dev commands in README

## Phase 3 — Auth & shell
- [ ] Login page (email/password only) + auth callback
- [ ] AuthProvider (session, profile), OrgProvider (org, role), protected route wrapper
- [ ] AppShell layout (sidebar nav for all modules, topbar, user menu)
- [ ] Design-system commons: PageHeader, DataTable, StatusBadge, EmptyState, LoadingState, ErrorState, ConfirmDialog, Money

## Phase 4+ — Modules (sequence per BUILD-BRIEF §8; each module ends with the verify gate)

### Core operations (BUILD-BRIEF Phase 2)
- [ ] Dashboard (urgent/overdue/blocked, next action obvious)
- [ ] Tasks + quick capture (+ checklists, comments, assignees, dependencies, activity; owners, due, status)
- [ ] Shared Inbox (+ conversions to task/resource)
- [ ] Clients (+ contacts, notes, rates, status history)
- [ ] Projects (+ members, milestones, deliverables, updates, status history)
- [ ] Notifications & reminders (blocked on missing tables — needs approved migration)

### Prioritization intelligence (BUILD-BRIEF Phase 3 — must NOT be postponed to the end)
- [ ] Migration: AI-priority schema additions (numeric priority score, AI recommendation stored separately from founder decision, override audit, escalation state)
- [ ] Deterministic baseline priority rules (P0–P4, explainable)
- [ ] AI context evaluation + recommendation + explanation (never auto-complete/auto-assign)
- [ ] Deadline-risk / time-waiting / escalation thresholds + reminders
- [ ] Human override UI + audit history

### Remaining modules (BUILD-BRIEF Phase 4)
- [ ] Saved Resources (+ categories, collections)
- [ ] Voice Notes (+ listeners; transcripts table exists but NO transcription service — UI must not claim transcription)
- [ ] Workflows (templates + versioning + stages/stage tasks; runs + run stages/tasks/events)
- [ ] Client Sharing (items, events, recipients; pending-delivery view)
- [ ] Editors (internal records only — no logins for editors)
- [ ] Finance (accounts, categories, invoices, payment records + allocations, expenses, founder transactions, journal entries/posting via approved EXECUTE)
- [ ] Vault (items, versions, access logs; sensitivity gating; NEVER store real credentials as plain notes — secrets go to a proper secrets manager)
- [ ] Money Goals (+ contributions, milestones, progress from payment data)
- [ ] Team (two founder profiles + shared working arrangements only — no expandable team system)
- [ ] Availability (blocked on missing tables — needs approved migration)
- [ ] Knowledge (+ categories, versions, tags, comments)
- [ ] AI Assistant (chat via ai_* tables; read-only data access through user JWT; destructive ops impossible; cost logging)

### Quality & polish (BUILD-BRIEF Phase 5)
- [ ] Responsive review laptop + mobile (intentional mobile layouts, not compressed desktop)
- [ ] Accessibility + interaction checks; RLS/access-boundary tests (unauthenticated / each founder / third identity rejected)
- [ ] Performance + error/offline states
- [ ] Visual refinement against owner's reference images (arrive later — do not treat placeholder styling as final)

## Ongoing quality gates (every module)
- [ ] `tsc` clean, `vite build` clean
- [ ] Loading/Empty/Error states verified; responsive layout checked
- [ ] RLS-protected: unprivileged attempt shows denied/empty, not an error page
- [ ] Existing features regression-checked
- [ ] Docs updated (README + this checklist + module notes)
