-- ============================================================================
-- 0008_exam_prep_hub.sql
-- Personalized Exam Preparation Hub for Rohit (Railway) & Aadarsh (JEE)
--
-- Features:
--   1) exam_mistakes: Mistakes Notebook with book name, page number, question number,
--      error type, what went wrong, correct concept, and revision tracking.
--   2) exam_mock_tests: Test score records, negative marking, and accuracy analytics.
--   3) exam_daily_logs: Daily problem solving counts, streaks, and study minutes.
--   4) exam_syllabus_progress: Chapter-by-chapter mastery tracking for Railway & JEE.
--   5) exam_formula_facts: High-yield formula and static GK cheat sheets.
--
-- RLS: Uniform organization-member access via is_org_member(organization_id).
-- ============================================================================

begin;

-- 1) exam_mistakes (Mistakes Notebook)
create table if not exists public.exam_mistakes (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  user_id           uuid not null references auth.users(id) on delete cascade,
  exam_type         text not null check (exam_type in ('railway', 'jee')),
  subject           text not null,
  book_name         text not null,
  page_number       text not null,
  question_number   text not null,
  topic             text not null,
  error_type        text not null,
  description       text not null,
  my_mistake        text not null,
  correct_concept   text not null,
  status            text not null default 'needs_revision' check (status in ('needs_revision', 'practiced_once', 'mastered')),
  revision_count    integer not null default 0,
  last_reviewed_at  timestamp with time zone,
  created_at        timestamp with time zone not null default now(),
  updated_at        timestamp with time zone not null default now()
);

-- 2) exam_mock_tests
create table if not exists public.exam_mock_tests (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations(id) on delete cascade,
  user_id             uuid not null references auth.users(id) on delete cascade,
  exam_type           text not null check (exam_type in ('railway', 'jee')),
  test_name           text not null,
  test_date           date not null,
  total_marks         numeric not null,
  marks_obtained      numeric not null,
  correct_count       integer not null default 0,
  incorrect_count     integer not null default 0,
  unattempted_count   integer not null default 0,
  accuracy_percentage numeric not null default 0,
  notes               text,
  created_at          timestamp with time zone not null default now()
);

-- 3) exam_daily_logs
create table if not exists public.exam_daily_logs (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  user_id           uuid not null references auth.users(id) on delete cascade,
  exam_type         text not null check (exam_type in ('railway', 'jee')),
  log_date          date not null,
  questions_solved  integer not null default 0,
  study_minutes     integer not null default 0,
  notes             text,
  created_at        timestamp with time zone not null default now(),
  updated_at        timestamp with time zone not null default now(),
  constraint exam_daily_logs_user_date_uniq unique (organization_id, user_id, exam_type, log_date)
);

-- 4) exam_syllabus_progress
create table if not exists public.exam_syllabus_progress (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  user_id           uuid not null references auth.users(id) on delete cascade,
  exam_type         text not null check (exam_type in ('railway', 'jee')),
  subject           text not null,
  chapter_name      text not null,
  status            text not null default 'not_started' check (status in ('not_started', 'theory_done', 'practice_done', 'pyq_done', 'mastered')),
  pyqs_solved       integer not null default 0,
  confidence_level  integer not null default 3,
  updated_at        timestamp with time zone not null default now(),
  constraint exam_syllabus_user_chap_uniq unique (organization_id, user_id, exam_type, subject, chapter_name)
);

-- 5) exam_formula_facts
create table if not exists public.exam_formula_facts (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations(id) on delete cascade,
  user_id           uuid not null references auth.users(id) on delete cascade,
  exam_type         text not null check (exam_type in ('railway', 'jee')),
  subject           text not null,
  topic             text not null,
  title             text not null,
  content           text not null,
  high_yield        boolean not null default true,
  created_at        timestamp with time zone not null default now()
);

-- Indexes for performance
create index if not exists idx_exam_mistakes_user on public.exam_mistakes (organization_id, user_id, exam_type, status);
create index if not exists idx_exam_mocks_user on public.exam_mock_tests (organization_id, user_id, exam_type, test_date desc);
create index if not exists idx_exam_daily_user on public.exam_daily_logs (organization_id, user_id, exam_type, log_date desc);

-- Enable RLS on all 5 tables
alter table public.exam_mistakes enable row level security;
alter table public.exam_mock_tests enable row level security;
alter table public.exam_daily_logs enable row level security;
alter table public.exam_syllabus_progress enable row level security;
alter table public.exam_formula_facts enable row level security;

-- Policies: org members full CRUD
drop policy if exists org_member_all_exam_mistakes on public.exam_mistakes;
create policy org_member_all_exam_mistakes on public.exam_mistakes for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists org_member_all_exam_mock_tests on public.exam_mock_tests;
create policy org_member_all_exam_mock_tests on public.exam_mock_tests for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists org_member_all_exam_daily_logs on public.exam_daily_logs;
create policy org_member_all_exam_daily_logs on public.exam_daily_logs for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists org_member_all_exam_syllabus_progress on public.exam_syllabus_progress;
create policy org_member_all_exam_syllabus_progress on public.exam_syllabus_progress for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists org_member_all_exam_formula_facts on public.exam_formula_facts;
create policy org_member_all_exam_formula_facts on public.exam_formula_facts for all to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

commit;
