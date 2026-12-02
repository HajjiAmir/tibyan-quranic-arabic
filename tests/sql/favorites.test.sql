-- Tests for supabase/migrations/20261202000000_favorites.sql. Every check raises on failure.
-- Runs after accounts.test.sql (learners A and B exist).
\set ON_ERROR_STOP on
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

-- Verse unmarks (progress, item_type 'verse'): an unmark saved later is not undone by
-- a sign-in merge from a browser that still has the verse from before.
select public.put_progress('[{"item_type":"verse","item_id":"2:255","data":{"on":false},"updated_at":"2026-12-02T09:00:00Z"}]'::jsonb);
select public.merge_progress('[{"item_type":"verse","item_id":"2:255","data":{"on":true},"updated_at":"2026-12-01T09:00:00Z"},
  {"item_type":"verse","item_id":"2:256","updated_at":"1970-01-01T00:00:00Z"}]'::jsonb);
do $$ begin
  assert (select data->>'on' from public.progress where item_type = 'verse' and item_id = '2:255') = 'false', 'unmark kept through the merge';
end $$;
select public.put_progress('[{"item_type":"verse","item_id":"2:255","data":{"on":true},"updated_at":"2026-12-02T09:30:00Z"}]'::jsonb);
do $$ begin
  assert (select data->>'on' from public.progress where item_type = 'verse' and item_id = '2:255') = 'true', 'marked again later: on';
end $$;

-- Phone (signed out, then signs in): saved surah 2 and verse 2:255.
select public.put_favorites('[
  {"kind":"surah","ref":"2","removed":false,"updated_at":"2026-12-02T10:00:00Z"},
  {"kind":"verse","ref":"2:255","removed":false,"updated_at":"2026-12-02T10:01:00Z"}
]'::jsonb);
-- Laptop: removed 2:255 later, saved surah 36; also has an older copy of surah 2.
select public.put_favorites('[
  {"kind":"verse","ref":"2:255","removed":true,"updated_at":"2026-12-02T11:00:00Z"},
  {"kind":"surah","ref":"36","removed":false,"updated_at":"2026-12-02T10:30:00Z"},
  {"kind":"surah","ref":"2","removed":false,"updated_at":"2026-12-01T09:00:00Z"}
]'::jsonb);
create temp table fav_before as select * from public.favorites;
-- The phone's first copy arrives again (an old local state merging late): nothing changes.
select public.put_favorites('[
  {"kind":"surah","ref":"2","removed":false,"updated_at":"2026-12-02T10:00:00Z"},
  {"kind":"verse","ref":"2:255","removed":false,"updated_at":"2026-12-02T10:01:00Z"}
]'::jsonb);
do $$ begin
  assert (select removed from public.favorites where ref = '2:255'), 'a removal is not resurrected by an older save';
  assert (select updated_at from public.favorites where kind = 'surah' and ref = '2') = '2026-12-02T10:00:00Z', 'the newer save kept';
  assert (select count(*) from public.favorites) = 3, 'three rows, no duplicates';
  assert not exists (select * from public.favorites except select * from fav_before), 'replay = no change';
end $$;
-- Saved again on the phone, later: the save wins over the removal.
select public.put_favorites('[{"kind":"verse","ref":"2:255","removed":false,"updated_at":"2026-12-02T12:00:00Z"}]'::jsonb);
do $$ begin
  assert not (select removed from public.favorites where ref = '2:255'), 'a newer save wins';
end $$;
-- Same moment, save vs removal: the save wins, in either order.
select public.put_favorites('[{"kind":"surah","ref":"36","removed":true,"updated_at":"2026-12-02T10:30:00Z"}]'::jsonb);
do $$ begin
  assert not (select removed from public.favorites where ref = '36'), 'tie: save kept';
end $$;
-- Bad references are refused.
do $$ begin
  begin
    perform public.put_favorites('[{"kind":"surah","ref":"2:1","removed":false,"updated_at":"2026-12-02T10:00:00Z"}]'::jsonb);
    raise exception 'accepted a bad ref';
  exception when check_violation then null;
  end;
end $$;

-- Learner B sees none of A's, and cannot write A's.
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  assert (select count(*) from public.favorites) = 0, 'B sees none of A''s favorites';
  begin
    insert into public.favorites (user_id, kind, ref) values ('11111111-1111-1111-1111-111111111111', 'surah', '1');
    raise exception 'B wrote A''s favorite';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.favorites;
    assert not found, 'no delete';
  exception when insufficient_privilege then null;
  end;
end $$;
update public.favorites set removed = true; -- touches nothing of A's (RLS)
reset role;
do $$ begin
  assert (select count(*) from public.favorites where removed) = 0, 'B could not change A''s rows';
end $$;
-- The anonymous role cannot call it.
set role anon;
do $$ begin
  begin
    perform public.put_favorites('[]'::jsonb);
    raise exception 'anon called put_favorites';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select 'favorites: all checks passed' as result;
