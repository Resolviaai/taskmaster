-- ============================================================================
-- 0009_founder_api_keys.sql
-- Cryptographically Secure Founder API Keys for REST, MCP & CLI Integrations
--
-- Security Invariants:
--   1) Plaintext secret keys (tm_live_...) are NEVER stored in the database.
--   2) Only SHA-256 hash (key_hash) and safe prefix (e.g. tm_live_a1b2...) are persisted.
--   3) RLS ensures each founder can only see and manage their own API keys.
--   4) No hard DELETE policy — keys are soft-revoked via revoked_at timestamp.
--   5) RPC verify_founder_api_key validates key active status AND founder allowlist.
-- ============================================================================

begin;

create table if not exists public.api_keys (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  name            text not null,
  key_prefix      text not null,
  key_hash        text not null unique,
  scopes          text[] not null default array['read', 'write']::text[],
  last_used_at    timestamp with time zone,
  revoked_at      timestamp with time zone,
  created_at      timestamp with time zone not null default now(),
  constraint api_keys_name_len check (char_length(trim(name)) >= 2)
);

create index if not exists idx_api_keys_hash on public.api_keys (key_hash) where revoked_at is null;
create index if not exists idx_api_keys_user on public.api_keys (user_id, created_at desc);

-- Enable Row Level Security
alter table public.api_keys enable row level security;

-- Authenticated founders can read their own keys
drop policy if exists api_keys_select on public.api_keys;
create policy api_keys_select on public.api_keys
  for select
  to authenticated
  using (user_id = auth.uid());

-- Authenticated founders can create keys for themselves in their active organization
drop policy if exists api_keys_insert on public.api_keys;
create policy api_keys_insert on public.api_keys
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.org_members
      where org_members.organization_id = api_keys.organization_id
        and org_members.user_id = auth.uid()
        and org_members.status = 'active'
    )
  );

-- Authenticated founders can update their own keys (rename or revoke)
drop policy if exists api_keys_update on public.api_keys;
create policy api_keys_update on public.api_keys
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- NO DELETE POLICY: Hard deletes forbidden. Revocation only.

-- Security definer verification function used by Supabase Edge Functions / API layer
create or replace function public.verify_founder_api_key(p_key_hash text)
returns table (
  key_id          uuid,
  user_id         uuid,
  organization_id uuid,
  user_email      text,
  key_name        text,
  scopes          text[]
)
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_rec record;
begin
  select
    k.id,
    k.user_id,
    k.organization_id,
    u.email,
    k.name,
    k.scopes
  into v_rec
  from public.api_keys k
  join auth.users u on u.id = k.user_id
  join private.founder_allowlist f on lower(f.email) = lower(u.email)
  join public.org_members m on m.organization_id = k.organization_id and m.user_id = k.user_id
  where k.key_hash = p_key_hash
    and k.revoked_at is null
    and m.status = 'active';

  if v_rec.id is not null then
    -- Record usage timestamp asynchronously without locking
    update public.api_keys
    set last_used_at = now()
    where id = v_rec.id;

    key_id          := v_rec.id;
    user_id         := v_rec.user_id;
    organization_id := v_rec.organization_id;
    user_email      := v_rec.email;
    key_name        := v_rec.name;
    scopes          := v_rec.scopes;
    return next;
  end if;

  return;
end;
$$;

commit;
