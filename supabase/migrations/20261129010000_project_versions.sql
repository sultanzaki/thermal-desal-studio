-- Version history: periodic snapshots, snapshots on close, manual labelled versions and pre-restore backups.
create table if not exists public.project_versions (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  revision    integer not null,
  name        text not null,
  data        jsonb not null,
  reason      text not null check (reason in ('auto', 'close', 'manual', 'restore')),
  label       text check (label is null or char_length(label) <= 80),
  created_by  uuid references public.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists project_versions_project_idx on public.project_versions(project_id, created_at desc);

alter table public.project_versions enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on public.project_versions from %I', r);
    end if;
  end loop;
end $$;
