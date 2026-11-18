# Taskmaster — Resolvia Founder Operations Hub

Internal company operating system built exclusively for **Rohit Bag** and **Adarsh Singh Chauhan** (Resolvia, `INR`, `Asia/Kolkata`).

All 18 operational modules live in one connected, responsive web app backed by Supabase PostgreSQL with Row-Level Security (RLS) enforced at the database layer.

## Modules

- **Core Operations:** Dashboard · Tasks (with AI P0–P4 prioritization, override audit & escalation) · Shared Inbox · Clients (CRM) · Projects · Notifications & Live Co-Founder Mascot Alerts
- **Delivery & Resources:** Workflows (Templates vs. Runs) · Editors & Payables · Client Info-Sharing Tracker · Saved Links & Resources · Voice Notes (private audio storage; no auto-transcription)
- **Finance & Security:** Finance (Accounts, Invoices, Payments, Reversals, Expenses, Founder Transactions, Double-Entry Journal) · Money Goals · Important Details Vault (sensitivity-gated, access-logged, no DELETE)
- **Alignment & Intelligence:** Knowledge / SOP Library · Team · Availability · AI Assistant (read-only RLS copilot + optional server-side Gemini Edge Function) · Global `⌘K` Command Palette · Settings

## Tech Stack

- **Frontend:** React 19 + TypeScript (strict) + Vite + Tailwind CSS v4 + ShadCN-style UI primitives + TanStack Query v5 + React Router v7 + React Hook Form + Zod
- **Backend:** Supabase (PostgreSQL, Auth email/password only, RLS across all org-scoped tables, Private Storage buckets, Realtime, optional Deno Edge Function)
- **Hosting:** Vercel (`vercel.json` SPA rewrite)

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment template and configure Supabase browser keys (anon/publishable key **only** — never use `service_role` in frontend code):
   ```bash
   cp .env.example .env
   ```
   Required variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Start development server:
   ```bash
   npm run dev
   ```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start local Vite dev server |
| `npm run typecheck` | Run strict project-referenced TypeScript check (`tsc -b --noEmit`) |
| `npm run test` | Run Vitest unit test suite |
| `npm run build` | Typecheck + production Vite bundle with vendor chunk splitting |
| `npm run preview` | Preview built `dist/` locally |

## Database Migrations

Migrations live in `supabase/migrations/`:

- `0001_org_rls_policies.sql` — Org-scoped RLS across all tables (applied)
- `0002_two_founder_registration.sql` — `private.founder_allowlist` & `handle_new_user` gate enforcing exactly two founder accounts (applied)
- `0003_storage_buckets.sql` — Private buckets (`voice-notes`, `receipts`, `attachments`) with `{organization_id}/` path policies (applied)
- `0004_notifications_availability.sql` — `notifications`, `notification_preferences`, `availability_entries`, `is_active_org_member` (applied)
- `0005_ai_priority_and_finance_rpcs.sql` — Additive task client/project links + AI priority fields + `task_priority_overrides` audit table + atomic pure-`NUMERIC` Finance RPCs
- `0006_security_indexes_and_realtime.sql` — Active-member hardening on `post_journal_entry(p_entry_id)`, 15 composite hot-path indexes, and `supabase_realtime` publication on `public.notifications`
- **`APPLY_ALL_PENDING_0005_0006.sql`** — Combined, idempotent one-paste script bundling `0005` + `0006` for Supabase SQL Editor

> Note: Until `APPLY_ALL_PENDING_0005_0006.sql` is executed in Supabase SQL Editor, the frontend automatically detects missing optional columns/RPCs (`isMissingSchemaError`) and falls back gracefully without crashing.

## Optional: Deploy Live Gemini AI Edge Function

The AI Assistant works out of the box using a read-only RLS workspace engine. To enable natural-language Gemini (`gemini-2.5-flash`) synthesis on top of live RLS workspace data (keeping `GEMINI_API_KEY` strictly server-side):

```bash
supabase secrets set GEMINI_API_KEY=your_gemini_api_key
supabase functions deploy ai-assistant
```

If the Edge Function is not deployed or unavailable, `src/services/assistant.service.ts` caches the fallback state per session and renders the deterministic RLS response with zero errors.

## Deployment Notes

- Live Vercel URL: `https://taskmaster-gamma-six.vercel.app`
- Ensure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set in Vercel Environment Variables without trailing newlines.
- On Vercel Hobby private repos, ensure git commits use the repository owner's author email (`resolviaai@gmail.com`) so GitHub pushes auto-deploy cleanly.
- After both founders have registered and confirmed their accounts, disable **Allow new users to sign up** in Supabase Dashboard → Authentication → Sign In / Providers as belt-and-suspenders alongside the database allowlist.
