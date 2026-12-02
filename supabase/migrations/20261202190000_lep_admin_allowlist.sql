-- =====================================================================
-- Leadership Edge Profile: admin allowlist (Phase 3)
--
-- Emails listed in lep_admin_allowlist become admins automatically the
-- first time they sign in to /leadership/admin. Sign-in is by emailed
-- link, so only someone with access to that inbox can get a session.
--
-- To add another admin later, run in the SQL editor:
--   insert into public.lep_admin_allowlist (email) values ('name@example.com');
-- (If they've already signed in once, also run the backfill at the bottom.)
-- =====================================================================

create table public.lep_admin_allowlist (
  email      text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.lep_admin_allowlist enable row level security;
revoke all on public.lep_admin_allowlist from anon, authenticated;
-- No policies: only the dashboard / SQL editor can read or change it.

insert into public.lep_admin_allowlist (email) values ('rebecca@authentictalentedge.com');

-- When a new auth user is created, promote them if their email is allowlisted
create or replace function private.lep_promote_allowlisted_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.lep_admin_allowlist a where a.email = lower(new.email)) then
    insert into public.lep_admins (user_id, email)
    values (new.id, lower(new.email))
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.lep_promote_allowlisted_admin() from public, anon, authenticated;

create trigger lep_promote_allowlisted_admin
  after insert on auth.users
  for each row execute function private.lep_promote_allowlisted_admin();

-- Backfill: promote any allowlisted users who already exist
insert into public.lep_admins (user_id, email)
select u.id, lower(u.email)
from auth.users u
join public.lep_admin_allowlist a on a.email = lower(u.email)
on conflict (user_id) do nothing;
