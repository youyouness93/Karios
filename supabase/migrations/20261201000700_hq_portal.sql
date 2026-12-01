-- Karios HQ: founder / platform back-office.
-- Platform tables (no organization_id), service-role only. Business tables stay tenant-scoped.

-- Sales pipeline on demo requests
alter table public.demo_requests drop constraint if exists demo_requests_status_check;
alter table public.demo_requests
  add constraint demo_requests_status_check check (status in ('new','contacted','demo_done','pilot','won','lost')),
  add column if not exists notes text check (char_length(notes) <= 10000),
  add column if not exists next_follow_up date,
  add column if not exists lost_reason text check (char_length(lost_reason) <= 300),
  add column if not exists organization_id uuid references public.organizations(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

-- Commercial status of each customer organization. Kept out of public.organizations
-- because members can read their own organization row; founder notes must stay private.
create table if not exists public.hq_accounts (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  account_status text not null default 'active'
    check (account_status in ('internal','pilot','active','past_due','cancelled')),
  pilot_ends_at date,
  billing_cycle text not null default 'annual' check (billing_cycle in ('annual','monthly')),
  notes text check (char_length(notes) <= 10000),
  updated_at timestamptz not null default now()
);
alter table public.hq_accounts enable row level security;
revoke all on public.hq_accounts from anon, authenticated;

-- The demo organization is ours, not a customer
insert into public.hq_accounts (organization_id, account_status)
select id, 'internal' from public.organizations where slug = 'demo-steel'
on conflict (organization_id) do nothing;

-- Founder devices that receive HQ push notifications (new demo requests…)
create table if not exists public.hq_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
alter table public.hq_push_subscriptions enable row level security;
revoke all on public.hq_push_subscriptions from anon, authenticated;

-- Audit trail of every HQ action
create table if not exists public.hq_audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_email text not null,
  action text not null,
  target text,
  details jsonb
);
alter table public.hq_audit_log enable row level security;
revoke all on public.hq_audit_log from anon, authenticated;
create index if not exists hq_audit_log_at_idx on public.hq_audit_log (at desc);
