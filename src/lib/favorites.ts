// Saved surahs and verses ("Saved"), kept like progress: in this browser at once,
// and in the account when signed in (the account layer syncs them; see account.ts).
// Each entry is a mark { on, t }: removing keeps the entry with on:false and the
// time, so the removal reaches every device and a merge never brings it back.

import { useEffect, useState } from 'react';
import { FAVORITE_ID, PROGRESS_KEYS, isRecord, onProgressWrite, readJSON, writeJSON, type Mark } from './storage';

export type FavoriteId = `surah:${number}` | `verse:${number}:${number}`;
export const surahFav = (s: number): FavoriteId => `surah:${s}`;
export const verseFav = (s: number, v: number): FavoriteId => `verse:${s}:${v}`;

const read = (): Record<string, Mark> => readJSON<Record<string, Mark>>(PROGRESS_KEYS.favorites, {}, isRecord);

export function isSaved(id: FavoriteId): boolean {
  return read()[id]?.on === true;
}

/** Save or remove; returns the new state. */
export function setSaved(id: FavoriteId, on: boolean): boolean {
  if (!FAVORITE_ID.test(id)) return false;
  const all = read();
  all[id] = { on, t: Math.max(Date.now(), (all[id]?.t ?? 0) + 1) };
  writeJSON(PROGRESS_KEYS.favorites, all);
  announce(on ? 'Saved' : 'Removed from Saved');
  return on;
}

export interface SavedItem {
  id: FavoriteId;
  kind: 'surah' | 'verse';
  surah: number;
  verse: number | null;
  at: number;
}

/** Everything saved, most recent first. */
export function savedItems(): SavedItem[] {
  return Object.entries(read())
    .filter(([id, m]) => m.on && FAVORITE_ID.test(id))
    .map(([id, m]) => {
      const [kind, s, v] = id.split(':');
      return { id: id as FavoriteId, kind: kind as SavedItem['kind'], surah: +s, verse: v ? +v : null, at: m.t };
    })
    .sort((a, b) => b.at - a.at);
}

/** Re-render when favorites change (here, or from the account). */
export function useFavorites(): number {
  const [n, setN] = useState(0);
  useEffect(() => onProgressWrite((key) => key === PROGRESS_KEYS.favorites && setN((x) => x + 1)), []);
  return n;
}

/* A quiet confirmation: one short line, read out by screen readers too. */
const toastSubs = new Set<(msg: string, n: number) => void>();
let toastN = 0;
function announce(msg: string) {
  toastN += 1;
  toastSubs.forEach((f) => f(msg, toastN));
}
export function onSavedToast(f: (msg: string, n: number) => void) {
  toastSubs.add(f);
  return () => void toastSubs.delete(f);
}
