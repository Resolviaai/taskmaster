-- ============================================================================
-- 0007_founder_auth_and_membership_sync.sql
-- Synchronizes founder authentication, email confirmation, and organization memberships.
--
-- Root Cause Addressed:
-- 1. Accounts created prior to migration 0002 or via invitations were missing
--    from public.organization_members because the legacy handle_new_user() hook
--    only inserted a member when organization_members had 0 rows.
-- 2. Unconfirmed emails in auth.users (due to Supabase email quotas or rate limits)
--    cause GoTrue to reject password logins with 400 'Invalid login credentials'.
-- 3. Adds public.ensure_founder_membership() SECURITY DEFINER RPC allowing
--    authenticated allowlisted founders to self-heal their workspace link automatically.
-- ============================================================================

begin;

-- 1. Confirm emails for the two founders so password sign-in is immediately unlocked
update auth.users
set email_confirmed_at = coalesce(email_confirmed_at, now())
where lower(email) in ('rohitbag959@gmail.com', 'aakash12609@gmail.com');

-- 2. Ensure both founders exist in public.profiles
insert into public.profiles (id, full_name, email)
select u.id,
       coalesce(
         nullif(u.raw_user_meta_data ->> 'full_name', ''),
         nullif(u.raw_user_meta_data ->> 'name', ''),
         a.display_name
       ),
       u.email
from auth.users u
join private.founder_allowlist a on lower(a.email) = lower(u.email)
where lower(u.email) in ('rohitbag959@gmail.com', 'aakash12609@gmail.com')
on conflict (id) do update
  set email = excluded.email,
      updated_at = now();

-- 3. Ensure both founders have active memberships in the Resolvia organization
insert into public.organization_members (organization_id, user_id, role, status)
select o.id, u.id, 'founder', 'active'
from public.organizations o
cross join auth.users u
where o.slug = 'resolvia'
  and lower(u.email) in ('rohitbag959@gmail.com', 'aakash12609@gmail.com')
on conflict (organization_id, user_id) do update
  set status = 'active',
      role = 'founder';

-- 4. Create idempotent self-healing RPC for authenticated allowlisted founders
create or replace function public.ensure_founder_membership()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_user_id uuid;
  v_email   text;
  v_org_id  uuid;
  v_name    text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    return jsonb_build_object('success', false, 'error', 'unauthenticated');
  end if;

  select lower(email) into v_email
  from auth.users
  where id = v_user_id;

  select a.display_name into v_name
  from private.founder_allowlist a
  where a.email = v_email;

  if v_name is null then
    return jsonb_build_object('success', false, 'error', 'not_allowlisted');
  end if;

  select id into v_org_id
  from public.organizations
  where slug = 'resolvia'
  limit 1;

  if v_org_id is null then
    return jsonb_build_object('success', false, 'error', 'org_not_found');
  end if;

  -- Ensure profile
  insert into public.profiles (id, full_name, email)
  values (v_user_id, v_name, v_email)
  on conflict (id) do update
    set full_name = coalesce(public.profiles.full_name, excluded.full_name),
        email = excluded.email;

  -- Ensure membership
  insert into public.organization_members (organization_id, user_id, role, status)
  values (v_org_id, v_user_id, 'founder', 'active')
  on conflict (organization_id, user_id) do update
    set status = 'active', role = 'founder';

  return jsonb_build_object('success', true, 'organization_id', v_org_id);
end;
$$;

grant execute on function public.ensure_founder_membership() to authenticated;

commit;
