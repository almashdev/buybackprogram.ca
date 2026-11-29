-- ============================================================
-- 001_leads_admin_email.sql
-- Leads from the site forms, the email log and the Admin users.
-- Copied from the almash build (supabase/migrations/005_crm_schema.sql:
-- contacts, email_log, update_updated_at), adapted to one site.
-- RLS: the browser roles see nothing; a signed-in user in admin_users
-- reads leads and email_log and may change only status and notes.
-- The site's server writes with the service role (never sent to the browser).
-- ============================================================

create extension if not exists pgcrypto;

create or replace function public.update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- Admin users: the owner adds a row per Admin (see README, Admin portal).
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  form text not null check (char_length(form) <= 40),
  status text not null default 'new' check (status in (
    'new', 'quoted', 'follow_up_1', 'follow_up_2', 'follow_up_3', 'closed_won', 'closed_lost'
  )),
  name text check (char_length(name) <= 200),
  email text not null check (char_length(email) <= 254),
  phone text check (char_length(phone) <= 40),
  message text check (char_length(message) <= 5000),
  form_data jsonb not null default '{}'::jsonb,
  notes text check (char_length(notes) <= 5000)
);

create table if not exists public.email_log (
  id uuid primary key default gen_random_uuid(),
  sent_at timestamptz not null default now(),
  lead_id uuid references public.leads(id) on delete cascade,
  email_type text not null,
  subject text,
  to_email text not null,
  from_email text not null,
  provider text not null,
  provider_id text,
  success boolean not null default true,
  error text
);

create index if not exists idx_leads_status on public.leads(status);
create index if not exists idx_leads_created on public.leads(created_at desc);
create index if not exists idx_email_log_lead on public.email_log(lead_id);

drop trigger if exists leads_updated_at on public.leads;
create trigger leads_updated_at
  before update on public.leads
  for each row execute function public.update_updated_at();

-- True when the signed-in user is an Admin. Security definer so the
-- policies can read admin_users without granting it more widely.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.admin_users enable row level security;
alter table public.leads enable row level security;
alter table public.email_log enable row level security;

-- Supabase grants the browser roles everything on public tables by default.
revoke all on public.admin_users, public.leads, public.email_log from anon, authenticated;
grant select on public.admin_users to authenticated;
grant select on public.leads, public.email_log to authenticated;
grant update (status, notes) on public.leads to authenticated;
grant all on public.admin_users, public.leads, public.email_log to service_role;

drop policy if exists admin_users_self_select on public.admin_users;
create policy admin_users_self_select on public.admin_users
  for select to authenticated using (user_id = auth.uid());

drop policy if exists leads_admin_select on public.leads;
create policy leads_admin_select on public.leads
  for select to authenticated using (public.is_admin());

drop policy if exists leads_admin_update on public.leads;
create policy leads_admin_update on public.leads
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists email_log_admin_select on public.email_log;
create policy email_log_admin_select on public.email_log
  for select to authenticated using (public.is_admin());
