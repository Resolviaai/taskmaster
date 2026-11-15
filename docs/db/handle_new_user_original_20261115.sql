-- ============================================================================
-- ARCHIVE (reference only — do NOT run)
-- private.handle_new_user() as it existed BEFORE migration 0002
-- (captured from the live database 2026-11-15, before replacement).
--
-- Purpose: makes migration 0002 fully reversible — restoring this definition
-- returns signup behavior to the pre-allowlist state:
--   * profile upsert on signup
--   * joins the signup as founder ONLY while Resolvia has zero members
--     (the flaw migration 0002 fixes: founder #2 would get no membership)
--
-- To reverse migration 0002:
--   1. Run this file (restores the original hook; trigger is untouched).
--   2. drop table if exists private.founder_allowlist;
-- ============================================================================

CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_org uuid;
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name'
    ),
    new.email
  )
  on conflict (id) do update
    set email = excluded.email;

  select id into v_org
  from public.organizations
  where slug = 'resolvia'
  for update;

  if v_org is not null and not exists (
    select 1
    from public.organization_members
    where organization_id = v_org
  ) then
    insert into public.organization_members (organization_id, user_id, role, status)
    values (v_org, new.id, 'founder', 'active');
  end if;

  return new;
end;
$function$;
