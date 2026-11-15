-- ============================================================================
-- 0004_notifications_availability.sql
-- Missing foundations the Dashboard needs: notifications, notification
-- preferences, availability. Purely additive; no existing table is altered.
--
-- Per owner modification #3 (2026-11-15): create these NOW; defer task
-- relationships / recurrence / tags / task-attachment fields to the Tasks
-- implementation phase (they will be a separate additive migration).
--
-- Design notes
--   * notifications.type is intentionally NOT CHECK-constrained (categories
--     grow with modules; over-constraining forces migrations later). The app
--     layer owns the allowed set.
--   * recipient FK follows the existing pattern (organization_members.user_id
--     -> auth.users(id) ON DELETE CASCADE).
--   * RLS: notifications are per-recipient (plus org membership); preferences
--     and availability writes are own-only; availability reads are org-wide
--     (the founders must see each other's availability).
--   * Indexes exist only for known query shapes (owner modification #4):
--       - notification inbox: (organization_id, recipient, created_at desc)
--       - unread badge count: partial index where read_at is null
--       - org availability calendar: (organization_id, starts_at)
--       - personal availability calendar: (user_id, starts_at)
--   * updated_at stays app-managed (house rule — no triggers attached).
--
-- Reversible: drop the three tables and the helper function (all empty on
-- creation; no existing data touched).
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 0) Helper: is a specific user an ACTIVE member of a specific org?
--    SECURITY DEFINER so policies never depend on the shape of other tables'
--    policies (avoids recursive RLS reads). Same intentional advisor WARN
--    class as is_org_member (callable by authenticated).
-- ---------------------------------------------------------------------------
create or replace function public.is_active_org_member(
  p_organization_id uuid,
  p_user_id         uuid
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = p_organization_id
      and user_id         = p_user_id
      and status          = 'active'
  );
$$;

-- Policy predicates run as the invoking role: authenticated needs EXECUTE;
-- anon must not be able to probe the helper.
revoke execute on function public.is_active_org_member(uuid, uuid) from public;
revoke execute on function public.is_active_org_member(uuid, uuid) from anon;
grant execute on function public.is_active_org_member(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 1) notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  type              text not null,               -- e.g. task, project, client, payment, workflow, inbox, system
  title             text not null,
  body              text,
  entity_type       text,                        -- optional pointer to the related record
  entity_id         uuid,
  priority          text not null default 'normal'
                    check (priority in ('low', 'normal', 'high', 'urgent')),
  read_at           timestamptz,
  expires_at        timestamptz,
  created_at        timestamptz not null default now()
);

create index notifications_recipient_created_idx
  on public.notifications (organization_id, recipient_user_id, created_at desc);

create index notifications_unread_idx
  on public.notifications (recipient_user_id, created_at desc)
  where read_at is null;

alter table public.notifications enable row level security;

-- Read: only your own notifications, within your org.
create policy notifications_select on public.notifications
  for select to authenticated
  using (
    recipient_user_id = auth.uid()
    and public.is_org_member(organization_id)
  );

-- Insert: a member can notify any ACTIVE member of the same org
-- (founder-to-founder, and future system flows running as a founder).
create policy notifications_insert on public.notifications
  for insert to authenticated
  with check (
    public.is_org_member(organization_id)
    and public.is_active_org_member(organization_id, recipient_user_id)
  );

-- Update: only the recipient (mark read/unread, snooze via expires_at).
create policy notifications_update on public.notifications
  for update to authenticated
  using (
    recipient_user_id = auth.uid()
    and public.is_org_member(organization_id)
  )
  with check (
    recipient_user_id = auth.uid()
    and public.is_org_member(organization_id)
  );

-- Delete: only the recipient (dismiss).
create policy notifications_delete on public.notifications
  for delete to authenticated
  using (
    recipient_user_id = auth.uid()
    and public.is_org_member(organization_id)
  );

-- ---------------------------------------------------------------------------
-- 2) notification_preferences (one row per founder; upsert by app)
-- ---------------------------------------------------------------------------
create table public.notification_preferences (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  task_updates    boolean not null default true,
  due_reminders   boolean not null default true,
  client_updates  boolean not null default true,
  payment_alerts  boolean not null default true,
  workflow_alerts boolean not null default true,
  system_alerts   boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint notification_preferences_org_user_unique unique (organization_id, user_id)
);

alter table public.notification_preferences enable row level security;

create policy notification_preferences_all on public.notification_preferences
  for all to authenticated
  using (
    user_id = auth.uid()
    and public.is_org_member(organization_id)
  )
  with check (
    user_id = auth.uid()
    and public.is_org_member(organization_id)
  );

-- ---------------------------------------------------------------------------
-- 3) availability_entries (org-wide read, own-only write)
-- ---------------------------------------------------------------------------
create table public.availability_entries (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  status          text not null default 'available'
                  check (status in ('available', 'unavailable')),
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  all_day         boolean not null default false,
  reason          text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint availability_entries_time_check check (ends_at > starts_at)
);

create index availability_entries_org_starts_idx
  on public.availability_entries (organization_id, starts_at);

create index availability_entries_user_starts_idx
  on public.availability_entries (user_id, starts_at);

alter table public.availability_entries enable row level security;

-- Read: both founders see each other's availability.
create policy availability_entries_select on public.availability_entries
  for select to authenticated
  using (public.is_org_member(organization_id));

-- Write: only your own entries.
create policy availability_entries_insert on public.availability_entries
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_org_member(organization_id)
  );

create policy availability_entries_update on public.availability_entries
  for update to authenticated
  using (
    user_id = auth.uid()
    and public.is_org_member(organization_id)
  )
  with check (
    user_id = auth.uid()
    and public.is_org_member(organization_id)
  );

create policy availability_entries_delete on public.availability_entries
  for delete to authenticated
  using (
    user_id = auth.uid()
    and public.is_org_member(organization_id)
  );

commit;

-- ============================================================================
-- VERIFY AFTER APPLYING (via MCP):
--   select tablename, count(*) from pg_policies
--   where schemaname='public'
--     and tablename in ('notifications','notification_preferences','availability_entries')
--   group by 1;  -- 4 / 1 / 4 policies
--   select tablename from pg_tables
--   where schemaname='public'
--     and tablename in ('notifications','notification_preferences','availability_entries');
--     -- 3 rows, all RLS-enabled (verify via pg_class.relrowsecurity)
--   Advisors: expect one new intentional WARN (is_active_org_member
--   executable by authenticated).
-- ============================================================================
