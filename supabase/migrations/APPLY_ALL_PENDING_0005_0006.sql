-- ============================================================================
-- APPLY_ALL_PENDING_0005_0006.sql
-- Combined one-paste SQL migration for live Supabase SQL Editor:
--   https://supabase.com/dashboard/project/dffnfmtlbevwnqstlqmg/sql/new
--
-- Includes:
--   * Part 1: 0005_ai_priority_and_finance_rpcs.sql
--       - Additive task client/project links + AI prioritization columns
--       - Append-only task_priority_overrides audit table + RLS
--       - Atomic pure-NUMERIC Finance RPCs (record/reverse payment, month overview)
--   * Part 2: 0006_security_indexes_and_realtime.sql
--       - Hardens post_journal_entry(p_entry_id uuid) with active org-member check
--       - 15 composite hot-path indexes across all 18 operational modules
--       - Enables Supabase Realtime on public.notifications (live mascot popups)
--
-- Fully idempotent & purely additive — safe to run more than once.
-- ============================================================================

-- ============================================================================
-- 0005_ai_priority_and_finance_rpcs.sql
-- Additive schema enhancements for:
--   1) Task <-> Client / Project links + AI Prioritization fields (BUILD-BRIEF §5)
--   2) Append-only `task_priority_overrides` audit table with RLS
--   3) Atomic Finance RPCs (`record_payment_with_balance`,
--      `reverse_payment_with_balance`, `get_finance_month_overview`) using pure
--      PostgreSQL NUMERIC arithmetic and active org-member authorization
--
-- IMPORTANT — DEPLOYMENT STATUS:
--   Do NOT assume this migration has already been applied to live Supabase.
--   Frontend services MUST gracefully degrade when these optional columns /
--   table / RPCs return SCHEMA_MISMATCH (see `isMissingSchemaError` in
--   `src/lib/api.ts`) until this migration is reviewed and pushed.
--
-- Safety:
--   * Purely additive and idempotent (safe to re-run).
--   * Zero destructive DDL (no DROP/TRUNCATE of existing tables or columns).
--   * All new columns on `tasks` are nullable; existing queries keep working.
--   * RLS remains ON everywhere; anon/public EXECUTE is explicitly revoked.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Additive nullable columns on public.tasks
-- ---------------------------------------------------------------------------
alter table public.tasks
  add column if not exists client_id uuid,
  add column if not exists project_id uuid,
  add column if not exists ai_priority_level text,
  add column if not exists ai_priority_score smallint,
  add column if not exists ai_reasoning text,
  add column if not exists ai_confidence numeric(4, 3),
  add column if not exists escalation_state text,
  add column if not exists last_acted_at timestamptz;

-- CHECK constraints & org-scoped composite FKs (idempotent guards)
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'tasks_organization_id_client_id_fkey'
  ) then
    alter table public.tasks
      add constraint tasks_organization_id_client_id_fkey
      foreign key (organization_id, client_id)
      references public.clients (organization_id, id);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'tasks_organization_id_project_id_fkey'
  ) then
    alter table public.tasks
      add constraint tasks_organization_id_project_id_fkey
      foreign key (organization_id, project_id)
      references public.projects (organization_id, id);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'tasks_ai_priority_level_check'
  ) then
    alter table public.tasks
      add constraint tasks_ai_priority_level_check
      check (ai_priority_level is null or ai_priority_level in ('P0', 'P1', 'P2', 'P3', 'P4'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'tasks_ai_priority_score_check'
  ) then
    alter table public.tasks
      add constraint tasks_ai_priority_score_check
      check (ai_priority_score is null or (ai_priority_score >= 0 and ai_priority_score <= 100));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'tasks_ai_confidence_check'
  ) then
    alter table public.tasks
      add constraint tasks_ai_confidence_check
      check (ai_confidence is null or (ai_confidence >= 0::numeric and ai_confidence <= 1::numeric));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'tasks_escalation_state_check'
  ) then
    alter table public.tasks
      add constraint tasks_escalation_state_check
      check (escalation_state is null or escalation_state in ('on_track', 'at_risk', 'escalated', 'overdue'));
  end if;
end $$;

create index if not exists tasks_org_client_idx
  on public.tasks (organization_id, client_id)
  where deleted_at is null and client_id is not null;

create index if not exists tasks_org_project_idx
  on public.tasks (organization_id, project_id)
  where deleted_at is null and project_id is not null;

create index if not exists tasks_org_ai_score_idx
  on public.tasks (organization_id, ai_priority_score desc nulls last)
  where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 2) Append-only audit table: public.task_priority_overrides
--    Stores AI recommendation separately from founder override decision.
-- ---------------------------------------------------------------------------
create table if not exists public.task_priority_overrides (
  id                    uuid primary key default gen_random_uuid(),
  organization_id       uuid not null references public.organizations(id) on delete cascade,
  task_id               uuid not null,
  ai_priority_level     text not null check (ai_priority_level in ('P0', 'P1', 'P2', 'P3', 'P4')),
  ai_priority_score     smallint not null check (ai_priority_score >= 0 and ai_priority_score <= 100),
  ai_suggested_priority text not null check (ai_suggested_priority in ('low', 'medium', 'high', 'urgent')),
  founder_priority      text not null check (founder_priority in ('low', 'medium', 'high', 'urgent')),
  reason                text,
  overridden_by         uuid references auth.users(id),
  created_at            timestamptz not null default now(),
  constraint task_priority_overrides_org_task_fkey
    foreign key (organization_id, task_id)
    references public.tasks (organization_id, id)
    on delete cascade
);

create index if not exists task_priority_overrides_task_created_idx
  on public.task_priority_overrides (organization_id, task_id, created_at desc);

alter table public.task_priority_overrides enable row level security;

-- Append-only RLS: SELECT + INSERT for active org members; no UPDATE/DELETE.
drop policy if exists org_member_select_task_priority_overrides on public.task_priority_overrides;
drop policy if exists org_member_insert_task_priority_overrides on public.task_priority_overrides;

create policy org_member_select_task_priority_overrides on public.task_priority_overrides
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy org_member_insert_task_priority_overrides on public.task_priority_overrides
  for insert to authenticated
  with check (
    public.is_org_member(organization_id)
    and (overridden_by is null or overridden_by = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 3) Atomic Finance RPCs (pure PostgreSQL NUMERIC; zero float arithmetic)
-- ---------------------------------------------------------------------------

-- 3a) record_payment_with_balance
--     Inserts a payment_records row and atomically updates the linked
--     financial_accounts.current_balance when status = 'completed'.
create or replace function public.record_payment_with_balance(
  p_organization_id       uuid,
  p_payment_type          text,
  p_amount                numeric,
  p_currency              text default 'INR',
  p_payment_date          date default current_date,
  p_account_id            uuid default null,
  p_payment_method        text default null,
  p_transaction_reference text default null,
  p_status                text default 'completed',
  p_description           text default null,
  p_notes                 text default null,
  p_balance_direction     text default null -- optional for founder_transaction/transfer/other: 'inflow' | 'outflow' | 'neutral'
)
returns table (
  id              uuid,
  organization_id uuid,
  account_id      uuid,
  payment_type    text,
  amount          numeric,
  currency        text,
  payment_date    date,
  status          text,
  description     text,
  created_at      timestamptz
)
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_user_id  uuid := auth.uid();
  v_delta    numeric := 0;
  v_inserted public.payment_records%rowtype;
begin
  if v_user_id is null or not public.is_active_org_member(p_organization_id, v_user_id) then
    raise exception 'Permission denied: caller is not an active organization member.'
      using errcode = '42501';
  end if;

  if p_amount is null or p_amount <= 0::numeric then
    raise exception 'Payment amount must be greater than zero.'
      using errcode = '22023';
  end if;

  if p_account_id is not null then
    perform 1
    from public.financial_accounts fa
    where fa.id = p_account_id
      and fa.organization_id = p_organization_id
    for update;

    if not found then
      raise exception 'Financial account not found in this organization.'
        using errcode = '23503';
    end if;
  end if;

  insert into public.payment_records (
    organization_id,
    account_id,
    payment_type,
    amount,
    currency,
    payment_date,
    payment_method,
    transaction_reference,
    status,
    description,
    notes,
    recorded_by,
    created_at,
    updated_at
  ) values (
    p_organization_id,
    p_account_id,
    p_payment_type,
    p_amount,
    coalesce(nullif(trim(p_currency), ''), 'INR'),
    coalesce(p_payment_date, current_date),
    p_payment_method,
    p_transaction_reference,
    coalesce(p_status, 'completed'),
    p_description,
    p_notes,
    v_user_id,
    now(),
    now()
  )
  returning * into v_inserted;

  -- Atomically apply cash balance delta only for completed payments with an account.
  if v_inserted.status = 'completed' and p_account_id is not null then
    if v_inserted.payment_type in ('client_payment', 'company_income') then
      v_delta := v_inserted.amount;
    elsif v_inserted.payment_type in ('company_expense', 'editor_payment') then
      v_delta := -v_inserted.amount;
    elsif p_balance_direction = 'inflow' then
      v_delta := v_inserted.amount;
    elsif p_balance_direction = 'outflow' then
      v_delta := -v_inserted.amount;
    else
      v_delta := 0;
    end if;

    if v_delta <> 0 then
      update public.financial_accounts
      set current_balance = current_balance + v_delta,
          updated_at      = now()
      where id = p_account_id
        and organization_id = p_organization_id;
    end if;
  end if;

  return query
  select
    v_inserted.id,
    v_inserted.organization_id,
    v_inserted.account_id,
    v_inserted.payment_type,
    v_inserted.amount,
    v_inserted.currency,
    v_inserted.payment_date,
    v_inserted.status,
    v_inserted.description,
    v_inserted.created_at;
end;
$$;

revoke execute on function public.record_payment_with_balance(
  uuid, text, numeric, text, date, uuid, text, text, text, text, text, text
) from public;
revoke execute on function public.record_payment_with_balance(
  uuid, text, numeric, text, date, uuid, text, text, text, text, text, text
) from anon;
grant execute on function public.record_payment_with_balance(
  uuid, text, numeric, text, date, uuid, text, text, text, text, text, text
) to authenticated;

-- 3b) reverse_payment_with_balance
--     Financial-safety reversal: NEVER deletes a payment_record. Marks it
--     'refunded' with an audit note and atomically reverses the balance delta.
--     For founder_transaction/transfer/other, pass the original direction via
--     p_balance_direction ('inflow' | 'outflow') so the inverse delta applies.
drop function if exists public.reverse_payment_with_balance(uuid, uuid, text);

create or replace function public.reverse_payment_with_balance(
  p_organization_id   uuid,
  p_payment_id        uuid,
  p_reason            text,
  p_balance_direction text default null -- optional for founder_transaction/transfer/other: 'inflow' | 'outflow' | 'neutral'
)
returns table (
  id                  uuid,
  status              text,
  reversed_amount     numeric,
  account_id          uuid,
  new_account_balance numeric
)
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_user_id       uuid := auth.uid();
  v_payment       public.payment_records%rowtype;
  v_reverse_delta numeric := 0;
  v_new_balance   numeric := null;
  v_clean_reason  text := trim(coalesce(p_reason, ''));
  v_audit_note    text;
begin
  if v_user_id is null or not public.is_active_org_member(p_organization_id, v_user_id) then
    raise exception 'Permission denied: caller is not an active organization member.'
      using errcode = '42501';
  end if;

  if length(v_clean_reason) < 3 then
    raise exception 'A reversal reason (at least 3 characters) is required.'
      using errcode = '22023';
  end if;

  select *
  into v_payment
  from public.payment_records pr
  where pr.id = p_payment_id
    and pr.organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'Payment record not found.'
      using errcode = 'P0002';
  end if;

  if v_payment.status <> 'completed' then
    raise exception 'Only completed payments can be reversed (current status: %).', v_payment.status
      using errcode = '22023';
  end if;

  v_audit_note := format(
    '[REVERSED %s by %s]: %s',
    to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    v_user_id::text,
    v_clean_reason
  );

  update public.payment_records
  set status     = 'refunded',
      notes      = case
                     when notes is null or trim(notes) = '' then v_audit_note
                     else notes || E'\n' || v_audit_note
                   end,
      updated_at = now()
  where id = v_payment.id
    and organization_id = p_organization_id;

  if v_payment.account_id is not null then
    if v_payment.payment_type in ('client_payment', 'company_income') then
      v_reverse_delta := -v_payment.amount;
    elsif v_payment.payment_type in ('company_expense', 'editor_payment') then
      v_reverse_delta := v_payment.amount;
    elsif p_balance_direction = 'inflow' then
      v_reverse_delta := -v_payment.amount;
    elsif p_balance_direction = 'outflow' then
      v_reverse_delta := v_payment.amount;
    else
      v_reverse_delta := 0;
    end if;

    if v_reverse_delta <> 0 then
      update public.financial_accounts
      set current_balance = current_balance + v_reverse_delta,
          updated_at      = now()
      where id = v_payment.account_id
        and organization_id = p_organization_id
      returning current_balance into v_new_balance;
    else
      select current_balance into v_new_balance
      from public.financial_accounts
      where id = v_payment.account_id
        and organization_id = p_organization_id;
    end if;
  end if;

  return query
  select
    v_payment.id,
    'refunded'::text,
    v_payment.amount,
    v_payment.account_id,
    v_new_balance;
end;
$$;

revoke execute on function public.reverse_payment_with_balance(uuid, uuid, text, text) from public;
revoke execute on function public.reverse_payment_with_balance(uuid, uuid, text, text) from anon;
grant execute on function public.reverse_payment_with_balance(uuid, uuid, text, text) to authenticated;

-- 3c) get_finance_month_overview
--     Canonical cash-basis monthly summary + balance sheet snapshots in pure SQL NUMERIC.
--     Strictly separates revenue, expenses, profit, cash balance, receivables, and payables.
create or replace function public.get_finance_month_overview(
  p_organization_id uuid,
  p_month_start     date default null
)
returns table (
  month_start             date,
  month_end               date,
  income_received         numeric,
  company_expenses_paid   numeric,
  editor_payments_paid    numeric,
  total_expenses_paid     numeric,
  profit                  numeric,
  total_cash_balance      numeric,
  outstanding_receivables numeric,
  outstanding_payables    numeric
)
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_user_id     uuid := auth.uid();
  v_tz          text;
  v_month_start date;
  v_month_end   date;
  v_income      numeric := 0;
  v_comp_exp    numeric := 0;
  v_editor_exp  numeric := 0;
  v_cash        numeric := 0;
  v_receivables numeric := 0;
  v_payables    numeric := 0;
begin
  if v_user_id is null or not public.is_active_org_member(p_organization_id, v_user_id) then
    raise exception 'Permission denied: caller is not an active organization member.'
      using errcode = '42501';
  end if;

  select coalesce(o.timezone, 'Asia/Kolkata')
  into v_tz
  from public.organizations o
  where o.id = p_organization_id;

  v_month_start := coalesce(
    date_trunc('month', p_month_start)::date,
    date_trunc('month', (now() at time zone coalesce(v_tz, 'Asia/Kolkata'))::date)::date
  );
  v_month_end := (v_month_start + interval '1 month')::date;

  -- Canonical cash flows from completed payment_records (never double-counted with company_expenses)
  select
    coalesce(sum(case when pr.payment_type in ('client_payment', 'company_income') then pr.amount else 0 end), 0),
    coalesce(sum(case when pr.payment_type = 'company_expense' then pr.amount else 0 end), 0),
    coalesce(sum(case when pr.payment_type = 'editor_payment' then pr.amount else 0 end), 0)
  into v_income, v_comp_exp, v_editor_exp
  from public.payment_records pr
  where pr.organization_id = p_organization_id
    and pr.status = 'completed'
    and pr.payment_date >= v_month_start
    and pr.payment_date < v_month_end;

  -- Cash balance across active accounts (distinct from monthly profit!)
  select coalesce(sum(fa.current_balance), 0)
  into v_cash
  from public.financial_accounts fa
  where fa.organization_id = p_organization_id
    and fa.is_active = true;

  -- Outstanding receivables from unpaid/partially paid invoices
  select coalesce(sum(greatest(inv.total_amount - coalesce(alloc.paid, 0), 0)), 0)
  into v_receivables
  from public.invoices inv
  left join (
    select pa.invoice_id, sum(pa.amount) as paid
    from public.payment_allocations pa
    join public.payment_records pr
      on pr.id = pa.payment_id
     and pr.organization_id = pa.organization_id
    where pa.organization_id = p_organization_id
      and pa.invoice_id is not null
      and pr.status = 'completed'
    group by pa.invoice_id
  ) alloc on alloc.invoice_id = inv.id
  where inv.organization_id = p_organization_id
    and inv.status in ('sent', 'partially_paid', 'overdue');

  -- Outstanding payables to editors
  select coalesce(sum(greatest(ep.amount - coalesce(alloc.paid, 0), 0)), 0)
  into v_payables
  from public.editor_payables ep
  left join (
    select pa.editor_payable_id, sum(pa.amount) as paid
    from public.payment_allocations pa
    join public.payment_records pr
      on pr.id = pa.payment_id
     and pr.organization_id = pa.organization_id
    where pa.organization_id = p_organization_id
      and pa.editor_payable_id is not null
      and pr.status = 'completed'
    group by pa.editor_payable_id
  ) alloc on alloc.editor_payable_id = ep.id
  where ep.organization_id = p_organization_id
    and ep.status in ('pending', 'partially_paid');

  return query
  select
    v_month_start,
    v_month_end,
    v_income,
    v_comp_exp,
    v_editor_exp,
    (v_comp_exp + v_editor_exp),
    (v_income - (v_comp_exp + v_editor_exp)),
    v_cash,
    v_receivables,
    v_payables;
end;
$$;

revoke execute on function public.get_finance_month_overview(uuid, date) from public;
revoke execute on function public.get_finance_month_overview(uuid, date) from anon;
grant execute on function public.get_finance_month_overview(uuid, date) to authenticated;

commit;

-- ============================================================================
-- VERIFY AFTER APPLYING (via MCP or SQL Editor):
--   1. select column_name from information_schema.columns
--      where table_schema='public' and table_name='tasks'
--        and column_name in ('client_id','project_id','ai_priority_level',
--          'ai_priority_score','ai_reasoning','ai_confidence',
--          'escalation_state','last_acted_at');  -- 8 rows
--   2. select policyname, cmd from pg_policies
--      where schemaname='public' and tablename='task_priority_overrides'; -- 2 rows (SELECT, INSERT)
--   3. select proname from pg_proc
--      where proname in ('record_payment_with_balance',
--        'reverse_payment_with_balance','get_finance_month_overview'); -- 3 rows
-- ============================================================================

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
