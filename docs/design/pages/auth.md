# Page spec — Auth (sign in / create account)

Status: **v1.2 — implemented & verified (2026-11-18)**. Code: `src/pages/auth.tsx` + `src/providers/session-provider.tsx` (includes lock-free GoTrue session loading, local-scope multi-device sign-out, Forgot Password reset flow, Resend Confirmation email, and mobile email normalization).

Owner-facing summary: the only door into Taskmaster. Exactly two founder
accounts exist (Rohit Bag, Adarsh Singh Chauhan); registration is enforced by
the `private.founder_allowlist` gate in the `private.handle_new_user` trigger
— a stranger's signup is rejected **in the database**, before any write.

## Purpose & scope

- First screen a signed-out visitor sees; also the fallback for expired sessions.
- One card with two modes: **Sign in** and **Create account** (mode toggle, not separate routes — the router lands with the real pages milestone).
- Session guard lives in `App.tsx`: boot splash → (no session) auth page / (session) app.
- **Out of scope:** password reset (no SMTP configured yet), social login (permanently excluded), invites/guest accounts (permanently excluded), real app navigation (own milestone).

## Layout (both themes, responsive)

- Full-viewport backdrop: `src/assets/backgrounds/bg-light.webp` (light) / `bg-dark.webp` (dark), covered, slightly dimmed so the card pops.
- Centered card (max-w ~400–420px; on <640px full-width with 16–24px margins), surface = `bg-card`, radius/shadow per DESIGN-SYSTEM §5–6.
- Card header: brand lockup — `logo-full.png` on light, `logo-dark.png` on dark (CSS swap via `dark:` classes); word "Taskmaster" + tagline "Founder Operations Hub".
- Decorative mascot: rohit `pose-01-wave` (~96–120px) anchored to the card's top-right corner, overlapping the card edge slightly; purely decorative (`alt=""`, `aria-hidden`, non-interactive).
- Form fields stacked: (register only) Full name · Email · Password. Primary button full-width. Mode toggle as text button under the form ("New here? Create an account" / "Already set up? Sign in").
- No sidebar/nav on this screen.

## Behavior & states

1. **Boot (App-level)**: while `supabase.auth.getSession()` resolves, render a minimal centered splash (logo mark + subtle pulse) — never flash the form.
2. **Sign in**: `signInWithPassword`. Button shows spinner + is disabled while pending.
   - Success → session state flips, App renders the app view.
   - Failure mapping (friendly, never raw): `invalid_credentials` → "Wrong email or password."; `email_not_confirmed` → "Please confirm your email first — check your inbox."; network/other → "Something went wrong — try again."
3. **Create account**: `signUp` with `email`, `password`, and `options.data.full_name` (the trigger upserts `profiles.full_name` from that metadata, falling back to the allowlist display name).
   - If a session comes back → straight into the app.
   - If no session (email confirmation enabled) → success notice: "Account created — check your inbox to confirm, then sign in."
   - The allowlist rejection surfaces as a database/500 error from GoTrue: map **any** signUp failure to "Registration is limited to the two company founders." (+ keep console.error for diagnostics).
4. **Client validation** (zod + react-hook-form, before any network call): email format; password ≥ 8 chars; full name required (register only). Inline field errors below inputs.
5. **Signed-in placeholder app view**: until the real shell exists, render `TokenPreview` wrapped with a small floating "signed in as <name> · Sign out" chip (top-right). Sign out → `auth.signOut()` → guard flips back to the auth page.

## Data touched (verified against live schema 2026-11-16)

- `auth.users` via `supabase.auth` only. No direct reads.
- `profiles(id uuid PK, full_name text, email text, avatar_url text, phone text, created_at, updated_at)` — written only by the trigger.
- `organization_members(id, organization_id, user_id, role='founder', status='active', joined_at, created_at)` — written only by the trigger.
- `organizations(id, name, slug, timezone, default_currency, created_at, updated_at)` — read later by the shell (not required for this page beyond optional profile/org fetch).

## Security & correctness rules (binding)

- Anon key only; never log passwords, session tokens, or user metadata.
- No RLS workarounds; errors from RLS surface as generic failures.
- Error copy must not reveal whether an email is allowlisted beyond the friendly restricted-registration message.
- TypeScript strict, no `any`; all async paths handle loading + error states.

## Accessibility

- Every input has a real `<label>`; errors linked via `aria-describedby` + `aria-invalid`.
- Spinner buttons keep their accessible name; pending state disables submit.
- Focus order: name → email → password → submit → mode toggle.
- Works keyboard-only; meets DESIGN-SYSTEM §13.
