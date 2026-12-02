// One place for everything Tibyān keeps in the browser (fixes brief, 2026-12-01).
//
// - Every read and write is guarded: blocked or full storage never crashes the
//   app, and a failed write is reported (the "Not saved on this device" state).
// - A value that cannot be read is set aside under `<key>.unreadable` before
//   anything else may overwrite it, so a corrupt entry can never silently wipe a
//   whole track (it used to read as empty and be written over).
// - One schema version (`tibyan.meta`) with forward migrations. A future change
//   to a key or a shape must be a migration below; each migration first keeps a
//   full backup (`tibyan.backup.v<from>`), so no change can wipe progress.
// - `snapshot`, `restore` and `mergeSnapshots` give the whole of a learner's
//   progress as one value: for moving it between addresses, for the backup file,
//   and for the account sync.

import type { Box, Store } from './practice';

export const SCHEMA_VERSION = 3;
const META_KEY = 'tibyan.meta';

/** Every key that holds the learner's progress (preferences are not progress). */
export const PROGRESS_KEYS = {
  vocab: 'tibyan.vocab.v1',
  roots: 'tibyan.roots.v1',
  srs: 'tibyan.srs.v1',
  days: 'tibyan.vocab.days.v1',
  studied: 'tibyan.progress.v1',
  history: 'tibyan.history.v1',
  batches: 'tibyan.batchReview.v1',
  last: 'tibyan.last.v1',
  /** When each verse was last marked or unmarked studied ("2:255" → mark): an unmark must win over an older mark. */
  marks: 'tibyan.verseMarks.v1',
  /** Saved surahs ("surah:2") and verses ("verse:2:255"), with removals kept as marks too. */
  favorites: 'tibyan.favorites.v1',
} as const;

/* ------------------------------ save status ------------------------------ */

export interface SaveStatus {
  ok: boolean;
  /** Last successful progress write (epoch ms), 0 when none this visit. */
  at: number;
  error?: string;
}
let status: SaveStatus = { ok: true, at: 0 };
const statusListeners = new Set<(s: SaveStatus, key: string) => void>();
const writeListeners = new Set<(key: string) => void>();

export const saveStatus = () => status;
export function onSaveStatus(fn: (s: SaveStatus, key: string) => void) {
  statusListeners.add(fn);
  return () => void statusListeners.delete(fn);
}
/** Called after every successful progress write (the account layer queues a sync). */
export function onProgressWrite(fn: (key: string) => void) {
  writeListeners.add(fn);
  return () => void writeListeners.delete(fn);
}
function report(s: SaveStatus, key: string) {
  status = s;
  statusListeners.forEach((f) => f(s, key));
}

const isProgressKey = (key: string) => (Object.values(PROGRESS_KEYS) as string[]).includes(key);

/* ------------------------------ raw access ------------------------------- */

export function getRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Write a string; true when it was kept. */
export function setRaw(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    if (isProgressKey(key)) report({ ok: false, at: status.at, error: (e as Error)?.name || 'Error' }, key);
    return false;
  }
  if (isProgressKey(key)) {
    report({ ok: true, at: Date.now() }, key);
    writeListeners.forEach((f) => f(key));
  }
  return true;
}

export function removeRaw(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* nothing to do */
  }
}

/** Keep an unreadable value aside once, so a later write cannot destroy it. */
function setAside(key: string, raw: string) {
  const aside = `${key}.unreadable`;
  if (getRaw(aside) === null) setRaw(aside, raw);
}

/**
 * Read JSON. Missing → `fallback`. Unparsable or the wrong shape → the raw value
 * is set aside and `fallback` returned.
 */
export function readJSON<T>(key: string, fallback: T, valid: (v: unknown) => boolean = () => true): T {
  const raw = getRaw(key);
  if (raw === null) return fallback;
  try {
    const v = JSON.parse(raw);
    if (valid(v)) return v as T;
  } catch {
    /* falls through */
  }
  setAside(key, raw);
  return fallback;
}

export const writeJSON = (key: string, v: unknown) => setRaw(key, JSON.stringify(v));

export const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isBox = (v: unknown): v is Box => isRecord(v) && typeof v.box === 'number' && typeof v.due === 'number';

/** A Leitner store: an object of {box, due}. Entries of another shape are dropped on read. */
export function readStore(key: string): Store {
  const v = readJSON<Record<string, unknown>>(key, {}, isRecord);
  const out: Store = {};
  for (const [k, b] of Object.entries(v)) if (isBox(b) && b.box >= 1 && b.box <= 5) out[k] = { box: b.box, due: b.due };
  return out;
}

/* ------------------------------- snapshot -------------------------------- */

export interface History {
  r: number;
  m: number;
  t: number;
}
export interface LastPlace {
  /** A hash route, e.g. "/learn/study/words". */
  path: string;
  label: string;
  at: number;
}

/**
 * A change to a set member: on (added) or off (removed), at time t (epoch ms).
 * Kept for removals too, so a removal made on one device is never undone by a
 * merge with an older copy that still has the item (last change wins).
 */
export interface Mark {
  on: boolean;
  t: number;
}

export interface Snapshot {
  schema: number;
  at: number;
  vocab: Store;
  roots: Store;
  srs: Store;
  days: string[];
  studied: Record<string, number[]>;
  history: Record<string, History>;
  batches: Record<string, number>;
  last: LastPlace | null;
  /** Verse marks, "surah:verse" → the last change. A studied verse with no mark was marked before marks existed (t 0). */
  marks: Record<string, Mark>;
  favorites: Record<string, Mark>;
}

const isMark = (v: unknown): v is Mark => isRecord(v) && typeof v.on === 'boolean' && typeof v.t === 'number';
function marksOf(v: unknown, id: RegExp): Record<string, Mark> {
  const out: Record<string, Mark> = {};
  if (isRecord(v)) for (const [k, m] of Object.entries(v)) if (id.test(k) && isMark(m)) out[k] = { on: m.on, t: m.t };
  return out;
}
export const VERSE_ID = /^\d{1,3}:\d{1,3}$/;
export const FAVORITE_ID = /^(surah:\d{1,3}|verse:\d{1,3}:\d{1,3})$/;

const isDays = (v: unknown) => Array.isArray(v);

export function snapshot(): Snapshot {
  return {
    schema: SCHEMA_VERSION,
    at: Date.now(),
    vocab: readStore(PROGRESS_KEYS.vocab),
    roots: readStore(PROGRESS_KEYS.roots),
    srs: readStore(PROGRESS_KEYS.srs),
    days: readJSON<unknown[]>(PROGRESS_KEYS.days, [], isDays).filter((d): d is string => typeof d === 'string'),
    studied: readJSON(PROGRESS_KEYS.studied, {}, isRecord),
    history: readJSON(PROGRESS_KEYS.history, {}, isRecord),
    batches: readJSON(PROGRESS_KEYS.batches, {}, isRecord),
    last: lastPlace(),
    marks: marksOf(readJSON(PROGRESS_KEYS.marks, {}, isRecord), VERSE_ID),
    favorites: marksOf(readJSON(PROGRESS_KEYS.favorites, {}, isRecord), FAVORITE_ID),
  };
}

/** True when a snapshot holds any learning at all. */
export function hasProgress(s: Snapshot): boolean {
  return (
    Object.keys(s.vocab).length +
      Object.keys(s.roots).length +
      Object.keys(s.srs).length +
      Object.keys(s.studied).length +
      s.days.length +
      Object.values(s.favorites).filter((m) => m.on).length >
    0
  );
}

export function progressCounts(s: Snapshot) {
  return {
    words: Object.keys(s.vocab).length,
    roots: Object.keys(s.roots).length,
    practice: Object.keys(s.srs).length,
    verses: Object.values(s.studied).reduce((n, v) => n + (Array.isArray(v) ? v.length : 0), 0),
    days: s.days.length,
    saved: Object.values(s.favorites).filter((m) => m.on).length,
  };
}

/** Write a whole snapshot. Each part is written only if it differs. */
export function restore(s: Snapshot) {
  const put = (key: string, v: unknown) => {
    const json = JSON.stringify(v);
    if (getRaw(key) !== json) setRaw(key, json);
  };
  put(PROGRESS_KEYS.vocab, s.vocab);
  put(PROGRESS_KEYS.roots, s.roots);
  put(PROGRESS_KEYS.srs, s.srs);
  put(PROGRESS_KEYS.days, s.days);
  put(PROGRESS_KEYS.studied, s.studied);
  put(PROGRESS_KEYS.history, s.history);
  put(PROGRESS_KEYS.batches, s.batches);
  if (s.last) put(PROGRESS_KEYS.last, s.last);
  put(PROGRESS_KEYS.marks, s.marks);
  put(PROGRESS_KEYS.favorites, s.favorites);
}

/* --------------------------------- merge --------------------------------- */
// Pure, order-independent and idempotent: merge(a, b) = merge(b, a), and
// merge(merge(a, b), b) = merge(a, b). Nothing learned is ever lowered.

/** Per item the higher box; on the same box the later one (later due = set more recently). */
export function mergeStores(a: Store, b: Store): Store {
  const out: Store = { ...a };
  for (const [k, y] of Object.entries(b)) {
    const x = out[k];
    if (!x || y.box > x.box || (y.box === x.box && y.due > x.due)) out[k] = { box: y.box, due: y.due };
  }
  return out;
}

/** The later change wins; at the same moment, "on" wins (nothing is lost on a tie). */
export const laterMark = (x: Mark | undefined, y: Mark | undefined): Mark | undefined =>
  !x ? y : !y ? x : y.t > x.t || (y.t === x.t && y.on && !x.on) ? y : x;

/** Last-change-wins merge of two sets of marks. */
export function mergeMarks(a: Record<string, Mark>, b: Record<string, Mark>): Record<string, Mark> {
  const out: Record<string, Mark> = { ...a };
  for (const [k, m] of Object.entries(b)) out[k] = { ...laterMark(out[k], m)! };
  return out;
}

/** Each verse's latest change: its mark, or for a studied verse without one, "on at time 0". */
function verseMarks(s: Pick<Snapshot, 'studied' | 'marks'>): Record<string, Mark> {
  const out: Record<string, Mark> = {};
  for (const [surah, vs] of Object.entries(s.studied)) for (const v of vs) out[`${surah}:${v}`] = { on: true, t: 0 };
  return mergeMarks(out, s.marks);
}

/** Studied verses and marks, merged so that a removal beats an older mark (and a newer mark beats a removal). */
export function mergeStudied(a: Snapshot, b: Snapshot): Pick<Snapshot, 'studied' | 'marks'> {
  const all = mergeMarks(verseMarks(a), verseMarks(b));
  const studied: Record<string, number[]> = {};
  const marks: Record<string, Mark> = {};
  for (const [id, m] of Object.entries(all)) {
    if (m.on) {
      const [surah, v] = id.split(':');
      (studied[surah] ??= []).push(+v);
    }
    if (m.t > 0) marks[id] = m;
  }
  for (const k of Object.keys(studied)) studied[k] = [...new Set(studied[k])].sort((x, y) => x - y);
  return { studied, marks };
}

export function mergeSnapshots(a: Snapshot, b: Snapshot): Snapshot {
  const { studied, marks } = mergeStudied(a, b);
  const history: Record<string, History> = { ...a.history };
  for (const [k, y] of Object.entries(b.history)) {
    const x = history[k];
    history[k] = x ? { r: Math.max(x.r, y.r), m: Math.max(x.m, y.m), t: Math.max(x.t, y.t) } : { ...y };
  }
  const batches: Record<string, number> = { ...a.batches };
  for (const [k, t] of Object.entries(b.batches)) batches[k] = Math.max(batches[k] ?? 0, t);
  const last = !a.last ? b.last : !b.last ? a.last : b.last.at > a.last.at ? b.last : a.last;
  return {
    schema: SCHEMA_VERSION,
    at: Math.max(a.at, b.at),
    vocab: mergeStores(a.vocab, b.vocab),
    roots: mergeStores(a.roots, b.roots),
    srs: mergeStores(a.srs, b.srs),
    days: [...new Set([...a.days, ...b.days])].sort().slice(-400),
    studied,
    history,
    batches,
    last,
    marks,
    favorites: mergeMarks(a.favorites, b.favorites),
  };
}

/** An in-app route only: starts with one slash, plain characters, no backslash. */
export const SAFE_PATH = /^\/(?![\/\\])[\w\-/:?=&%.]*$/;

/** Accept a snapshot from outside (a file, another address); null when it is not one. */
export function parseSnapshot(v: unknown): Snapshot | null {
  if (!isRecord(v) || typeof v.schema !== 'number' || v.schema > SCHEMA_VERSION) return null;
  const store = (x: unknown): Store => {
    const out: Store = {};
    if (isRecord(x)) for (const [k, b] of Object.entries(x)) if (isBox(b) && b.box >= 1 && b.box <= 5) out[k] = { box: b.box, due: b.due };
    return out;
  };
  const nums = (x: unknown) => (Array.isArray(x) ? x.filter((n): n is number => Number.isInteger(n)) : []);
  const studied: Record<string, number[]> = {};
  if (isRecord(v.studied)) for (const [k, l] of Object.entries(v.studied)) if (/^\d+$/.test(k)) studied[k] = nums(l);
  const history: Record<string, History> = {};
  if (isRecord(v.history))
    for (const [k, h] of Object.entries(v.history))
      if (isRecord(h) && typeof h.r === 'number' && typeof h.m === 'number' && typeof h.t === 'number') history[k] = { r: h.r, m: h.m, t: h.t };
  const batches: Record<string, number> = {};
  if (isRecord(v.batches)) for (const [k, t] of Object.entries(v.batches)) if (typeof t === 'number') batches[k] = t;
  const l = v.last;
  const last =
    isRecord(l) && typeof l.path === 'string' && SAFE_PATH.test(l.path) && typeof l.at === 'number'
      ? { path: l.path, label: typeof l.label === 'string' ? l.label : '', at: l.at }
      : null;
  return {
    schema: SCHEMA_VERSION,
    at: typeof v.at === 'number' ? v.at : 0,
    vocab: store(v.vocab),
    roots: store(v.roots),
    srs: store(v.srs),
    days: Array.isArray(v.days) ? v.days.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) : [],
    studied,
    history,
    batches,
    last,
    marks: marksOf(v.marks, VERSE_ID),
    favorites: marksOf(v.favorites, FAVORITE_ID),
  };
}

/** Merge an outside snapshot into this browser's progress; returns the result. */
export function mergeIntoLocal(incoming: Snapshot): Snapshot {
  const merged = mergeSnapshots(snapshot(), incoming);
  restore(merged);
  return merged;
}

/* ------------------------------- migrations ------------------------------ */

interface Meta {
  v: number;
  at: number;
}

/**
 * Forward migrations, keyed by the version they produce. Each runs once, after a
 * full backup of the progress as it was. To rename a key or reshape a value in
 * future: add `{ to: 3, run() { copy old → new, verify, then drop old } }` and
 * raise SCHEMA_VERSION. Never just change a key name in a module.
 */
const MIGRATIONS: { to: number; run: () => void }[] = [
  {
    // v1 → v2: every module kept its own key; v2 puts them under this one schema.
    // The keys and shapes are unchanged, so nothing moves; the backup is the safety.
    to: 2,
    run: () => {},
  },
  {
    // v2 → v3: two new keys (verse marks, favorites). Nothing existing moves.
    to: 3,
    run: () => {},
  },
];

/** Bring this browser's storage up to the current schema. Safe to call on every load. */
export function migrate() {
  const meta = readJSON<Meta>(META_KEY, { v: 1, at: 0 }, (v) => isRecord(v) && typeof v.v === 'number');
  if (meta.v >= SCHEMA_VERSION) return;
  const before = snapshot();
  if (hasProgress(before) && getRaw(`tibyan.backup.v${meta.v}`) === null) setRaw(`tibyan.backup.v${meta.v}`, JSON.stringify(before));
  for (const m of MIGRATIONS) if (m.to > meta.v && m.to <= SCHEMA_VERSION) m.run();
  setRaw(META_KEY, JSON.stringify({ v: SCHEMA_VERSION, at: Date.now() } satisfies Meta));
}

/** Ask the browser not to evict this site's storage under pressure (best effort). */
export function askPersistent() {
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch {
    /* not supported */
  }
}

/* ------------------------------ lesson place ----------------------------- */

export function setLastPlace(path: string, label: string) {
  writeJSON(PROGRESS_KEYS.last, { path, label, at: Date.now() } satisfies LastPlace);
}
export const lastPlace = () =>
  readJSON<LastPlace | null>(PROGRESS_KEYS.last, null, (v) => v === null || (isRecord(v) && typeof v.path === 'string' && SAFE_PATH.test(v.path) && typeof v.at === 'number'));
