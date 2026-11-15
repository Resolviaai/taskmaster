-- ============================================================================
-- 0002_two_founder_registration.sql
-- Founder-only registration, enforced at the database level.
--
-- Per BUILD-BRIEF.md §2 and owner modification #1 (2026-11-15):
--   * ONLY pre-authorized founder emails may register. All other identities
--     are rejected BEFORE any data is written (the signup itself fails).
--   * Concurrency-safe: the organizations row is locked FOR UPDATE while the
--     membership row is inserted, and the UNIQUE constraint
--     organization_members_organization_id_user_id_key (verified existing)
--     plus ON CONFLICT DO NOTHING makes the insert idempotent under races.
--   * No third account is possible: the allowlist contains exactly two emails
--     and Supabase Auth already enforces email uniqueness per account.
--   * Belt-and-suspenders manual step AFTER both founders register: turn off
--     "Allow new users to sign up" in Dashboard → Authentication (config, not SQL).
--
-- The allowlist lives in the `private` schema, which is NOT exposed through
-- PostgREST (verified: anon/authenticated have no USAGE on private) and holds
-- no secrets — only email identifiers and display names.
--
-- Reversible: drop the allowlist table and restore the original hook
-- (archived at docs/db/handle_new_user_original_20261115.sql).
-- Idempotent: allowlist insert uses ON CONFLICT DO NOTHING; function is
-- CREATE OR REPLACE with an identical signature, so the trigger
-- on_auth_user_created keeps working unchanged.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Founder allowlist (schema-qualified `private`; not visible to the API)
-- ---------------------------------------------------------------------------
create table if not exists private.founder_allowlist (
  email        text primary key check (email = lower(email)),
  display_name text not null,
  added_at     timestamptz not null default now()
);

-- Seed the two authorized founders (lowercase emails; CHECK enforces it).
insert into private.founder_allowlist (email, display_name) values
  ('rohitbag959@gmail.com', 'Rohit Bag'),
  ('aakash12609@gmail.com', 'Adarsh Singh Chauhan')
on conflict (email) do nothing;

-- ---------------------------------------------------------------------------
-- 2) Replace the signup hook (same signature -> existing trigger untouched)
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_org  uuid;
  v_name text;
begin
  -- (a) ALLOWLIST GATE — reject before any write. An exception here aborts
  --     the signup transaction, so the auth account itself is not created.
  select a.display_name
    into v_name
  from private.founder_allowlist a
  where a.email = lower(new.email);

  if v_name is null then
    raise exception 'Registration is restricted to the company founders.'
      using errcode = 'insufficient_privilege'; -- 42501
  end if;

  -- (b) Profile — same upsert as the original hook, plus the allowlist
  --     display name as a fallback when the signup form provides no name.
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name',      ''),
      v_name
    ),
    new.email
  )
  on conflict (id) do update
    set email      = excluded.email,
        updated_at = now();

  -- (c) Org membership — row lock serializes concurrent signups; the unique
  --     (organization_id, user_id) constraint + DO NOTHING makes re-runs and
  --     races idempotent. Any allowlisted founder always joins (fixes the old
  --     "only when org has zero members" flaw that stranded founder #2).
  select id into v_org
  from public.organizations
  where slug = 'resolvia'
  for update;

  insert into public.organization_members (organization_id, user_id, role, status)
  values (v_org, new.id, 'founder', 'active')
  on conflict (organization_id, user_id) do nothing;

  return new;
end;
$$;

commit;

-- ============================================================================
-- VERIFY AFTER APPLYING (via MCP):
--   select email, display_name from private.founder_allowlist;  -- 2 rows
--   select pg_get_functiondef('private.handle_new_user()'::regprocedure);
--     -> body must contain founder_allowlist gate BEFORE the profile insert
--   Dry-run (inside a transaction that is rolled back): insert a synthetic
--   auth.users row with a non-allowlisted email -> must raise 42501; with an
--   allowlisted email -> profile + active founder membership created; then
--   ROLLBACK so nothing persists.
-- ============================================================================
