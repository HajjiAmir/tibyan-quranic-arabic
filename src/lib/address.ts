// One address for the app (fixes brief, 2026-12-01).
//
// Browsers keep stored progress per address (origin). Tibyān has been served at
// three: tibyan-quran.org, the vercel.app address and the old GitHub Pages one,
// so progress made at one was missing at the others. Now:
// - an older address with no progress on it sends the visitor straight on to
//   tibyan-quran.org;
// - an older address that holds progress offers to move it first. It goes to
//   tibyan-quran.org/#/move-in carrying the progress, compressed, after the `#`
//   (the part of an address a browser never sends to any server). There the
//   learner sees what arrived and confirms; it is checked, merged (nothing
//   already there is lowered) and the address is cleaned at once.
// It works in one tab, so no pop-up or cross-tab messaging is needed.

import { getRaw, hasProgress, mergeIntoLocal, parseSnapshot, progressCounts, setRaw, snapshot, type Snapshot } from './storage';

const DEV = import.meta.env.DEV;
/** In development, localhost stands for the real address and old.localhost for an older one. */
export const CANONICAL = DEV ? `http://localhost:${location.port}` : 'https://tibyan-quran.org';
const OLD = DEV
  ? [`http://old.localhost:${location.port}`]
  : ['https://tibyan-quranic-arabic.vercel.app', 'https://hajjiamir.github.io'];
const OLD_HOME: Record<string, string> = DEV
  ? {}
  : { 'https://hajjiamir.github.io': 'https://hajjiamir.github.io/tibyan-quranic-arabic/' };

export const isCanonical = () => location.origin === CANONICAL;
export const isOldAddress = () => OLD.includes(location.origin);

const MOVED_KEY = 'tibyan.moved.v1';
const MOVE_ROUTE = '/move-in';

/** The same page at tibyan-quran.org. */
export const canonicalUrl = () => `${CANONICAL}/${location.hash || ''}`;

/** What an older address should do on load. */
export function oldAddressState(): 'redirect' | 'offer' | 'none' {
  if (!isOldAddress()) return 'none';
  const snap = snapshot();
  if (!hasProgress(snap)) return 'redirect';
  // Sent back after a failed move: stay and offer again.
  if (location.hash.includes('keep=1')) return 'offer';
  // Already moved, and nothing learned here since: just go.
  return getRaw(MOVED_KEY) === JSON.stringify(progressCounts(snap)) ? 'redirect' : 'offer';
}

/* base64url of gzip, so a large store stays short. */
async function pack(v: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(v));
  let out = bytes;
  if (typeof CompressionStream !== 'undefined') {
    out = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  }
  let bin = '';
  for (let i = 0; i < out.length; i++) bin += String.fromCharCode(out[i]);
  return (typeof CompressionStream !== 'undefined' ? 'z' : 'j') + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function unpack(s: string): Promise<unknown> {
  const kind = s[0];
  const bin = atob(s.slice(1).replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const text =
    kind === 'z'
      ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
      : new TextDecoder().decode(bytes);
  return JSON.parse(text);
}

/** On an older address: go to tibyan-quran.org carrying this browser's progress. */
export async function moveProgress() {
  const snap = snapshot();
  const d = await pack(snap);
  setRaw(MOVED_KEY, JSON.stringify(progressCounts(snap)));
  location.href = `${CANONICAL}/#${MOVE_ROUTE}?from=${encodeURIComponent(location.origin)}&d=${d}`;
}

export interface Incoming {
  from: string;
  snapshot: Snapshot;
  /** Where to send the learner back to if they decline or it fails. */
  back: string | null;
}

/**
 * On tibyan-quran.org/#/move-in: read the progress that arrived, and clean it out
 * of the address straight away. null when nothing usable arrived.
 */
let incoming: Promise<Incoming | null> | null = null;
export function readIncoming(): Promise<Incoming | null> {
  // Once per page load: reading it also cleans it out of the address.
  return (incoming ??= readIncomingOnce());
}
async function readIncomingOnce(): Promise<Incoming | null> {
  if (!isCanonical()) return null;
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const from = q.get('from') ?? '';
  const d = q.get('d');
  history.replaceState(null, '', `${location.pathname}#${MOVE_ROUTE}`);
  if (!d || !OLD.includes(from)) return null;
  try {
    const s = parseSnapshot(await unpack(d));
    return s ? { from: new URL(from).host, snapshot: s, back: `${OLD_HOME[from] ?? `${from}/`}#/?keep=1` } : null;
  } catch {
    return null;
  }
}

export const acceptIncoming = (i: Incoming) => mergeIntoLocal(i.snapshot);

/* ----------------------------- backup file ------------------------------- */

export function downloadBackup() {
  const snap = snapshot();
  const blob = new Blob([JSON.stringify({ app: 'tibyan', ...snap })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `tibyan-progress-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Merge a backup file into this browser's progress; null when the file is not a Tibyān backup. */
export async function restoreBackup(file: File): Promise<Snapshot | null> {
  if (file.size > 5_000_000) return null;
  try {
    const v = JSON.parse(await file.text());
    if (v?.app !== 'tibyan') return null;
    const s = parseSnapshot(v);
    return s ? mergeIntoLocal(s) : null;
  } catch {
    return null;
  }
}
