-- Language of the website the demo request came from, so the founder answers in the same language.
alter table public.demo_requests
  add column if not exists language text not null default 'en' check (language in ('en','fr'));
