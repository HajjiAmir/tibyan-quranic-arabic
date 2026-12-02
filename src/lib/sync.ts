// Progress as account rows (public.progress, supabase/migrations/…_accounts.sql),
// and back. Pure, so it is tested without a server (tests/storage.test.ts).

import { DAY, INTERVALS, KNOWN_BOX, type Store } from './practice';
import { FAVORITE_ID, SAFE_PATH, SCHEMA_VERSION, VERSE_ID, mergeStudied, type History, type LastPlace, type Mark, type Snapshot } from './storage';

export type ItemType = 'word' | 'root' | 'practice' | 'day' | 'verse' | 'history' | 'batch' | 'place';

export interface Row {
  item_type: ItemType;
  item_id: string;
  box?: number | null;
  due_at?: string | null;
  review_count?: number;
  right_count?: number;
  missed_count?: number;
  secure?: boolean;
  data?: Record<string, unknown> | null;
  updated_at: string;
}

const iso = (ms: number) => new Date(Math.round(ms)).toISOString();
const ms = (s: string | null | undefined) => (s ? Date.parse(s) : 0);
/** When a Leitner box was set: its due time minus that box's gap. */
const setAt = (box: number, due: number) => due - (INTERVALS[box] ?? 0) * DAY;

const STORES: [keyof Pick<Snapshot, 'vocab' | 'roots' | 'srs'>, ItemType][] = [
  ['vocab', 'word'],
  ['roots', 'root'],
  ['srs', 'practice'],
];

export const rowKey = (r: Pick<Row, 'item_type' | 'item_id'>) => `${r.item_type}\u0000${r.item_id}`;

export function snapshotToRows(s: Snapshot): Row[] {
  const rows: Row[] = [];
  for (const [part, type] of STORES)
    for (const [id, b] of Object.entries(s[part]))
      rows.push({ item_type: type, item_id: id, box: b.box, due_at: iso(b.due), secure: b.box >= KNOWN_BOX, updated_at: iso(setAt(b.box, b.due)) });
  for (const d of s.days) rows.push({ item_type: 'day', item_id: d, updated_at: `${d}T00:00:00.000Z` });
  // Every verse ever marked, with its latest change: a removal is sent as on:false, never left out.
  const { studied, marks } = mergeStudied(s, s);
  const on = new Set(Object.entries(studied).flatMap(([surah, vs]) => vs.map((v) => `${surah}:${v}`)));
  for (const id of new Set([...on, ...Object.keys(marks)]))
    rows.push({ item_type: 'verse', item_id: id, data: { on: on.has(id) }, updated_at: iso(marks[id]?.t ?? 0) });
  for (const [id, h] of Object.entries(s.history))
    rows.push({ item_type: 'history', item_id: id, right_count: h.r, missed_count: h.m, review_count: h.r + h.m, updated_at: iso(h.t) });
  for (const [id, t] of Object.entries(s.batches)) rows.push({ item_type: 'batch', item_id: id, updated_at: iso(t) });
  if (s.last) rows.push({ item_type: 'place', item_id: 'last', data: { path: s.last.path, label: s.last.label }, updated_at: iso(s.last.at) });
  return rows;
}

export function rowsToSnapshot(rows: Row[]): Snapshot {
  const s: Snapshot = {
    schema: SCHEMA_VERSION,
    at: 0,
    vocab: {},
    roots: {},
    srs: {},
    days: [],
    studied: {},
    history: {},
    batches: {},
    last: null,
    marks: {},
    favorites: {},
  };
  const stores: Record<string, Store> = { word: s.vocab, root: s.roots, practice: s.srs };
  for (const r of rows) {
    const store = stores[r.item_type];
    if (store) {
      // Box 0 is a forgotten card.
      if (r.box && r.box >= 1 && r.box <= 5 && r.due_at) store[r.item_id] = { box: r.box, due: ms(r.due_at) };
    } else if (r.item_type === 'day') {
      if (/^\d{4}-\d{2}-\d{2}$/.test(r.item_id)) s.days.push(r.item_id);
    } else if (r.item_type === 'verse') {
      if (!VERSE_ID.test(r.item_id)) continue;
      const on = r.data?.on !== false; // rows written before removals synced have no data: they are marks
      const t = ms(r.updated_at);
      if (on) {
        const [surah, v] = r.item_id.split(':');
        (s.studied[surah] ??= []).push(+v);
      }
      if (t > 0) s.marks[r.item_id] = { on, t };
    } else if (r.item_type === 'history') {
      s.history[r.item_id] = { r: r.right_count ?? 0, m: r.missed_count ?? 0, t: ms(r.updated_at) } satisfies History;
    } else if (r.item_type === 'batch') {
      s.batches[r.item_id] = ms(r.updated_at);
    } else if (r.item_type === 'place' && r.data && typeof r.data.path === 'string' && SAFE_PATH.test(r.data.path)) {
      s.last = { path: r.data.path, label: typeof r.data.label === 'string' ? r.data.label : '', at: ms(r.updated_at) } satisfies LastPlace;
    }
  }
  s.days.sort();
  s.days = s.days.slice(-400);
  for (const k of Object.keys(s.studied)) s.studied[k].sort((a, b) => a - b);
  return s;
}

/**
 * What changed since the last sync, as rows to write. A card present then and
 * gone now was forgotten on purpose ("I don't know this"): it is sent as box 0.
 */
export function changedRows(now: Snapshot, last: Snapshot | null, at = Date.now()): Row[] {
  const cur = snapshotToRows(now);
  if (!last) return cur;
  const before = new Map(snapshotToRows(last).map((r) => [rowKey(r), JSON.stringify(r)]));
  const out = cur.filter((r) => before.get(rowKey(r)) !== JSON.stringify(r));
  const seen = new Set(cur.map(rowKey));
  for (const [part, type] of STORES)
    for (const id of Object.keys(last[part]))
      if (!seen.has(rowKey({ item_type: type, item_id: id })))
        out.push({ item_type: type, item_id: id, box: 0, due_at: null, secure: false, updated_at: iso(at) });
  return out;
}

/* -------------------------------- favorites ------------------------------- */
// Saved surahs and verses (public.favorites, supabase/migrations/…_favorites.sql).
// One row per thing ever saved; a removal stays as removed = true with its time,
// so the newest change wins everywhere and a removal is never brought back.

export interface FavoriteRow {
  kind: 'surah' | 'verse';
  ref: string;
  removed: boolean;
  updated_at: string;
}

export function favoritesToRows(f: Snapshot['favorites']): FavoriteRow[] {
  return Object.entries(f).map(([id, m]) => {
    const [kind, ...ref] = id.split(':');
    return { kind: kind as FavoriteRow['kind'], ref: ref.join(':'), removed: !m.on, updated_at: iso(m.t) };
  });
}

export function rowsToFavorites(rows: FavoriteRow[]): Snapshot['favorites'] {
  const out: Record<string, Mark> = {};
  for (const r of rows) {
    const id = `${r.kind}:${r.ref}`;
    if (FAVORITE_ID.test(id)) out[id] = { on: !r.removed, t: ms(r.updated_at) };
  }
  return out;
}

/** Favorites changed since the last sync (all of them on a first sync). */
export function changedFavorites(now: Snapshot['favorites'], last: Snapshot['favorites'] | null): FavoriteRow[] {
  if (!last) return favoritesToRows(now);
  const changed: Snapshot['favorites'] = {};
  for (const [id, m] of Object.entries(now)) if (last[id]?.on !== m.on || last[id]?.t !== m.t) changed[id] = m;
  return favoritesToRows(changed);
}
