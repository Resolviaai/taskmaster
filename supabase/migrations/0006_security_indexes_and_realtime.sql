-- ============================================================================
-- 0006_security_indexes_and_realtime.sql
-- Production hardening, hot-path query indexes, and Realtime publication:
--   1) Harden `public.post_journal_entry(uuid)` to enforce active org membership
--      (`public.is_active_org_member(v_org_id, auth.uid())`) in addition to balanced-line checks.
--   2) Add composite hot-path indexes matched to live app queries across all 18 modules.
--   3) Idempotently add `public.notifications` to `supabase_realtime` so co-founder
--      mascot notifications arrive live in <1s.
--
-- Safety:
--   * Purely additive and idempotent (safe to re-run).
--   * Zero destructive DDL.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Harden public.post_journal_entry(uuid) with active org-member check
-- ---------------------------------------------------------------------------
create or replace function public.post_journal_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_org_id       uuid;
  v_status       text;
  v_line_count   integer;
  v_total_debit  numeric;
  v_total_credit numeric;
begin
  if auth.uid() is null then
    raise exception 'Authentication required to post journal entries.'
      using errcode = '42501';
  end if;

  select je.organization_id, je.status
    into v_org_id, v_status
  from public.journal_entries je
  where je.id = p_entry_id
  for update;

  if v_org_id is null then
    raise exception 'Journal entry not found.'
      using errcode = 'P0002';
  end if;

  if not public.is_active_org_member(v_org_id, auth.uid()) then
    raise exception 'Active organization membership required.'
      using errcode = '42501';
  end if;

  if v_status <> 'draft' then
    raise exception 'Only draft journal entries can be posted (current status: %).', v_status
      using errcode = '22023';
  end if;

  select
    count(*)::integer,
    coalesce(sum(jl.debit), 0::numeric),
    coalesce(sum(jl.credit), 0::numeric)
  into v_line_count, v_total_debit, v_total_credit
  from public.journal_lines jl
  where jl.journal_entry_id = p_entry_id
    and jl.organization_id = v_org_id;

  if v_line_count < 2 then
    raise exception 'A journal entry must have at least 2 lines before posting.'
      using errcode = '22023';
  end if;

  if v_total_debit <= 0::numeric or v_total_debit <> v_total_credit then
    raise exception 'Journal entry is unbalanced (debits: %, credits: %).', v_total_debit, v_total_credit
      using errcode = '22023';
  end if;

  update public.journal_entries
  set
    status    = 'posted',
    posted_at = now(),
    posted_by = auth.uid()
  where id = p_entry_id
    and organization_id = v_org_id;
end;
$$;

revoke all on function public.post_journal_entry(uuid) from public, anon;
grant execute on function public.post_journal_entry(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Hot-path composite indexes across all 18 operational modules
-- ---------------------------------------------------------------------------
create index if not exists tasks_org_active_due_idx
  on public.tasks (organization_id, status, due_at)
  where deleted_at is null;

create index if not exists task_assignees_org_user_active_idx
  on public.task_assignees (organization_id, user_id, task_id)
  where removed_at is null;

create index if not exists clients_org_active_status_idx
  on public.clients (organization_id, status, name)
  where deleted_at is null;

create index if not exists projects_org_status_client_idx
  on public.projects (organization_id, status, client_id);

create index if not exists project_deliverables_org_project_status_idx
  on public.project_deliverables (organization_id, project_id, status);

create index if not exists payment_records_org_status_date_idx
  on public.payment_records (organization_id, status, payment_date desc);

create index if not exists invoices_org_status_client_idx
  on public.invoices (organization_id, status, client_id);

create index if not exists payment_allocations_org_invoice_idx
  on public.payment_allocations (organization_id, invoice_id)
  where invoice_id is not null;

create index if not exists payment_allocations_org_payable_idx
  on public.payment_allocations (organization_id, editor_payable_id)
  where editor_payable_id is not null;

create index if not exists editor_payables_org_status_editor_idx
  on public.editor_payables (organization_id, status, editor_id);

create index if not exists inbox_items_org_status_created_idx
  on public.inbox_items (organization_id, status, created_at desc);

create index if not exists client_shared_items_org_status_client_idx
  on public.client_shared_items (organization_id, status, client_id);

create index if not exists resources_org_active_fav_idx
  on public.resources (organization_id, is_favorite, created_at desc)
  where archived_at is null;

create index if not exists knowledge_documents_org_status_updated_idx
  on public.knowledge_documents (organization_id, status, updated_at desc);

create index if not exists ai_messages_org_conv_created_idx
  on public.ai_messages (organization_id, conversation_id, created_at asc);

-- ---------------------------------------------------------------------------
-- 3) Enable Supabase Realtime on public.notifications (idempotent)
--    Powers instant <1s co-founder mascot notification popups.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'notifications'
     )
  then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

commit;
