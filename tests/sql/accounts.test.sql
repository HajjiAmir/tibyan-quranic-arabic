-- Tests for supabase/migrations/20261201000000_accounts.sql. Every check raises on failure.
\set ON_ERROR_STOP on
insert into auth.users values ('11111111-1111-1111-1111-111111111111', 'a@example.test'), ('22222222-2222-2222-2222-222222222222', 'b@example.test');

do $$ begin
  assert (select count(*) from public.profiles) = 2, 'a profile per account';
  assert (select bool_and(not is_premium) from public.profiles), 'is_premium defaults to false';
end $$;

-- Act as learner A.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

-- Phone: word X box 4, word Y box 2.
select public.merge_progress('[
  {"item_type":"word","item_id":"X","box":4,"due_at":"2026-12-20T00:00:00Z","secure":true,"updated_at":"2026-12-13T00:00:00Z"},
  {"item_type":"word","item_id":"Y","box":2,"due_at":"2026-12-05T00:00:00Z","updated_at":"2026-12-02T00:00:00Z"},
  {"item_type":"day","item_id":"2026-11-30","updated_at":"2026-11-30T00:00:00Z"},
  {"item_type":"history","item_id":"words|Y","review_count":4,"right_count":3,"missed_count":1,"updated_at":"2026-12-01T00:00:00Z"},
  {"item_type":"place","item_id":"last","data":{"path":"/learn/study/words","label":"Learning new words"},"updated_at":"2026-12-01T10:00:00Z"}
]'::jsonb);
-- Laptop: X only box 2 (must not lower), Y box 2 set later (wins the tie), Z new.
select public.merge_progress('[
  {"item_type":"word","item_id":"X","box":2,"due_at":"2026-12-30T00:00:00Z","updated_at":"2026-12-29T00:00:00Z"},
  {"item_type":"word","item_id":"Y","box":2,"due_at":"2026-12-07T00:00:00Z","updated_at":"2026-12-04T00:00:00Z"},
  {"item_type":"word","item_id":"Z","box":5,"due_at":"2027-01-01T00:00:00Z","secure":true,"updated_at":"2026-12-16T00:00:00Z"},
  {"item_type":"day","item_id":"2026-11-30","updated_at":"2026-11-30T00:00:00Z"},
  {"item_type":"day","item_id":"2026-12-01","updated_at":"2026-12-01T00:00:00Z"},
  {"item_type":"history","item_id":"words|Y","review_count":5,"right_count":1,"missed_count":4,"updated_at":"2026-12-02T00:00:00Z"},
  {"item_type":"place","item_id":"last","data":{"path":"/surah/2","label":"Reading surah 2"},"updated_at":"2026-12-01T09:00:00Z"}
]'::jsonb);

create temp table before_again as select * from public.progress;
-- Running the laptop merge again changes nothing.
select public.merge_progress('[
  {"item_type":"word","item_id":"X","box":2,"due_at":"2026-12-30T00:00:00Z","updated_at":"2026-12-29T00:00:00Z"},
  {"item_type":"word","item_id":"Z","box":5,"due_at":"2027-01-01T00:00:00Z","secure":true,"updated_at":"2026-12-16T00:00:00Z"}
]'::jsonb);

do $$ begin
  assert (select box from public.progress where item_id = 'X') = 4, 'never lowered';
  assert (select due_at from public.progress where item_id = 'X') = '2026-12-20T00:00:00Z', 'kept the higher box''s due';
  assert (select due_at from public.progress where item_id = 'Y') = '2026-12-07T00:00:00Z', 'same box: the later one';
  assert (select box from public.progress where item_id = 'Z') = 5, 'new item added';
  assert (select count(*) from public.progress where item_type = 'day') = 2, 'days unioned, no duplicates';
  assert (select (right_count, missed_count, review_count) from public.progress where item_id = 'words|Y') = (3, 4, 5), 'larger counts';
  assert (select data->>'path' from public.progress where item_type = 'place') = '/learn/study/words', 'the more recent place';
  assert (select count(*) from public.progress) = 7, 'seven rows, no duplicates';
  assert not exists (select * from public.progress except select * from before_again), 'merge twice = no change';
end $$;

-- Everyday save: a miss sends X back to box 1 (newer), a stale write is ignored.
select public.put_progress('[{"item_type":"word","item_id":"X","box":1,"due_at":"2027-01-02T00:30:00Z","updated_at":"2027-01-02T00:00:00Z"}]'::jsonb);
select public.put_progress('[{"item_type":"word","item_id":"X","box":5,"due_at":"2026-12-01T00:00:00Z","updated_at":"2026-11-01T00:00:00Z"}]'::jsonb);
do $$ begin
  assert (select box from public.progress where item_id = 'X') = 1, 'newer change wins, older ignored';
end $$;

-- A learner cannot see, write or set premium for anyone else.
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  assert (select count(*) from public.progress) = 0, 'B sees none of A''s rows';
  assert (select count(*) from public.profiles) = 1, 'B sees only their profile';
end $$;
select public.merge_progress('[{"item_type":"word","item_id":"X","box":5,"due_at":"2027-01-01T00:00:00Z","updated_at":"2030-01-01T00:00:00Z"}]'::jsonb);
do $$ begin
  assert (select count(*) from public.progress) = 1, 'B''s write went to B';
end $$;
do $$ begin
  begin
    insert into public.progress (user_id, item_type, item_id, box) values ('11111111-1111-1111-1111-111111111111', 'word', 'Q', 5);
    raise exception 'B wrote a row for A';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.profiles set is_premium = true;
    raise exception 'premium was set from the browser';
  exception when insufficient_privilege then null;
  end;
end $$;
do $$ begin
  begin
    delete from public.progress;
    raise exception 'delete was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select box from public.progress where user_id = '11111111-1111-1111-1111-111111111111' and item_id = 'X') = 1, 'A untouched by B';
end $$;

-- Signed out (anon): nothing.
set role anon;
do $$ begin
  begin
    perform public.merge_progress('[]'::jsonb);
    raise exception 'anon could call merge_progress';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.progress;
    raise exception 'anon could read progress';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select 'all account tests passed' as result;
