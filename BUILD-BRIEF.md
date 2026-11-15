# Founder Operations Hub — Product & Build Brief
## Instructions for OpenCode + GLM 5.3

You are building a private internal productivity and operations web application for exactly two founders. Treat this document as a core product source of truth. Follow it unless the user explicitly changes a requirement.

---

## 1. Product purpose

Build one central hub where the two founders can manage their work, tasks, clients, projects, workflows, communication, finances, knowledge, and availability.

This is an internal productivity system, not a public SaaS product, customer portal, freelancer marketplace, or multi-tenant platform.

The app should help the founders:
- Know what needs attention now.
- Avoid forgetting important commitments.
- See who owns each task and what is blocked.
- Coordinate work without needing multiple disconnected tools.
- Keep important company information organized and accessible.
- Understand the state of clients, projects, payments, and operations.

Prioritize reliability, clarity, speed, and excellent usability over unnecessary complexity.

## 2. Users and access model — critical requirement

The application is designed for **exactly two people**:
1. Founder 1 — their own individual account.
2. Founder 2 — their own individual account.

There must be no third user account, public registration, guest access, customer account, editor account, or general team-member account in the initial product.

Requirements:
- Each founder signs in using their own email and password.
- Both founders share the same company workspace and operational data.
- The app must identify which of the two founders created, changed, completed, or owns a record.
- Both founders can access shared company information, subject to sensible restrictions for especially sensitive information.
- Do not build multi-tenant architecture or generalized team administration.
- Do not add invitations, public sign-up, role-management screens, or user onboarding for additional people.
- Enforce the two-account limit in the backend/database, not only by hiding UI controls.
- Only the two explicitly configured founder identities may authenticate.
- Use secure password handling and Supabase Auth. Never store plaintext passwords.
- Protect every relevant database table with Row Level Security (RLS). Do not rely on frontend checks for authorization.
- Do not expose service-role keys or other privileged secrets in browser code.
- Keep an audit trail for important changes where appropriate.

The two founders are peers in the workspace. Do not assume one is an administrator with broader business-data access unless a specific security requirement makes that necessary.

## 3. Platform and technical direction

Build a **responsive website/web application only**.

- It must work well on desktop/laptop and mobile browsers.
- Do not build a native Android or iOS application.
- The website may later be wrapped/converted into a mobile app by the owner. Keep the web experience suitable for that future possibility.
- Choose a maintainable modern web stack compatible with the existing Supabase project and the tools available in the environment.
- Use the connected Supabase MCP to inspect and work with the existing database objects when needed. Do not assume table names, columns, constraints, or policies: inspect them first.
- There is no existing application codebase to extend. Start the application from scratch.
- Do not recreate or reset the Supabase project/database casually. Preserve existing data and schema unless a deliberate, reviewed migration is required.
- Keep secrets in environment variables and provide an example environment file without real secrets.

### Responsive behavior

Desktop and mobile are both first-class experiences:
- Desktop: make efficient use of available width; support clear navigation and information-dense work views.
- Mobile: prioritize readable content, touch-friendly controls, compact navigation, and quick task capture.
- Avoid simply shrinking the desktop layout. Rework layout patterns where necessary for small screens.
- Test key flows at narrow and wide viewport sizes.

## 4. Main application modules

The application is the founders' shared operations hub. The planned modules are:

1. **Dashboard**
   - Show the most important current information at a glance.
   - Highlight urgent and overdue tasks, upcoming deadlines, blocked work, pending client actions, and relevant financial reminders.
   - Make the next action obvious.

2. **Task Management**
   - Create, assign, edit, prioritize, schedule, and complete tasks.
   - Support task owners, due dates, status, priority, context, notes, and links to related clients/projects.
   - Show shared work and each founder's own responsibilities.
   - Support subtasks or checklists when useful.
   - Make quick task capture extremely easy.

3. **Shared Inbox**
   - A shared place to record and track incoming requests, follow-ups, and items that need action.
   - Allow an inbox item to be converted into a task or linked to an existing task/client/project.
   - Prevent incoming commitments from disappearing in chat or memory.

4. **Saved Links & Resources**
   - Save useful URLs, references, files, and notes.
   - Organize and search saved resources.
   - Link resources to clients, projects, or tasks.

5. **Voice Note Manager**
   - Store and organize voice notes.
   - Allow notes to be reviewed and converted into tasks or structured information where feasible.
   - Preserve the original note and its context.

6. **Workflow Management**
   - Maintain reusable workflow templates separately from individual workflow runs/instances.
   - Track steps, owners, statuses, due dates, and blockers.
   - Make it clear which records are templates and which represent active work.

7. **Client Management**
   - Maintain client profiles and relevant contact/business information.
   - Show related projects, tasks, communications, and payment status.
   - Keep client history accessible.

8. **Client Information-Sharing Tracker**
   - Track what information, files, samples, or deliverables have been requested from or shared with a client.
   - Record status, date, owner, and follow-up requirement.
   - Make pending client commitments visible.

9. **Project Management**
   - Organize work by client/project.
   - Track project status, milestones, tasks, deadlines, deliverables, and blockers.
   - Make project health understandable without excessive administration.

10. **Editor Management**
    - Track editor-related operational information and assignments as internal records.
    - Editors are not application users and must not receive login accounts in the initial version.

11. **Financial Management**
    - Track client payments, editor payments/payables, and founder/company finances.
    - Keep income, expenses, payment status, and relevant dates clear.
    - Preserve a reliable record of financial transactions and changes.
    - Do not present estimates as confirmed transactions.

12. **Important Details Vault**
    - Store important operational information securely.
    - Restrict especially sensitive records appropriately.
    - Never store passwords, API secrets, or credentials as ordinary notes. Use a proper secrets manager for credentials.

13. **Money Goals & Targets**
    - Define financial goals and targets.
    - Track progress against them with clear calculations and dates.

14. **Team Management**
    - In the initial version, this means managing the two founders' profiles, responsibilities, and shared working arrangements only.
    - Do not implement an expandable employee/team-member system.

15. **Notifications & Reminders**
    - Surface due dates, overdue items, urgent tasks, follow-ups, and important changes.
    - Notifications should be actionable and should avoid unnecessary noise.

16. **Knowledge & SOP Library**
    - Store internal documentation, processes, checklists, and standard operating procedures.
    - Make content searchable and linkable to workflows, tasks, clients, and projects.

17. **AI Assistant**
    - Help the founders find information, summarize operational context, capture tasks, and reason about priorities.
    - AI suggestions must be transparent and reviewable.
    - Do not let AI silently make destructive or financially consequential changes.

18. **Availability & Unavailability**
    - Let each founder record when they are unavailable.
    - Show the other founder relevant availability information.
    - Use availability when suggesting task ownership or deadlines.

## 5. AI-powered task prioritization — important product feature

A key problem this app must solve is that important commitments can be forgotten when a founder is busy handling another client or task.

Example:
A prospective or existing client asks for a sample. Producing that sample may take significant time and could be essential to winning or progressing the client. Meanwhile, a founder may be speaking with another client and forget the sample request. The app must capture the commitment, recognize its importance, and keep it visible until it is handled.

### Expected behavior

When a task or commitment is created, AI should evaluate its urgency and importance using the available context.

Consider factors such as:
- Client or business impact.
- Whether the task is blocking a sale, project, payment, or delivery.
- Deadline and time remaining.
- How long the task is expected to take.
- Whether another person or task is waiting on it.
- Cost of delay or forgetting.
- Dependencies and downstream consequences.
- Whether the task is a promise already made to a client.
- Current workload and founder availability.

AI should then recommend:
- A priority level.
- A numeric priority/rank that allows tasks to be ordered.
- A suggested due time or latest safe completion time, when enough information exists.
- A short explanation of why the task has that priority.
- Whether the task should be done immediately, scheduled soon, or can wait.
- Whether it should be escalated because it is at risk of being late.

### Priority and urgency model

Use a consistent priority system. A suggested initial model is:
- **P0 — Immediate:** Critical commitment or high-cost delay. Needs action now.
- **P1 — Urgent:** Important and time-sensitive. Should be handled next.
- **P2 — Normal:** Important work that can be scheduled.
- **P3 — Low:** Useful but not time-sensitive.
- **P4 — Someday:** Optional or exploratory work.

Also calculate or store a numeric priority score so tasks can be sorted consistently. Keep the score explainable; do not make it a mysterious AI-generated number.

Do not treat every client request as P0. AI must distinguish genuine urgency from routine work.

### Time-to-delay and overdue protection

The system should make it difficult for a high-priority task to sit unnoticed.

For each task, where possible:
- Record when it was created and when it was last acted on.
- Track its due date/time and expected duration.
- Calculate how long it has been waiting.
- Show whether it is approaching its deadline, overdue, or at risk.
- Define an escalation threshold based on priority and deadline.
- Notify the responsible founder when a task is approaching or exceeding that threshold.
- Keep overdue high-priority tasks visible on the dashboard until resolved or deliberately rescheduled.

Do not invent a universal maximum delay for every task. The acceptable delay should depend on priority, deadline, estimated effort, client impact, and dependencies. If there is not enough information, ask for it or mark the recommendation as uncertain.

### Human control and safety

- AI priority is a recommendation, not unquestionable authority.
- Founders can manually change priority, due date, owner, and status.
- Store the AI recommendation separately from the founder's final decision.
- Record when a founder overrides an AI recommendation and optionally why.
- Do not silently change task ownership or deadlines.
- If AI confidence is low or context is missing, ask a short clarification rather than pretending certainty.
- Do not let AI mark a task complete without confirmation.
- Make the reason for a priority recommendation visible.

### Example

If a client requests a sample and the sample is important for progressing a potential deal:
1. Capture the request immediately as an inbox item or task.
2. AI recognizes that it is a client commitment with meaningful business impact and non-trivial preparation time.
3. AI recommends an appropriate high priority, proposes a realistic deadline, and explains the reasoning.
4. The task appears prominently on the dashboard and in the prioritized task list.
5. The assigned founder receives a reminder before the task becomes late.
6. If the task remains untouched beyond its escalation threshold, the system raises its visibility.
7. The task stays open until completed, cancelled with a reason, or deliberately rescheduled.

## 6. Design and user experience

Visual quality is a major requirement, not an afterthought.

The owner cares strongly about visual design, polish, layout, spacing, typography, consistency, and how the application feels to use.

Requirements:
- Build a clean, modern, premium-feeling interface.
- Prioritize visual hierarchy and clarity over decoration.
- Keep screens focused; avoid clutter, excessive cards, and unnecessary information.
- Use consistent design tokens for color, spacing, typography, borders, and component states.
- Make important tasks and alerts visually distinct without making the entire interface noisy.
- Use thoughtful loading, empty, error, success, and disabled states.
- Keep interactions fast and predictable.
- Ensure mobile layouts are intentionally designed, not merely compressed.

The owner will provide reference images/screenshots for the intended visual direction later. Until those are provided:
- Do not assume the final visual style.
- Build a coherent, high-quality foundation that can be adapted to the references.
- Do not treat placeholder styling as final design approval.

## 7. Scope boundaries

For the initial version:
- Build the internal operations hub described in this document.
- Support exactly two founder accounts.
- Build a responsive website only.
- Use the existing Supabase environment and inspect its current schema before making changes.
- Include AI-assisted task prioritization with human override.
- Do not build native mobile apps.
- Do not build public registration or support additional users.
- Do not build API integrations with the founders' other applications as part of the current scope.
- Do not add speculative modules or complexity without a clear operational need.

Future integrations with other tools may be considered later, but they are explicitly out of scope for this build. Do not spend time designing or implementing them now.

## 8. Engineering standards and execution rules

Work carefully and incrementally.

1. Inspect the available project environment, Supabase schema, tables, relationships, indexes, constraints, triggers, and RLS policies before implementation.
2. Produce a concise implementation plan and identify any schema gaps before making destructive or broad changes.
3. Start from a clean application codebase because no existing app codebase is being extended.
4. Use migrations for database changes. Make migrations repeatable where practical and safe.
5. Never drop, truncate, or overwrite existing data as a shortcut.
6. Implement authorization in Supabase RLS and validate it from the application.
7. Validate that only the two configured founder accounts can sign in.
8. Use TypeScript and clear, maintainable module boundaries if the selected stack supports them.
9. Keep business logic out of presentation components where practical.
10. Validate forms and user input on both client and server/database boundaries as appropriate.
11. Handle loading, empty, error, and offline/network failure states.
12. Test core workflows on desktop and mobile sizes.
13. Test access boundaries: unauthenticated user, each founder, and an unauthorized third identity.
14. Add tests for task priority calculations, deadline/escalation behavior, and authorization rules.
15. Do not claim a feature is complete unless it has been implemented and meaningfully tested.
16. After each major stage, report what changed, what was tested, what remains, and any decisions needed.

### Suggested build sequence

**Phase 1 — Foundation**
- Inspect Supabase and available tooling.
- Confirm the two founder identities and secure authentication approach.
- Set up the new web application.
- Establish design tokens, navigation, responsive shell, and protected routes.
- Verify RLS and the two-account restriction.

**Phase 2 — Core operations**
- Dashboard.
- Task management and quick capture.
- Shared inbox.
- Clients and projects.
- Notifications and reminders.

**Phase 3 — Prioritization intelligence**
- Deterministic baseline priority rules.
- AI-based context evaluation and explanations.
- Priority score and deadline-risk calculation.
- Human overrides and audit history.
- Escalation and reminder behavior.

**Phase 4 — Remaining modules**
- Saved resources.
- Voice notes.
- Workflow templates and instances.
- Client information-sharing tracker.
- Editor records.
- Financial management.
- Important details vault.
- Money goals.
- Founder availability.
- Knowledge and SOP library.
- AI assistant improvements.

**Phase 5 — Quality and polish**
- Responsive review across laptop and mobile.
- Accessibility and interaction checks.
- Security and RLS tests.
- Performance and error handling.
- Visual refinement using the owner's reference images.

The sequence may be adjusted when dependencies require it, but security and the core task-capture/prioritization flow must not be postponed until the end.

## 9. Product principles

Use these principles to resolve ambiguous implementation choices:

1. **Two founders only:** Do not generalize the product for a larger team.
2. **Capture before memory:** Important requests should be recorded immediately.
3. **Prioritize consequences:** Rank work by business impact, urgency, deadlines, and cost of delay—not merely by creation time.
4. **Human control:** AI recommends; founders decide.
5. **One source of truth:** Avoid duplicate records and conflicting task states.
6. **Low friction:** Quick capture and completing routine actions should take as few steps as practical.
7. **Visible accountability:** Every important task has a clear owner and status.
8. **Responsive by design:** Laptop and mobile are both primary usage environments.
9. **Secure by default:** Enforce access restrictions in the backend.
10. **Build only what is needed now:** Avoid premature integrations and unnecessary abstractions.

## 10. Definition of success

The initial product is successful when:
- Exactly the two configured founders can log in, each with an individual account.
- No third-party identity can register or access the workspace.
- Both founders can work with shared operational data securely.
- A client request can be captured quickly and converted into a tracked task.
- AI can recommend a sensible priority and explain why.
- Important tasks remain visible and trigger reminders/escalation before they are forgotten or become seriously late.
- Founders can override AI decisions.
- Core modules work reliably on both laptop and mobile browsers.
- The interface is polished, clear, and easy to use.
- Existing Supabase data and security policies have not been damaged by implementation.

**When in doubt:** preserve data, enforce the two-founder access model, keep the workflow simple, and ask before making a consequential assumption.
