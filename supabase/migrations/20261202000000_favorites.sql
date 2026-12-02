-- Tibyān favorites: saved surahs and verses (favorites brief, 2026-12-02).
-- Additive only: one new table, its policies and one function. Nothing is dropped or reset.
--
-- One row per thing a learner has ever saved, keyed by (user, kind, ref):
--   kind 'surah'  ref '2'      (a surah id)
--   kind 'verse'  ref '2:255'  (surah:ayah)
-- A removal is kept as removed = true with its time (a tombstone), so un-saving
-- on one device reaches the others and an older copy can never bring it back.
-- Rows are never deleted from the browser.

create table if not exists public.favorites (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('surah', 'verse')),
  ref text not null check (
    (kind = 'surah' and ref ~ '^[0-9]{1,3}$') or (kind = 'verse' and ref ~ '^[0-9]{1,3}:[0-9]{1,3}$')
  ),
  removed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);

alter table public.favorites enable row level security;

drop policy if exists "favorites: read own" on public.favorites;
create policy "favorites: read own" on public.favorites
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "favorites: insert own" on public.favorites;
create policy "favorites: insert own" on public.favorites
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "favorites: update own" on public.favorites;
create policy "favorites: update own" on public.favorites
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- No delete policy: a removal is an update (removed = true), never a delete.

-- Saving and the sign-in merge are the same rule: per item, the newest change
-- wins; at the same moment a save beats a removal. Order-independent and
-- idempotent (replaying a change does nothing). Runs as the caller, so the
-- policies above apply, and writes only rows of auth.uid().
create or replace function public.put_favorites(items jsonb)
returns integer
language sql
security invoker
set search_path = ''
as $$
  with incoming as (
    select distinct on (x.kind, x.ref) x.*
    from jsonb_to_recordset(items) as x(kind text, ref text, removed boolean, updated_at timestamptz)
    where x.updated_at is not null
    order by x.kind, x.ref, x.updated_at desc, x.removed asc
  ), done as (
    insert into public.favorites as f (user_id, kind, ref, removed, updated_at)
    select auth.uid(), i.kind, i.ref, coalesce(i.removed, false), i.updated_at
    from incoming i
    on conflict (user_id, kind, ref) do update set
      removed = excluded.removed,
      updated_at = excluded.updated_at
    where excluded.updated_at > f.updated_at
       or (excluded.updated_at = f.updated_at and f.removed and not excluded.removed)
    returning 1
  )
  select count(*)::integer from done;
$$;

revoke all on function public.put_favorites(jsonb) from public, anon;
grant execute on function public.put_favorites(jsonb) to authenticated;

grant select, insert, update on public.favorites to authenticated;
