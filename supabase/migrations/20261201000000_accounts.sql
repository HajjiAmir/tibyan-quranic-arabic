-- Tibyān accounts: profiles and saved progress (fixes brief, 2026-12-01).
-- Additive only: new tables, functions and policies. Nothing is dropped or reset.
-- Run with the Supabase CLI (see docs/reports/2026-12-01-fixes.md):
--   supabase link --project-ref <ref> && supabase db push

-- ------------------------------------------------------------------ profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  is_premium boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- A learner reads their own profile. There is no update policy, so nobody can
-- set is_premium from the browser; only the service role (server side) can.
drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

-- A profile row for every new account, made by the database itself.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------------ progress
-- One row per thing learned, keyed by (user, type, id):
--   word / root / practice  a Leitner card: box 1-5 (0 = forgotten), due_at
--   day                     a date with at least one review (the streak)
--   verse                   a verse marked studied ("2:255")
--   history                 answers right / missed for one item
--   batch                   when a passed batch was last reviewed
--   place                   where the learner left off (data: path, label)
create table if not exists public.progress (
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  item_type text not null check (item_type in ('word', 'root', 'practice', 'day', 'verse', 'history', 'batch', 'place')),
  item_id text not null check (char_length(item_id) between 1 and 200),
  box smallint check (box between 0 and 5),
  due_at timestamptz,
  review_count integer not null default 0 check (review_count >= 0),
  right_count integer not null default 0 check (right_count >= 0),
  missed_count integer not null default 0 check (missed_count >= 0),
  secure boolean not null default false,
  data jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);

alter table public.progress enable row level security;

drop policy if exists "progress: read own" on public.progress;
create policy "progress: read own" on public.progress
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "progress: insert own" on public.progress;
create policy "progress: insert own" on public.progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "progress: update own" on public.progress;
create policy "progress: update own" on public.progress
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- No delete policy: progress is never deleted from the browser (a forgotten card is box 0).

-- --------------------------------------------------------------- write paths
-- Both run as the caller (security invoker), so the policies above still apply,
-- and both write only rows of auth.uid().

-- Sign-in merge: a browser's progress joins the account's. Idempotent and
-- order-independent; never lowers what the account already has:
--   box: the higher; same box: the later due_at;
--   counts: the larger; secure: either; updated_at: the later;
--   place: the more recent one.
create or replace function public.merge_progress(items jsonb)
returns integer
language sql
security invoker
set search_path = ''
as $$
  with incoming as (
    select distinct on (x.item_type, x.item_id) x.*
    from jsonb_to_recordset(items) as x(
      item_type text, item_id text, box smallint, due_at timestamptz,
      review_count integer, right_count integer, missed_count integer,
      secure boolean, data jsonb, updated_at timestamptz)
    order by x.item_type, x.item_id, x.box desc nulls last, x.due_at desc nulls last, x.updated_at desc nulls last
  ), done as (
    insert into public.progress as p
      (user_id, item_type, item_id, box, due_at, review_count, right_count, missed_count, secure, data, updated_at)
    select auth.uid(), i.item_type, i.item_id, i.box, i.due_at,
           coalesce(i.review_count, 0), coalesce(i.right_count, 0), coalesce(i.missed_count, 0),
           coalesce(i.secure, false), i.data, coalesce(i.updated_at, now())
    from incoming i
    on conflict (user_id, item_type, item_id) do update set
      due_at = case
        when coalesce(excluded.box, 0) > coalesce(p.box, 0) then excluded.due_at
        when coalesce(excluded.box, 0) < coalesce(p.box, 0) then p.due_at
        else greatest(p.due_at, excluded.due_at) end,
      box = greatest(p.box, excluded.box),
      review_count = greatest(p.review_count, excluded.review_count),
      right_count = greatest(p.right_count, excluded.right_count),
      missed_count = greatest(p.missed_count, excluded.missed_count),
      secure = p.secure or excluded.secure,
      data = case when excluded.updated_at > p.updated_at then coalesce(excluded.data, p.data) else coalesce(p.data, excluded.data) end,
      updated_at = greatest(p.updated_at, excluded.updated_at)
    returning 1
  )
  select count(*)::integer from done;
$$;

-- Everyday saving after sign-in: each change is written as it happens, and the
-- newer change wins (a missed card going back to box 1 is a real change, as the
-- Leitner system requires). Replaying the same change does nothing.
create or replace function public.put_progress(items jsonb)
returns integer
language sql
security invoker
set search_path = ''
as $$
  with incoming as (
    select distinct on (x.item_type, x.item_id) x.*
    from jsonb_to_recordset(items) as x(
      item_type text, item_id text, box smallint, due_at timestamptz,
      review_count integer, right_count integer, missed_count integer,
      secure boolean, data jsonb, updated_at timestamptz)
    order by x.item_type, x.item_id, x.updated_at desc nulls last
  ), done as (
    insert into public.progress as p
      (user_id, item_type, item_id, box, due_at, review_count, right_count, missed_count, secure, data, updated_at)
    select auth.uid(), i.item_type, i.item_id, i.box, i.due_at,
           coalesce(i.review_count, 0), coalesce(i.right_count, 0), coalesce(i.missed_count, 0),
           coalesce(i.secure, false), i.data, coalesce(i.updated_at, now())
    from incoming i
    on conflict (user_id, item_type, item_id) do update set
      box = excluded.box,
      due_at = excluded.due_at,
      review_count = greatest(p.review_count, excluded.review_count),
      right_count = greatest(p.right_count, excluded.right_count),
      missed_count = greatest(p.missed_count, excluded.missed_count),
      secure = excluded.secure,
      data = excluded.data,
      updated_at = excluded.updated_at
    where excluded.updated_at > p.updated_at
    returning 1
  )
  select count(*)::integer from done;
$$;

revoke all on function public.merge_progress(jsonb) from public, anon;
revoke all on function public.put_progress(jsonb) from public, anon;
grant execute on function public.merge_progress(jsonb) to authenticated;
grant execute on function public.put_progress(jsonb) to authenticated;

grant select on public.profiles to authenticated;
grant select, insert, update on public.progress to authenticated;
