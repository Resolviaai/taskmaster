-- ============================================================================
-- 0003_storage_buckets.sql
-- Three PRIVATE storage buckets + org-scoped access policies.
--
-- Per owner modification #2 (2026-11-15): private buckets, authenticated-only
-- access, secure retrieval, proper policies.
--
-- Layout convention: every object path starts with the org id folder —
--   {organization_id}/{...file path...}
-- Policies cast that first folder segment to uuid ONLY after a strict
-- uuid-format check, so malformed paths can never reach the cast.
-- No anon policies exist -> unauthenticated access sees nothing.
-- The two founders share the org folder by design (shared workspace).
--
-- Buckets:
--   voice-notes  25 MB   audio recordings (browser capture formats + m4a)
--   receipts     10 MB   expense receipt images + PDF
--   attachments  50 MB   general documents
--
-- Reversible: drop the four policies, the helper function, and the three
-- bucket rows (safe while buckets are empty; real objects are never touched).
-- Idempotent: bucket insert uses ON CONFLICT (id) DO NOTHING — existing
-- bucket settings are never overwritten.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Buckets (private: public = false)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  (
    'voice-notes', 'voice-notes', false, 26214400,
    array[
      'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4',
      'audio/x-m4a', 'audio/wav', 'audio/aac'
    ]
  ),
  (
    'receipts', 'receipts', false, 10485760,
    array[
      'image/png', 'image/jpeg', 'image/webp', 'image/heic',
      'image/heif', 'application/pdf'
    ]
  ),
  (
    'attachments', 'attachments', false, 52428800,
    array[
      'image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif',
      'application/pdf', 'text/plain', 'text/csv',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/zip'
    ]
  )
on conflict (id) do nothing;

-- Note: RLS is already enabled on storage.objects (Supabase default —
-- verified via pg_class.relrowsecurity). The table is owned by
-- supabase_storage_admin, so ALTER TABLE from the postgres role is neither
-- possible nor needed.

-- ---------------------------------------------------------------------------
-- 2) Shared policy predicate: bucket is one of ours AND the first path
--    segment is a syntactically valid uuid AND the caller is an active
--    member of that org. is_org_member is SECURITY DEFINER (stable), so the
--    membership check bypasses RLS recursion safely.
-- ---------------------------------------------------------------------------
create or replace function public.is_org_storage_object(p_bucket_id text, p_name text)
returns boolean
language sql
stable
set search_path to ''
as $$
  select p_bucket_id in ('voice-notes', 'receipts', 'attachments')
    and coalesce((storage.foldername(p_name))[1], '')
        ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and public.is_org_member(((storage.foldername(p_name))[1])::uuid);
$$;

-- Policy predicates run as the invoking role: authenticated needs EXECUTE;
-- anon must not be able to probe the helper.
revoke execute on function public.is_org_storage_object(text, text) from public;
revoke execute on function public.is_org_storage_object(text, text) from anon;
grant execute on function public.is_org_storage_object(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Policies on storage.objects (authenticated only; none for anon)
-- ---------------------------------------------------------------------------
drop policy if exists org_storage_select on storage.objects;
drop policy if exists org_storage_insert on storage.objects;
drop policy if exists org_storage_update on storage.objects;
drop policy if exists org_storage_delete on storage.objects;

create policy org_storage_select on storage.objects
  for select to authenticated
  using (public.is_org_storage_object(bucket_id, name));

create policy org_storage_insert on storage.objects
  for insert to authenticated
  with check (public.is_org_storage_object(bucket_id, name));

create policy org_storage_update on storage.objects
  for update to authenticated
  using (public.is_org_storage_object(bucket_id, name))
  with check (public.is_org_storage_object(bucket_id, name));

create policy org_storage_delete on storage.objects
  for delete to authenticated
  using (public.is_org_storage_object(bucket_id, name));

commit;

-- ============================================================================
-- VERIFY AFTER APPLYING (via MCP):
--   select id, public, file_size_limit, allowed_mime_types
--   from storage.buckets where id in ('voice-notes','receipts','attachments');
--     -> 3 rows, public=false, limits 25/10/50 MB
--   select policyname, cmd from pg_policies
--   where schemaname='storage' and tablename='objects';  -- 4 rows
--   select public.is_org_storage_object('voice-notes',
--          '676acfbf-0f5f-4319-98ea-b275038c5984/x.wav'); -- false pre-auth,
--          true once a founder session exists (runtime test at auth setup)
-- Note: security advisor will WARN that is_org_storage_object is executable
-- by authenticated — intentional (it IS the policy predicate).
-- ============================================================================
