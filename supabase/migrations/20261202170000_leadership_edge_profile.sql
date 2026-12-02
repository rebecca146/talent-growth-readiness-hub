-- =====================================================================
-- Leadership Edge Profile: data foundation (Phase 1)
--
-- What this creates
--   lep_admins     who may read results (rows added by hand, see README)
--   lep_cohorts    a client group with an invite slug, e.g. acme-hipo-27
--   lep_responses  one row per completed assessment (raw answers + scores)
--
-- Access model
--   * Anonymous visitors get NO direct table access. They can only call
--     two functions:
--       lep_cohort_info(slug)    -> cohort display name, if the cohort is open
--       lep_submit_response(...) -> saves one response, returns nothing readable
--   * Signed-in admins (listed in lep_admins) can read everything,
--     manage cohorts, and delete responses. Responses are never edited.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Private schema for helper functions (not exposed through the API)
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table public.lep_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  created_at timestamptz not null default now()
);

create table public.lep_cohorts (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique
              check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  client_name text not null check (char_length(client_name) between 1 and 120),
  cohort_name text not null check (char_length(cohort_name) between 1 and 120),
  is_open     boolean not null default true,
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  closed_at   timestamptz
);

create table public.lep_responses (
  id                 uuid primary key default gen_random_uuid(),
  -- null = an individual client taking it outside any cohort.
  -- restrict: a cohort with responses can't be deleted by accident.
  cohort_id          uuid references public.lep_cohorts (id) on delete restrict,
  participant_name   text not null check (char_length(participant_name) between 1 and 80),
  email              text check (email is null or char_length(email) <= 254),
  role_title         text check (role_title is null or char_length(role_title) <= 120),
  instrument_version text not null check (char_length(instrument_version) <= 20),
  answers            jsonb not null check (jsonb_typeof(answers) = 'object'),
  behavior_scores    jsonb not null check (jsonb_typeof(behavior_scores) = 'object'),
  motivator_scores   jsonb not null check (jsonb_typeof(motivator_scores) = 'object'),
  capability_scores  jsonb not null check (jsonb_typeof(capability_scores) = 'object'),
  consent_at         timestamptz not null,
  created_at         timestamptz not null default now()
);

create index lep_responses_cohort_id_idx  on public.lep_responses (cohort_id);
create index lep_responses_created_at_idx on public.lep_responses (created_at desc);
create index lep_cohorts_created_by_idx   on public.lep_cohorts (created_by);

-- ---------------------------------------------------------------------
-- Admin check used by every policy below
-- ---------------------------------------------------------------------
create or replace function private.lep_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lep_admins where user_id = (select auth.uid())
  );
$$;
revoke all on function private.lep_is_admin() from public, anon;
grant execute on function private.lep_is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------
alter table public.lep_admins    enable row level security;
alter table public.lep_cohorts   enable row level security;
alter table public.lep_responses enable row level security;

-- Anonymous visitors never touch these tables directly
revoke all on public.lep_admins, public.lep_cohorts, public.lep_responses from anon;

-- lep_admins: a signed-in user can see only their own row (lets the app
-- ask "am I an admin?"). Admins are added in the Supabase dashboard.
create policy "Users can see their own admin row"
  on public.lep_admins for select to authenticated
  using (user_id = (select auth.uid()));

-- lep_cohorts: admins manage everything
create policy "Admins can read cohorts"
  on public.lep_cohorts for select to authenticated
  using ((select private.lep_is_admin()));
create policy "Admins can create cohorts"
  on public.lep_cohorts for insert to authenticated
  with check ((select private.lep_is_admin()));
create policy "Admins can update cohorts"
  on public.lep_cohorts for update to authenticated
  using ((select private.lep_is_admin()))
  with check ((select private.lep_is_admin()));
create policy "Admins can delete cohorts"
  on public.lep_cohorts for delete to authenticated
  using ((select private.lep_is_admin()));

-- lep_responses: admins read and delete; inserts only via the function
create policy "Admins can read responses"
  on public.lep_responses for select to authenticated
  using ((select private.lep_is_admin()));
create policy "Admins can delete responses"
  on public.lep_responses for delete to authenticated
  using ((select private.lep_is_admin()));

-- ---------------------------------------------------------------------
-- Public function: look up an open cohort by its invite slug
-- Returns no rows if the slug is unknown or the cohort is closed.
-- ---------------------------------------------------------------------
create or replace function public.lep_cohort_info(p_slug text)
returns table (client_name text, cohort_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.client_name, c.cohort_name
  from public.lep_cohorts c
  where c.slug = lower(trim(p_slug)) and c.is_open;
$$;
revoke all on function public.lep_cohort_info(text) from public;
grant execute on function public.lep_cohort_info(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Public function: save one completed assessment
-- Validates consent, cohort, and payload shape, then inserts.
-- Returns nothing, so a caller can't use it to read data back.
-- ---------------------------------------------------------------------
create or replace function public.lep_submit_response(
  p_cohort_slug        text,
  p_participant_name   text,
  p_email              text,
  p_role_title         text,
  p_instrument_version text,
  p_answers            jsonb,
  p_behavior_scores    jsonb,
  p_motivator_scores   jsonb,
  p_capability_scores  jsonb,
  p_consent            boolean
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_cohort_id uuid;
begin
  if p_consent is not true then
    raise exception 'consent_required' using errcode = '22023';
  end if;

  -- Cohort is optional; when given it must exist and be open
  if nullif(trim(p_cohort_slug), '') is not null then
    select id into v_cohort_id
    from public.lep_cohorts
    where slug = lower(trim(p_cohort_slug)) and is_open;
    if v_cohort_id is null then
      raise exception 'cohort_closed_or_unknown' using errcode = '22023';
    end if;
  end if;

  -- Guard against oversized payloads (a full response is ~2 KB)
  if pg_column_size(p_answers) > 16000
     or pg_column_size(p_behavior_scores) + pg_column_size(p_motivator_scores)
        + pg_column_size(p_capability_scores) > 8000 then
    raise exception 'payload_too_large' using errcode = '22023';
  end if;

  insert into public.lep_responses (
    cohort_id, participant_name, email, role_title, instrument_version,
    answers, behavior_scores, motivator_scores, capability_scores, consent_at
  ) values (
    v_cohort_id,
    trim(p_participant_name),
    nullif(lower(trim(p_email)), ''),
    nullif(trim(p_role_title), ''),
    p_instrument_version,
    p_answers, p_behavior_scores, p_motivator_scores, p_capability_scores,
    now()
  );
end;
$$;
revoke all on function public.lep_submit_response(text, text, text, text, text, jsonb, jsonb, jsonb, jsonb, boolean) from public;
grant execute on function public.lep_submit_response(text, text, text, text, text, jsonb, jsonb, jsonb, jsonb, boolean) to anon, authenticated;
