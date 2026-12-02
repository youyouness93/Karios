-- Interface language of each company (applies to everyone and to shop-floor devices).
-- Each user can still override it for themselves (auth user metadata "lang").
alter table public.organizations
  add column if not exists language text not null default 'en' check (language in ('en','fr'));
