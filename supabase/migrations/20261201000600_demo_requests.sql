-- Demo requests submitted from the public website (karios.ca/demo).
-- Platform-level table: not tied to any organization, only the service role reads or writes it.
create table if not exists public.demo_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 120),
  company text not null check (char_length(company) between 2 and 160),
  email text not null check (char_length(email) between 5 and 200),
  role text check (char_length(role) <= 120),
  machines integer check (machines between 1 and 100000),
  country text check (char_length(country) <= 80),
  message text check (char_length(message) <= 2000),
  status text not null default 'new' check (status in ('new','contacted','pilot','won','lost'))
);
alter table public.demo_requests enable row level security;
revoke all on public.demo_requests from anon, authenticated;
create index if not exists demo_requests_created_idx on public.demo_requests (created_at desc);
