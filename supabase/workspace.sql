-- Run once in a new Supabase project's SQL editor. The public/publishable key
-- is used only with authenticated users; never expose a service-role key.
create table if not exists public.karobar_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null check (revision >= 1),
  backup jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.karobar_workspaces enable row level security;
revoke all on public.karobar_workspaces from anon, authenticated;
grant select, insert, update on public.karobar_workspaces to authenticated;
drop policy if exists "Read own business" on public.karobar_workspaces;
drop policy if exists "Create own business" on public.karobar_workspaces;
drop policy if exists "Update own business" on public.karobar_workspaces;
create policy "Read own business" on public.karobar_workspaces for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own business" on public.karobar_workspaces for insert to authenticated with check ((select auth.uid()) = user_id and revision=1);
create policy "Update own business" on public.karobar_workspaces for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create or replace function public.karobar_revision_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id <> old.user_id or new.revision <> old.revision+1 then raise exception 'Workspace revision conflict'; end if;
  new.updated_at=now();
  return new;
end;
$$;
drop trigger if exists karobar_revision_guard on public.karobar_workspaces;
create trigger karobar_revision_guard before update on public.karobar_workspaces for each row execute function public.karobar_revision_guard();
