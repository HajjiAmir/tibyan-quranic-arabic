// Per-viewer study progress, stored locally. Best-effort: every access is
// guarded so the app works even when storage is unavailable.

import { PROGRESS_KEYS, isRecord, readJSON, writeJSON, type Mark } from './storage';

const KEY = 'tibyan.progress.v1';

type Progress = Record<number, number[]>; // surahId -> studied verse ids

const read = (): Progress => readJSON<Progress>(KEY, {}, isRecord);
const write = (p: Progress) => writeJSON(KEY, p);

export function studiedVerses(surahId: number): Set<number> {
  return new Set(read()[surahId] ?? []);
}

export function toggleVerse(surahId: number, verseId: number): Set<number> {
  const p = read();
  const set = new Set(p[surahId] ?? []);
  if (set.has(verseId)) set.delete(verseId);
  else set.add(verseId);
  p[surahId] = [...set].sort((a, b) => a - b);
  // The time of this change, so an unmark reaches the account and other devices
  // (and an older copy that still has the verse cannot bring it back).
  const marks = readJSON<Record<string, Mark>>(PROGRESS_KEYS.marks, {}, isRecord);
  marks[`${surahId}:${verseId}`] = { on: set.has(verseId), t: Date.now() };
  writeJSON(PROGRESS_KEYS.marks, marks);
  write(p);
  return set;
}

export function surahStudiedCount(surahId: number): number {
  return (read()[surahId] ?? []).length;
}

export function totalStudied(): number {
  const p = read();
  return Object.values(p).reduce((n, v) => n + v.length, 0);
}
