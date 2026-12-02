// Run: npm test  (Node 22, type stripping; no test framework needed)
import assert from 'node:assert/strict';

// A small in-memory localStorage, with a switch to make writes fail.
const mem = new Map<string, string>();
let failWrites = false;
(globalThis as any).localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => {
    if (failWrites) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    mem.set(k, String(v));
  },
  removeItem: (k: string) => void mem.delete(k),
};

const S = await import('../src/lib/storage.ts');
const { mergeSnapshots, snapshot, restore, migrate, readStore, setRaw, saveStatus, parseSnapshot, PROGRESS_KEYS } = S;

const DAY = 86_400_000;
const snap = (p: Partial<ReturnType<typeof snapshot>>) => ({
  schema: 3, at: 0, vocab: {}, roots: {}, srs: {}, days: [], studied: {}, history: {}, batches: {}, last: null, marks: {}, favorites: {}, ...p,
});
let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log('ok', name);
};

// Two browsers with different progress.
const phone = snap({
  at: 10,
  vocab: { 'كِتَاب': { box: 4, due: 20 * DAY }, 'رَبّ': { box: 2, due: 5 * DAY }, 'قَالَ': { box: 1, due: 1 } },
  roots: { 'ك ت ب': { box: 3, due: 9 } },
  days: ['2026-11-20', '2026-11-21'],
  studied: { '1': [1, 2, 3] },
  history: { 'words|رَبّ': { r: 3, m: 1, t: 100 } },
  batches: { 'words|0': 50 },
  last: { path: '/learn/study/words', label: 'Learning new words', at: 200 },
});
const laptop = snap({
  at: 20,
  vocab: { 'كِتَاب': { box: 2, due: 30 * DAY }, 'رَبّ': { box: 2, due: 7 * DAY }, 'يَوْم': { box: 5, due: 40 * DAY } },
  roots: { 'ر ب ب': { box: 1, due: 4 } },
  days: ['2026-11-21', '2026-11-25'],
  studied: { '1': [3, 4], '2': [255] },
  history: { 'words|رَبّ': { r: 1, m: 4, t: 300 }, 'words|يَوْم': { r: 2, m: 0, t: 50 } },
  batches: { 'words|0': 80, 'words|1': 90 },
  last: { path: '/surah/2', label: 'Reading surah 2', at: 100 },
});

test('higher box wins, never lowered', () => {
  const m = mergeSnapshots(phone, laptop);
  assert.deepEqual(m.vocab['كِتَاب'], { box: 4, due: 20 * DAY }); // phone's 4 beats laptop's 2
  assert.deepEqual(m.vocab['يَوْم'], { box: 5, due: 40 * DAY });
  assert.deepEqual(m.vocab['قَالَ'], { box: 1, due: 1 });
});
test('same box: the more recently set one', () => {
  assert.deepEqual(mergeSnapshots(phone, laptop).vocab['رَبّ'], { box: 2, due: 7 * DAY });
});
test('no loss, no duplicates: every item of both, once', () => {
  const m = mergeSnapshots(phone, laptop);
  assert.deepEqual(Object.keys(m.vocab).sort(), ['رَبّ', 'قَالَ', 'كِتَاب', 'يَوْم'].sort());
  assert.deepEqual(Object.keys(m.roots).sort(), ['ر ب ب', 'ك ت ب'].sort());
  assert.deepEqual(m.studied, { '1': [1, 2, 3, 4], '2': [255] });
  assert.deepEqual(m.days, ['2026-11-20', '2026-11-21', '2026-11-25']);
  assert.deepEqual(m.batches, { 'words|0': 80, 'words|1': 90 });
});
test('history keeps the larger counts and the latest time (no double counting)', () => {
  assert.deepEqual(mergeSnapshots(phone, laptop).history['words|رَبّ'], { r: 3, m: 4, t: 300 });
});
test('furthest / latest lesson place', () => {
  assert.equal(mergeSnapshots(phone, laptop).last?.path, '/learn/study/words');
});
test('order does not matter', () => {
  assert.deepEqual(mergeSnapshots(phone, laptop), mergeSnapshots(laptop, phone));
});
test('idempotent: merging again changes nothing', () => {
  const once = mergeSnapshots(phone, laptop);
  assert.deepEqual(mergeSnapshots(once, laptop), once);
  assert.deepEqual(mergeSnapshots(once, phone), once);
  assert.deepEqual(mergeSnapshots(once, once), once);
});
test('restore then snapshot round-trips', () => {
  mem.clear();
  const m = mergeSnapshots(phone, laptop);
  restore(m);
  const back = snapshot();
  assert.deepEqual({ ...back, at: 0 }, { ...m, at: 0 });
});
test('an unreadable store is set aside, not overwritten', () => {
  mem.clear();
  mem.set(PROGRESS_KEYS.vocab, '{"كِتَاب":{"box":4,"due":1}'); // truncated JSON
  assert.deepEqual(readStore(PROGRESS_KEYS.vocab), {});
  assert.equal(mem.get(PROGRESS_KEYS.vocab + '.unreadable'), '{"كِتَاب":{"box":4,"due":1}');
});
test('a failed write is reported, then recovers', () => {
  failWrites = true;
  assert.equal(setRaw(PROGRESS_KEYS.vocab, '{}'), false);
  assert.equal(saveStatus().ok, false);
  failWrites = false;
  assert.equal(setRaw(PROGRESS_KEYS.vocab, '{}'), true);
  assert.equal(saveStatus().ok, true);
});
test('migration: v1 data kept as is, backed up once, runs once', () => {
  mem.clear();
  mem.set(PROGRESS_KEYS.vocab, JSON.stringify({ 'كِتَاب': { box: 3, due: 5 } }));
  mem.set(PROGRESS_KEYS.days, JSON.stringify(['2026-11-30']));
  migrate();
  assert.equal(mem.get(PROGRESS_KEYS.vocab), JSON.stringify({ 'كِتَاب': { box: 3, due: 5 } }));
  assert.ok(mem.get('tibyan.backup.v1')?.includes('كِتَاب'));
  assert.equal(JSON.parse(mem.get('tibyan.meta')!).v, 3);
  const keys = [...mem.keys()].sort();
  migrate();
  assert.deepEqual([...mem.keys()].sort(), keys);
});
test('an outside snapshot is checked: bad entries dropped, newer schema refused', () => {
  const p = parseSnapshot({ schema: 2, vocab: { a: { box: 9, due: 1 }, b: { box: 2, due: 3 }, c: 'x' }, days: ['2026-11-01', 'nope'], last: { path: 'javascript:x', at: 1 } });
  assert.deepEqual(p?.vocab, { b: { box: 2, due: 3 } });
  assert.deepEqual(p?.days, ['2026-11-01']);
  assert.equal(p?.last, null);
  assert.equal(parseSnapshot({ schema: 99 }), null);
});

// ---- account rows (src/lib/sync.ts) ----
const Y = await import('../src/lib/sync.ts');
test('progress → account rows → progress is exact', () => {
  const m = mergeSnapshots(phone, laptop);
  const back = Y.rowsToSnapshot(Y.snapshotToRows(m));
  assert.deepEqual({ ...back, at: 0 }, { ...m, at: 0 });
});
test('rows: a key per item, no duplicates', () => {
  const rows = Y.snapshotToRows(mergeSnapshots(phone, laptop));
  assert.equal(new Set(rows.map(Y.rowKey)).size, rows.length);
});
test('changes since the last sync: only what changed, forgotten cards as box 0', () => {
  const before = mergeSnapshots(phone, laptop);
  const now = structuredClone(before);
  now.vocab['رَبّ'] = { box: 3, due: 9 * DAY };
  delete now.vocab['قَالَ'];
  now.days.push('2026-12-01');
  const rows = Y.changedRows(now, before, 1000);
  assert.deepEqual(rows.map((r) => `${r.item_type}:${r.item_id}:${r.box ?? ''}`).sort(), ['day:2026-12-01:', 'word:رَبّ:3', 'word:قَالَ:0'].sort());
  assert.deepEqual(Y.changedRows(before, before), []);
});
test('a forgotten card (box 0) from the account is not restored', () => {
  const s = Y.rowsToSnapshot([{ item_type: 'word', item_id: 'x', box: 0, due_at: null, updated_at: new Date(5).toISOString() }]);
  assert.deepEqual(s.vocab, {});
});

// ---- verse unmarks and favorites: removals travel, never resurrected ----
test('an unmarked verse stays unmarked when merged with an older copy that has it', () => {
  const a = snap({ studied: { '2': [255, 256] } }); // old device: marked before marks existed
  const b = snap({ studied: { '2': [256] }, marks: { '2:255': { on: false, t: 500 } } }); // unmarked later
  for (const m of [mergeSnapshots(a, b), mergeSnapshots(b, a)]) {
    assert.deepEqual(m.studied, { '2': [256] });
    assert.deepEqual(m.marks, { '2:255': { on: false, t: 500 } });
  }
  // marked again later on the first device: the newer mark wins
  const a2 = snap({ studied: { '2': [255, 256] }, marks: { '2:255': { on: true, t: 900 } } });
  assert.deepEqual(mergeSnapshots(a2, b).studied, { '2': [255, 256] });
  const m = mergeSnapshots(a, b);
  assert.deepEqual(mergeSnapshots(m, b), m, 'idempotent');
});
test('an unmark reaches the account as a row, and comes back as an unmark', () => {
  const before = snap({ studied: { '2': [255] } });
  const now = snap({ studied: {}, marks: { '2:255': { on: false, t: 700 } } });
  const rows = Y.changedRows(now, before, 1000);
  assert.deepEqual(rows.map((r) => [r.item_type, r.item_id, r.data?.on, r.updated_at]), [['verse', '2:255', false, new Date(700).toISOString()]]);
  const back = Y.rowsToSnapshot(rows);
  assert.deepEqual([back.studied, back.marks], [{}, { '2:255': { on: false, t: 700 } }]);
  // a row from before removals synced (no data) still reads as studied
  assert.deepEqual(Y.rowsToSnapshot([{ item_type: 'verse', item_id: '1:1', updated_at: new Date(0).toISOString() }]).studied, { '1': [1] });
});
test('favorites: the newest change wins both ways, a removal is never resurrected', () => {
  const phoneF = snap({ favorites: { 'surah:2': { on: true, t: 100 }, 'verse:2:255': { on: true, t: 100 } } });
  const laptopF = snap({ favorites: { 'verse:2:255': { on: false, t: 300 }, 'surah:36': { on: true, t: 200 } } });
  for (const m of [mergeSnapshots(phoneF, laptopF), mergeSnapshots(laptopF, phoneF)])
    assert.deepEqual(m.favorites, { 'surah:2': { on: true, t: 100 }, 'verse:2:255': { on: false, t: 300 }, 'surah:36': { on: true, t: 200 } });
  const m = mergeSnapshots(phoneF, laptopF);
  assert.deepEqual(mergeSnapshots(m, phoneF), m, 'idempotent');
  assert.deepEqual(mergeSnapshots(snap({ favorites: { 'surah:1': { on: false, t: 5 } } }), snap({ favorites: { 'surah:1': { on: true, t: 5 } } })).favorites['surah:1'].on, true, 'a tie keeps the save');
});
test('favorites → rows → favorites is exact; changes only', () => {
  const f = { 'surah:2': { on: true, t: 100 }, 'verse:2:255': { on: false, t: 300 } };
  const rows = Y.favoritesToRows(f);
  assert.deepEqual(rows.find((r) => r.kind === 'verse'), { kind: 'verse', ref: '2:255', removed: true, updated_at: new Date(300).toISOString() });
  assert.deepEqual(Y.rowsToFavorites(rows), f);
  assert.deepEqual(Y.changedFavorites(f, f), []);
  assert.deepEqual(Y.changedFavorites({ ...f, 'surah:2': { on: false, t: 400 } }, f).map((r) => [r.kind, r.ref, r.removed]), [['surah', '2', true]]);
  assert.deepEqual(Y.rowsToFavorites([{ kind: 'verse' as const, ref: 'x', removed: false, updated_at: '' }]), {}, 'bad ids dropped');
});
{
  mem.clear();
  const P = await import('../src/lib/progress.ts');
  const F = await import('../src/lib/favorites.ts');
  test('marking, unmarking and saving in the browser keep their times', () => {
    P.toggleVerse(2, 255);
    P.toggleVerse(2, 255);
    const s = snapshot();
    assert.deepEqual(s.studied, { '2': [] });
    assert.equal(s.marks['2:255'].on, false);
    F.setSaved(F.verseFav(2, 255), true);
    F.setSaved(F.surahFav(36), true);
    F.setSaved(F.verseFav(2, 255), false);
    assert.deepEqual(F.savedItems().map((i) => i.id), ['surah:36']);
    assert.equal(snapshot().favorites['verse:2:255'].on, false);
    const back = parseSnapshot(JSON.parse(JSON.stringify(snapshot())));
    assert.deepEqual(back?.favorites, snapshot().favorites, 'favorites survive the backup file');
  });
}
console.log(`\n${passed} passed`);
