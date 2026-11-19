# Taskmaster — Resolvia Founder Operations Hub

Internal company operating system built exclusively for **Rohit Bag** and **Adarsh Singh Chauhan** (Resolvia, `INR`, `Asia/Kolkata`).

Taskmaster connects all company operations into one responsive, PWA-enabled platform backed by Supabase PostgreSQL with strict Row-Level Security (RLS) enforced at the database layer.

- **Live Production App:** [https://taskmaster-os.vercel.app](https://taskmaster-os.vercel.app)
- **Alternate Production URL:** [https://taskmaster-gamma-six.vercel.app](https://taskmaster-gamma-six.vercel.app)
- **Custom Domain:** [https://taskmaster.theresolvia.com](https://taskmaster.theresolvia.com)

---

## Architectural Principles

1. **Two-Founder Access Model:** Hard-enforced in PostgreSQL (`private.founder_allowlist` + `private.handle_new_user` auth trigger). Strangers cannot register or probe data even if public signups are temporarily enabled. Founders are peer equals with full operational control.
2. **Data Integrity & Financial Safety:** Financial tables have no database `DELETE` policy. Reversals and adjustments are recorded through atomic PostgreSQL RPCs using exact `NUMERIC` math to ensure the double-entry general ledger is immutable and fully auditable.
3. **Storage Quota Preservation (500 MB Guard):** Supabase Storage free tier offers 500 MB. The voice notes engine automatically tracks recipient listening and purges expired recordings 7 days after the other founder listens, deleting both the storage binary and database metadata. Converting a voice note to a task permanently preserves it.
4. **PWA First-Class Experience:** Installable on Windows, macOS, Android, and iOS Safari with custom icons, service worker offline shell caching, and a responsive layout designed for desktop and mobile ergonomics.
5. **Human-Crafted Production UI:** Built with strict design tokens, 4-layer color hierarchy, zero decorative OS emojis, custom dark scrollbars, and peeking mascot co-founder notifications.

---

## The 18 Operational Modules

### Core Operations
- **Dashboard:** Real-time pulse of operations, active tasks, financial metrics, currency summaries (`INR`), urgent alerts, and co-founder status.
- **Tasks:** P0–P4 priority matrix powered by a multi-factor scoring engine (due date proximity, client value, blocking dependencies), human override audit logging, and overdue escalation tracking.
- **Shared Inbox:** Unified intake channel for quick captures, inbound requests, triage queues, and instant conversion to tasks or resources.
- **Clients (CRM):** Relationship tracker, active retainers, billing states, communication history, and direct project linking.
- **Projects:** Milestone delivery, active project tracking, associated deliverables, budget allocations, and status histories.
- **Notifications & Mascot Alerts:** Real-time WebSocket alerts via Supabase Realtime, recipient preference gating, and non-overlapping peeking mascot notifications in screen corners.

### Communication & Delivery
- **Voice Notes:** Private audio memos (`.webm`, `.wav`, `.m4a`) stored in private buckets. Features audio player with signed URLs, founder listen status tracking, 7-day auto-purge after recipient listens, one-click reply flow (`Re: [Title]`), manual deletion, and task conversion. *(Manual notes only; no fake auto-transcription).*
- **Workflows:** Separation between reusable Workflow Templates and active Workflow Runs with multi-stage execution, step dependencies, and run event logs.
- **Editors & Payables:** Video editor roster, assignment logs, performance metrics, and pending payout ledger connected to the Finance module.
- **Client Info-Sharing Tracker:** Audit log of credentials, documents, and assets shared with clients with expiry tracking and access permissions.
- **Saved Links & Resources:** Curated company bookmark manager, resource categorization, and link health verification.

### Finance, Goals & Vault
- **Finance Hub:** Financial accounts, invoices, payment records, company expenses, founder equity/draw transactions, and double-entry journal entries. Reversals are enforced over destructive deletes.
- **Money Goals:** Target-based financial progress tracker, milestone pacing, and live progress bars for monthly revenue targets.
- **Important Details Vault:** Encrypted, sensitivity-gated repository for company credentials, tax IDs, and agreements. Access-logged with version history and zero `DELETE` permission.

### Alignment & Personal Mastery
- **Exam Prep Hub:** Personalized study platform with role-based tracks: **Railway Track (Rohit)** and **JEE Track (Aadarsh)**. Includes a Mistakes Notebook (book name, page number, question #, error type, correct concept), Daily Question Targets & Streaks (with co-founder accountability), Mock Test & Negative Marking Analytics, Chapter Mastery Checklist, and Formula & Facts Vault.
- **Knowledge / SOP Library:** Company documentation, standard operating procedures, markdown viewing, category filtering, and search.
- **Team & Availability:** Weekly working schedules, planned leaves, active status indicators, and founder time-zone coordination.
- **AI Assistant:** Operational copilot respecting database RLS. Runs a read-only deterministic workspace engine with optional server-side Gemini Edge Function integration.
- **Global Command Palette (`Ctrl+K` / `Cmd+K`):** Instant search and navigation across tasks, clients, projects, and modules.
- **Settings:** Profile controls, notification preferences, theme toggling, database connectivity verification, and one-click PWA application installation.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend Framework** | React 19 + Vite 6 + TypeScript (Strict Mode) |
| **Styling & Design** | Tailwind CSS v4 + ShadCN UI patterns + Lucide Icons |
| **State & Data Fetching** | TanStack Query v5 + React Context + React Hook Form + Zod |
| **Routing** | React Router v7 |
| **Backend & Database** | Supabase PostgreSQL + Row-Level Security (RLS) |
| **Authentication** | Supabase Auth (Email & Password allowlist only) |
| **Storage** | Supabase Private Storage (`voice-notes`, `receipts`, `attachments`) |
| **PWA & Offline** | Custom Service Worker + Web App Manifest + Canvas icon generator |
| **Hosting & CI/CD** | Vercel (Production edge deployments on `main`) |

---

## Database Migrations

All schema definitions, triggers, and functions are tracked in `supabase/migrations/`:

| Migration File | Purpose & Contents |
| --- | --- |
| `0001_org_rls_policies.sql` | 105 RLS policies across all 74 tables. Standard tables get full CRUD for active members; financial tables deny `DELETE`; logs are append-only. |
| `0002_two_founder_registration.sql` | Hard security gate: `private.founder_allowlist` stores the two founder emails. `private.handle_new_user()` auto-joins allowlisted signups to Resolvia and rejects non-allowlisted emails before row insertion. |
| `0003_storage_buckets.sql` | 3 private buckets (`voice-notes` 25 MB, `receipts` 10 MB, `attachments` 50 MB) with UUID-checked `{organization_id}/` storage path RLS policies. |
| `0004_notifications_availability.sql` | Recipient-scoped notification tables, user preferences, availability entries, and `public.is_active_org_member()` helper. |
| `0005_ai_priority_and_finance_rpcs.sql` | Additive task client/project foreign keys, AI priority scoring columns, `task_priority_overrides` audit table, and atomic pure-`NUMERIC` finance RPCs. |
| `0006_security_indexes_and_realtime.sql` | Security hardening for `post_journal_entry()`, 15 composite hot-path performance indexes, and Supabase Realtime publication on `public.notifications`. |
| `0007_founder_auth_and_membership_sync.sql` | Founder credential synchronization, profile upsert, active Resolvia organization membership linking, and `public.ensure_founder_membership()` auto-healing RPC. |
| `0008_exam_prep_hub.sql` | Exam preparation schema: `exam_mistakes` (notebook with book/page/Q#), `exam_mock_tests`, `exam_daily_logs`, `exam_syllabus_progress`, and `exam_formula_facts` with full RLS. |
| `0009_founder_api_keys.sql` | Cryptographically secure founder API keys (`public.api_keys`), SHA-256 hash storage at rest, safe prefix tracking, RLS policies, and `public.verify_founder_api_key()` security definer function. |
| **`APPLY_ALL_PENDING_0005_0006.sql`** | Combined, idempotent one-paste migration bundling migrations 0005 and 0006 for the Supabase SQL Editor. |

---

## External AI Integrations: REST API, MCP & CLI

Taskmaster provides a unified integration architecture so coding agents (Claude Code, Antigravity, Cursor, Codex, Gemini CLI) and terminal scripts can interact directly with the Resolvia workspace:

### 1. Cryptographic Founder API Keys
- Keys follow the format `tm_live_<64-hex-characters>`.
- Plaintext keys are **never stored** in the database. Only an irreversible SHA-256 hash (`key_hash`) and safe prefix (e.g. `tm_live_7a8f…`) are persisted.
- Generate or revoke keys anytime in **Settings → Developer & AI Integrations**.
- Keys are strictly tied to either Rohit or Aadarsh's authenticated organization scope; non-founders cannot hold or authenticate with keys.

### 2. Unified REST API (`/v1`)
Hosted on Supabase Edge Functions with Bearer token authentication:
- `GET /v1/status`: Verifies key validity and returns authenticated founder email and organization.
- `GET /v1/tasks`: Lists tasks with priority, status, and deadline filtering.
- `POST /v1/tasks`: Creates a task with title, description, priority (`P0`–`P4`), and due date.
- `PATCH /v1/tasks/:id`: Updates task status or priority.
- `GET /v1/finance/summary`: Aggregates completed revenue, pending editor payables, and active client count (strictly read-only; no DELETE endpoints exist).
- `POST /v1/notifications/send`: Sends an instant dashboard alert and push notification to the co-founder.
- `GET /v1/knowledge/search?q=...`: Searches SOPs and knowledge documents.

### 3. Model Context Protocol (MCP) Server (`mcp/server.mjs`)
Connect Claude Desktop, Antigravity, or Cursor by adding to your MCP configuration:
```json
{
  "mcpServers": {
    "taskmaster": {
      "command": "node",
      "args": ["<path-to-taskmaster>/mcp/server.mjs"],
      "env": {
        "TASKMASTER_API_KEY": "tm_live_YOUR_KEY"
      }
    }
  }
}
```

### 4. Official Terminal CLI (`taskmaster`)
Any terminal agent or developer can use the CLI directly:
```bash
export TASKMASTER_API_KEY="tm_live_YOUR_KEY"

# Check connection & founder identity
npx taskmaster status

# List tasks or add a new task
npx taskmaster tasks
npx taskmaster task add "Finish electrostatics questions" --priority P1

# Check financial summary
npx taskmaster finance

# Send real-time nudge to co-founder
npx taskmaster nudge "Proposal submitted to client"
```

---

## Voice Notes: Storage Quota Management & Reply Logic

Because the Supabase free tier enforces a strict 500 MB total storage ceiling, the voice note system implements automated quota protection:

1. **Storage Cleanup upon Deletion:** When a voice note is deleted, Taskmaster removes the audio binary from the `voice-notes` storage bucket in addition to the database record.
2. **7-Day Auto-Cleanup After Listening:**
   - Both founders share the workspace. When Founder A records an audio memo, Founder B is tracked as the recipient.
   - When Founder B listens to the memo, the timestamp is recorded in `voice_note_listeners`.
   - Cards display an active countdown badge (e.g. `Auto-deletes in 5d`).
   - After 7 days have elapsed since the recipient listened, the background cleanup service automatically deletes both the storage file and database entry.
3. **Task Conversion Protection:**
   - If a voice note contains actionable work, clicking **Convert to task** converts it into an assigned task.
   - Converted voice notes are permanently marked (`Task preserved`) and exempt from the 7-day auto-purge.
4. **Voiceover Replies:**
   - Clicking **Reply** opens the capture sheet with pre-populated context (`Re: [Title]`) and recorder linking.

---

## Progressive Web App (PWA) Installation

Taskmaster is configured as a standalone Progressive Web App:

- **Desktop (Chrome / Edge / Brave):** Look for the install icon in the browser address bar, or visit **Settings → App Installation** and click **Install App**.
- **Mobile (Android):** Open in Chrome and select **Add to Home Screen** or click **Install App** in Settings.
- **Mobile (iOS Safari):** Tap the **Share** button in Safari and select **Add to Home Screen**.
- **Service Worker (`public/sw.js`):** Pre-caches application assets, enables instant subsequent loads, and provides an offline fallback screen while safely bypassing authenticated Supabase API calls.

---

## Local Development Setup

### 1. Prerequisites
- Node.js 20+
- npm 10+
- Supabase project access

### 2. Installation
```bash
git clone https://github.com/Resolviaai/taskmaster.git
cd taskmaster
npm install
```

### 3. Environment Configuration
Create a `.env` file in the project root:
```env
VITE_SUPABASE_URL=https://dffnfmtlbevwnqstlqmg.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_publishable_key
```
*(Never place `service_role` keys in client-side `.env` files).*

### 4. Running the App
```bash
npm run dev
```

---

## Development Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Starts local Vite development server with HMR |
| `npm run build` | Runs strict TypeScript typecheck (`tsc -b`) and generates production bundle |
| `npm run test` | Executes full Vitest unit test suite (226 tests) |
| `npm run preview` | Locally serves production build from `dist/` |

---

## Deployment & Production Safeguards

- **Vercel Hobby Git Requirement:** When pushing commits to GitHub, always use the repository owner's git author to ensure clean Vercel deployments:
  ```bash
  git commit --author="Rohit <resolviaai@gmail.com>" -m "feat: description"
  ```
- **Post-Registration Hardening:** After both founders have completed their initial login, navigate to **Supabase Dashboard → Authentication → Sign In / Providers** and disable **"Allow new users to sign up"**. This provides an additional security layer on top of the database allowlist trigger.
