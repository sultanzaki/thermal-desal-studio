-- RO Studio schema. Authentication is application-managed (NOT Supabase Auth):
-- all access goes through the Next.js server using a server-side connection.
-- RLS is enabled with no policies so the public anon/authenticated API roles
-- cannot read or write any of these tables.

create extension if not exists pgcrypto;

create table if not exists public.users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email = lower(email) and char_length(email) <= 254),
  name          text not null default '' check (char_length(name) <= 80),
  password_hash text not null,
  role          text not null default 'user' check (role in ('admin', 'user')),
  enabled       boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.sessions (
  token_hash text primary key,
  user_id    uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists sessions_user_id_idx on public.sessions(user_id);
create index if not exists sessions_expires_at_idx on public.sessions(expires_at);

create table if not exists public.login_attempts (
  key        text primary key,
  count      integer not null,
  expires_at timestamptz not null
);

create table if not exists public.projects (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 120),
  data       jsonb not null,
  revision   integer not null default 0,
  status     text not null default 'closed' check (status in ('open', 'closed')),
  opened_at  timestamptz,
  closed_at  timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists projects_user_updated_idx on public.projects(user_id, updated_at desc);

alter table public.users          enable row level security;
alter table public.sessions       enable row level security;
alter table public.login_attempts enable row level security;
alter table public.projects       enable row level security;

-- Defence in depth on Supabase: the public API roles get no table privileges at all.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on public.users, public.sessions, public.login_attempts, public.projects from %I', r);
    end if;
  end loop;
end $$;
