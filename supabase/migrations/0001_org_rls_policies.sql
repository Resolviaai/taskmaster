-- ============================================================================
-- 0001_org_rls_policies.sql
-- Uniform organization-member RLS for all org-scoped public tables.
--
-- Context: RLS is enabled on all 74 public tables but only 4 policies existed
-- (organizations / organization_members / profiles). With RLS on and no policy,
-- PostgreSQL denies EVERY row to EVERYONE — the app returns empty data even for
-- the two founders. This migration adds the minimal policy layer.
--
-- Design (2-founder org, per owner decision 2026-11-15):
--   * STANDARD tables: one policy, full CRUD via is_org_member(organization_id).
--   * FINANCIAL tables: SELECT/INSERT/UPDATE only — no DELETE policy, so
--     deletes are denied. Corrections happen as reversal/adjustment entries
--     (financial-safety rule; reversal flow arrives with the Finance module).
--   * APPEND-ONLY tables (activity/histories/logs/versions): SELECT/INSERT only.
--   * organizations / organization_members / profiles keep their existing
--     policies; org & membership management stays manual for now.
--
-- Idempotent: drops its own policies before creating them.
-- Reversible: drop the policies named below.
-- Existing grants/objects are not modified.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Security fix: post_journal_entry is SECURITY DEFINER and was callable by
--    anon over /rest/v1/rpc. Authenticated founders still need EXECUTE (the app
--    calls it after on-screen confirmation).
-- ---------------------------------------------------------------------------
revoke execute on function public.post_journal_entry(uuid) from anon;
revoke execute on function public.post_journal_entry(uuid) from public;

-- ---------------------------------------------------------------------------
-- 2) Policy groups
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  standard_skip text[] := array[
    'organizations','organization_members','profiles'          -- own policies
  ];
  financial_no_delete text[] := array[
    'payment_records','editor_payables','invoices','invoice_items',
    'payment_allocations','company_expenses','founder_transactions',
    'journal_entries','journal_lines','financial_accounts',
    'financial_categories','vault_items'
  ];
  append_only text[] := array[
    'task_activity','client_status_history','project_status_history',
    'vault_access_logs','vault_versions','ai_usage_logs'
  ];
  member_using text := 'public.is_org_member(organization_id)';
begin
  for r in
    select c.relname as table_name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and exists (
            select 1 from information_schema.columns ic
            where ic.table_schema = 'public'
              and ic.table_name   = c.relname
              and ic.column_name  = 'organization_id'
          )
      and not c.relname = any(standard_skip)
  loop
    if r.table_name = any(financial_no_delete) then
      -- SELECT / INSERT / UPDATE (no DELETE)
      execute format('drop policy if exists org_member_select_%I on public.%I;', r.table_name, r.table_name);
      execute format('drop policy if exists org_member_insert_%I on public.%I;', r.table_name, r.table_name);
      execute format('drop policy if exists org_member_update_%I on public.%I;', r.table_name, r.table_name);
      execute format('drop policy if exists org_member_all_%I on public.%I;',    r.table_name, r.table_name);
      execute format('create policy org_member_select_%I on public.%I for select to authenticated using (%s);', r.table_name, r.table_name, member_using);
      execute format('create policy org_member_insert_%I on public.%I for insert to authenticated with check (%s);', r.table_name, r.table_name, member_using);
      execute format('create policy org_member_update_%I on public.%I for update to authenticated using (%s) with check (%s);', r.table_name, r.table_name, member_using, member_using);

    elsif r.table_name = any(append_only) then
      -- SELECT / INSERT only (history is immutable)
      execute format('drop policy if exists org_member_select_%I on public.%I;', r.table_name, r.table_name);
      execute format('drop policy if exists org_member_insert_%I on public.%I;', r.table_name, r.table_name);
      execute format('drop policy if exists org_member_update_%I on public.%I;', r.table_name, r.table_name);
      execute format('drop policy if exists org_member_all_%I on public.%I;',    r.table_name, r.table_name);
      execute format('create policy org_member_select_%I on public.%I for select to authenticated using (%s);', r.table_name, r.table_name, member_using);
      execute format('create policy org_member_insert_%I on public.%I for insert to authenticated with check (%s);', r.table_name, r.table_name, member_using);

    else
      -- STANDARD: full CRUD for active org members
      execute format('drop policy if exists org_member_all_%I on public.%I;', r.table_name, r.table_name);
      execute format('drop policy if exists org_member_select_%I on public.%I;', r.table_name, r.table_name);
      execute format('drop policy if exists org_member_insert_%I on public.%I;', r.table_name, r.table_name);
      execute format('drop policy if exists org_member_update_%I on public.%I;', r.table_name, r.table_name);
      execute format('create policy org_member_all_%I on public.%I for all to authenticated using (%s) with check (%s);', r.table_name, r.table_name, member_using, member_using);
    end if;
  end loop;
end $$;

commit;

-- ============================================================================
-- VERIFY AFTER APPLYING (via MCP or SQL Editor):
--   select tablename, count(*) from pg_policies
--   where schemaname = 'public' group by 1 order by 2 desc;
--   -> every table (except none) should have >= 1 policy
--
--   select * from supabase_lints...  -- or re-run MCP get_advisors(security)
--   -> rls_enabled_no_policy should report 0 findings
-- ============================================================================
