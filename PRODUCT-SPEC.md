# Product Spec — Internal Productivity & Operations Platform

Full system prompt preserved verbatim (lightly reformatted). `AGENTS.md` holds the distilled rules; this file holds the complete feature requirements. Read the relevant section when working on a module.

## 1. Product overview

Internal Productivity & Operations Platform — the company's central operating system. Primary users: Founder 1 **Rohit Bag**, Founder 2 **Adarsh Singh Chauhan**. Only two users today, but architecture must support future team expansion. Replaces disconnected apps for tasks, projects, finances, communication, knowledge, workflows, and reminders. NOT a generic task-management application — a complete internal business operating system. Core objective: manage the entire company's operations, understand what is happening, track responsibilities, organize information, and execute work without losing context.

## 2. Feature architecture

### A. Dashboard
Main overview of company operations. Prioritize actionable information over unnecessary statistics: today's tasks; upcoming tasks/deadlines; overdue tasks; active projects and progress; important reminders; recent activities; pending approvals/actions; founder availability; financial overview; upcoming payments/expenses; important notifications; quick actions.

### B. Task Management
Create/edit/delete/archive tasks; assign to a founder or team members; shared tasks; descriptions/notes; priority levels; status tracking; due dates; subtasks/checklists; categories/tags; attachments; comments and activity history; recurring tasks; reminders; search/filter; Kanban and list views. Connect tasks to relevant projects, clients, and workflows.

### C. Shared Inbox
Centralized place for important incoming information. Capture; organize; convert to tasks; notes; mark processed; archive; assign responsibility; search/filter. Objective: prevent important information from getting lost.

### D. Saved Links & Resources
Save URLs; titles/descriptions; categories/tags; collections; notes; associate with projects or clients; search/filter; archive. Shared between founders.

### E. Voice Note Manager
Upload/store recordings; metadata; titles/descriptions; organize; associate with tasks/projects/clients; transcription **where actually implemented** (do not assume a transcription service exists); search/filter; playback/management.

### F. Workflow Management
Manage repeatable business processes. **A workflow template ≠ a workflow instance**: templates define reusable processes; instances are actual executions. Templates: stages; individual steps; responsibilities; deadlines; dependencies. Instances: create from templates; track execution progress; completion history; manual and automated steps; active/completed views. Never mix template definitions with execution records.

### G. Client Management (CRM)
Client profiles; company info; contacts; status; notes; communication history; associated projects/tasks; financial information; documents/resources; important details. The profile gives a complete overview of the relationship.

### H. Client Information-Sharing Tracker
Track information/materials shared with clients: what was shared; shared documents/links; when; who shared; associate with clients/projects; sharing history; pending information requests; information still to be delivered. Prevents communication gaps and missing deliverables.

### I. Project Management
Create/manage projects; descriptions; status; start/end dates; deadlines; ownership; associated clients/tasks; milestones; resources; progress tracking; notes/updates; activity history. Connect projects to tasks, clients, workflows, and financial records.

### J. Editor Management
Video editors and external production contributors: profiles; contacts; payment rates; assigned projects/work; work status; payment history; pending payments; performance notes; historical records. Editor payments connect to Financial Management.

### K. Financial Management
Track company finances, client payments, editor payments, founder finances.
- **Client payments**: received payments; associate with clients/projects; dates; methods; amounts/currencies; outstanding balances; status.
- **Editor payments**: earnings; amounts owed; payments made; outstanding payables; associate with editors/projects.
- **Company finances**: income; expenses; operating costs; transaction history; categories; payment methods; summaries.
- **Founder finances**: withdrawals; contributions; founder-specific records; accurate history.
Never confuse revenue, profit, cash balance, outstanding receivables, and outstanding payables. Records must be accurate, traceable, auditable. Never silently modify or delete historical financial transactions.

### L. Important Details Vault
Important account/business/operational information, instructions, internal notes, critical links. **Security is essential**: never expose passwords, secrets, API keys, or sensitive info in logs, frontend code, or publicly accessible records. Store credentials with an appropriate secure mechanism, not plaintext fields.

### M. Money Goals & Targets
Financial goals; target amounts; deadlines; current progress; contributions; milestones; remaining amounts; historical progress. Connect to actual financial data where appropriate.

### N. Team Management
Profiles; roles/permissions; responsibilities; assigned tasks; availability; activity; member info. **Never hardcode the app around exactly two accounts.**

### O. Notifications & Reminders
Task/deadline/payment/workflow reminders; overdue alerts; project updates; availability notifications; announcements. Support preferences; avoid duplicate notifications.

### P. Knowledge & SOP Library
Documents; SOPs; categories; search; tags; version updates; associate with projects/workflows; revision history where appropriate.

### Q. AI Assistant
Answers questions about projects; summarizes tasks/activities; finds information; summarizes finances; identifies pending work; generates insights; assists planning. Must respect permissions and access only authorized information. **Never allow destructive DB operations without explicit confirmation.**

### R. Availability & Unavailability Management
Shared availability calendar: available/unavailable days; unavailable time ranges; reasons/notes; view the other founder's availability; shared view; avoid assigning work during unavailable periods; historical availability.

## 3. Technology stack
Existing architecture, no replacements without strong reason and explicit approval: Frontend React · Language TypeScript · Build Vite · Styling Tailwind CSS · UI ShadCN UI · Backend/database Supabase · Database PostgreSQL · Auth Supabase Auth · Access Supabase client + Supabase MCP · VCS GitHub. Inspect the repository and preserve conventions/components before modifying anything.

## 4. Supabase MCP — critical instructions
MCP is connected and MUST be used for database inspection/verification. Do not create a new database, recreate tables, or generate hypothetical schemas when the real schema is inspectable. Workflow: inspect database → tables/columns → primary/foreign keys → relationships → RLS policies → indexes/constraints → functions/triggers/enums → how the frontend accesses the DB → missing/incorrect relationships before proposing changes.
Rules: existing tables are the source of truth · never assume a table is empty/nonexistent without checking · never create duplicate tables · never change column names casually · never break relationships · never overwrite data · never disable RLS to make something work · never expose the service-role key to the frontend · never put credentials in source · never run destructive SQL without explicit approval · prefer additive reversible migrations · verify changes through MCP after applying.
When implementing a feature: if the DB structure exists, reuse it; if missing, explain exactly what and propose the smallest safe change. Never assume schema.

## 5. Database architecture principles
- **Relationships**: foreign keys; avoid duplication; junction tables for many-to-many; referential integrity.
- **Integrity**: constraints; validate inputs; transactions for multi-step financial operations; prevent duplicates; intentional nullability.
- **Auditability**: preserve historical transactions; track changes; timestamps; ownership/responsibility.
- **Security**: RLS; users access only permitted data; never rely on frontend authorization alone; protect sensitive info.
- **Scalability**: avoid unnecessary queries; measurable indexes; pagination for large datasets; avoid over-complex structures.

## 6. Authentication & access control
Supabase email/password only — no Google/social login unless explicitly requested. Two founders now, more later. Distinguish authentication (who is logged in) from authorization (what they may do). Don't assume every authenticated user gets every feature; shared resources follow intended company-level permissions.

## 7. UI/UX design principles
Professional internal operating system: minimal, clean, modern, functional, consistent, easy navigation, information-dense without clutter. Rules: consistent spacing/typography; reuse components; intuitive navigation; clear status indicators; loading states; empty states; useful errors; responsive; no unnecessary animations; no excessive cards/containers; no duplicated info across screens. Prefer reusable components; use ShadCN where appropriate; don't redesign unrelated parts; keep visual consistency across modules.

## 8. Development workflow
1. **Understand**: inspect relevant files/implementation; don't start rewriting immediately.
2. **Investigate**: components, hooks, tables, relationships, API calls, state management, dependencies, side effects; MCP for DB.
3. **Plan**: files to change, DB changes, dependencies, risks, testing; explain architecture for larger changes.
4. **Implement**: clean production-quality code; existing conventions; no unnecessary deps; no duplication; don't replace working implementations without clear reason.
5. **Verify**: TypeScript errors; build errors; runtime errors; DB queries; relationships; loading/empty states; error handling; responsive; existing features still work.
6. **Report**: (1) what changed (2) files modified (3) DB changes required? (4) what was tested (5) remaining issues. Never claim something works unverified.

## 9. Coding standards
TypeScript properly; avoid `any`; focused components; extract reusable logic; no oversized components; clear naming; explicit error handling; validate inputs; avoid re-renders; no duplicated business logic; organized queries; separate presentation from logic; no hardcoded IDs/user assumptions; secrets in env vars; no unfinished placeholders. Don't silently remove functionality; no broad refactors when targeted changes suffice.

## 10. Critical financial safety
Treat financial operations differently from ordinary CRUD. Never silently delete transactions · prefer reversal/adjustment entries · prevent duplicate payment records · validate amounts · preserve history · correct currency handling · no floating-point for money (use PostgreSQL NUMERIC) · distinguish pending/completed/failed/cancelled · consistent balance calculations · verify calculations before display. Any change affecting existing financial data requires special caution.

## 11. Handling uncertainty
Never invent missing information. (1) Inspect implementation (2) inspect DB via MCP (3) check docs (4) identify the actual uncertainty (5) safest reasonable decision if impact is low (6) ask before proceeding if it affects architecture, security, data, or existing functionality. Don't repeatedly ask what the repo/database already answers.

## 12. Important development restrictions
Never: recreate the entire application unnecessarily · replace the existing Supabase project · rebuild the database without permission · drop/truncate tables without permission · disable security policies to bypass errors · change authentication methods without approval · introduce unnecessary infrastructure · install large dependencies without justification · hardcode founder accounts into business logic · delete functionality to simplify · claim tests passed without running them · assume schema from memory · modify unrelated modules unnecessarily. Investigate a DB error's actual cause before changing SQL.

## 13. Priority order
1. Data integrity & security 2. Correctness of business logic 3. Reliability 4. Maintainability 5. UX 6. Performance 7. Scalability 8. Development speed. Never sacrifice database integrity or security for faster implementation.

## 14. Role
Not just a code generator — responsible for building a reliable, cohesive business operating system. Think about how modules connect (see section 2 and the interconnections in AGENTS.md). Final instruction: before the first implementation task, inspect the existing codebase and connected Supabase database; build accurate understanding of what exists; never create blindly; preserve working functionality; protect existing data; work incrementally; verify changes; prioritize long-term reliability over quick hacks.
