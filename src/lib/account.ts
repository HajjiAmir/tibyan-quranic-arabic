// Account save (fixes brief, layer two). Live since 2026-12-02 (Supabase project
// empeklyzvrpymygiymrb). On only when all three are set in Vercel (Production):
//   VITE_ACCOUNTS=on
//   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
//   VITE_SUPABASE_ANON_KEY=<the project's anon / publishable key>
// The anon key is public by design: every table is protected by row-level
// security (supabase/migrations). The service-role key is never used here.
//
// Sign in with email and password (no email round-trip; confirmation is off in
// Supabase, so a new account is ready at once). A forgotten password is reset by
// email: a link, or the 6-digit code in the same email. Google once
// VITE_AUTH_GOOGLE=on. Saved surahs and verses (favorites.ts) sync the same way.
// On sign-in this browser's progress is merged into the account (merge_progress:
// nothing is lowered, and running it twice changes nothing); from then on the
// account is the source of truth. Every save still lands in the browser first,
// and changes are written to the account a moment later (put_progress). A write
// that fails stays pending and is retried: on the next change, when the browser
// is back online, when the tab is shown again, and every 30 s.
//
// The Supabase client is loaded only when accounts are on, so the app is
// unchanged for everyone until then.

import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { getRaw, onProgressWrite, removeRaw, restore, setRaw, snapshot, parseSnapshot, type Snapshot } from './storage';
import { changedFavorites, changedRows, rowsToFavorites, rowsToSnapshot, snapshotToRows, type FavoriteRow, type Row } from './sync';

const env = import.meta.env;
const URL_ = env.VITE_SUPABASE_URL as string | undefined;
const ANON = env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const accountsOn = env.VITE_ACCOUNTS === 'on' && !!URL_ && !!ANON;
/** Google sign-in shows only once the provider is set up in Supabase (VITE_AUTH_GOOGLE=on). */
export const googleOn = accountsOn && env.VITE_AUTH_GOOGLE === 'on';

/** Where sign-in links return to: this site's home (add it to Supabase's redirect URLs). */
const redirectTo = () => `${location.origin}/`;

const SYNCED_KEY = 'tibyan.synced.v1'; // { user, snapshot } as last confirmed by the account

export type SyncState = 'off' | 'signed-out' | 'syncing' | 'saved' | 'pending' | 'error';
export interface AccountState {
  state: SyncState;
  email: string | null;
  isPremium: boolean;
  /** Last time the account confirmed a save (epoch ms). */
  at: number;
  message: string | null;
  /** Signed in from a password-reset email: a new password is still to be chosen. */
  recovery: boolean;
}

let st: AccountState = { state: accountsOn ? 'signed-out' : 'off', email: null, isPremium: false, at: 0, message: null, recovery: false };
const subs = new Set<(s: AccountState) => void>();
function put(p: Partial<AccountState>) {
  st = { ...st, ...p };
  subs.forEach((f) => f(st));
}
export function useAccount(): AccountState {
  const [s, setS] = useState(st);
  useEffect(() => {
    subs.add(setS);
    setS(st);
    return () => void subs.delete(setS);
  }, []);
  return s;
}

let client: SupabaseClient | null = null;
let userId: string | null = null;
async function sb(): Promise<SupabaseClient> {
  if (client) return client;
  const { createClient } = await import('@supabase/supabase-js');
  client = createClient(URL_!, ANON!, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

/* --------------------------------- sign-in -------------------------------- */

/** Plain-English messages for what Supabase Auth answers. */
function explain(e: { message?: string; code?: string } | null): Error {
  const m = (e?.message ?? '').toLowerCase();
  const code = e?.code ?? '';
  if (code === 'invalid_credentials' || m.includes('invalid login')) return new Error('That email and password do not match. Check both, or reset the password.');
  if (code === 'user_already_exists' || m.includes('already registered')) return new Error('There is already an account for this email. Sign in instead.');
  if (code === 'weak_password' || m.includes('password should be')) return new Error('Choose a password of at least 8 characters.');
  if (code === 'over_email_send_rate_limit' || m.includes('rate limit')) return new Error('Too many emails just now. Wait a few minutes and try again.');
  if (code === 'otp_expired' || m.includes('expired') || m.includes('invalid otp')) return new Error('That code is wrong or has expired. Ask for a new email.');
  if (code === 'same_password') return new Error('That is already your password. Choose a different one.');
  if (m.includes('fetch') || m.includes('network')) return new Error('Could not reach the server. Check your connection and try again.');
  return new Error(e?.message || 'That did not work. Try again.');
}

export const MIN_PASSWORD = 8;

export async function signIn(email: string, password: string) {
  const { error } = await (await sb()).auth.signInWithPassword({ email, password });
  if (error) throw explain(error);
}
/** Create an account. Email confirmation is off, so it is signed in at once. */
export async function signUp(email: string, password: string) {
  if (password.length < MIN_PASSWORD) throw explain({ code: 'weak_password' });
  const { data, error } = await (await sb()).auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
  if (error) throw explain(error);
  // With confirmation off, an address that already has an account comes back with no session.
  if (!data.session) throw explain({ code: 'user_already_exists' });
}
/** Forgot password: an email with a reset link and a 6-digit code. */
export async function sendPasswordReset(email: string) {
  const { error } = await (await sb()).auth.resetPasswordForEmail(email, { redirectTo: redirectTo() });
  if (error) throw explain(error);
}
/** The code from the reset email: signs in for the reset (works when the link opens in another browser). */
export async function verifyResetCode(email: string, code: string) {
  const { error } = await (await sb()).auth.verifyOtp({ email, token: code.trim(), type: 'recovery' });
  if (error) throw explain(error);
  put({ recovery: true });
}
export async function setNewPassword(password: string) {
  if (password.length < MIN_PASSWORD) throw explain({ code: 'weak_password' });
  const { error } = await (await sb()).auth.updateUser({ password });
  if (error) throw explain(error);
  put({ recovery: false });
}
export async function signInWithGoogle() {
  const { error } = await (await sb()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo() } });
  if (error) throw explain(error);
}
/** Sign out. The progress stays in this browser. */
export async function signOut() {
  await (await sb()).auth.signOut();
}

/* The sign-in window: opened from the header (or anywhere) with a mode. */
export type AuthMode = 'signin' | 'signup' | 'forgot' | 'new-password';
const modalSubs = new Set<(m: AuthMode | null) => void>();
let modal: AuthMode | null = null;
export function openAuth(m: AuthMode | null) {
  modal = m;
  modalSubs.forEach((f) => f(m));
}
export function useAuthModal(): AuthMode | null {
  const [m, setM] = useState(modal);
  useEffect(() => {
    modalSubs.add(setM);
    setM(modal);
    return () => void modalSubs.delete(setM);
  }, []);
  return m;
}

/* ---------------------------------- sync ---------------------------------- */

function lastSynced(user: string): Snapshot | null {
  try {
    const v = JSON.parse(getRaw(SYNCED_KEY) ?? 'null');
    return v?.user === user ? parseSnapshot(v.snapshot) : null;
  } catch {
    return null;
  }
}
const remember = (user: string, s: Snapshot) => setRaw(SYNCED_KEY, JSON.stringify({ user, snapshot: s }));

async function fetchAll(c: SupabaseClient): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await c
      .from('progress')
      .select('item_type,item_id,box,due_at,review_count,right_count,missed_count,secure,data,updated_at')
      .order('item_type')
      .order('item_id')
      .range(from, from + 999);
    if (error) throw error;
    out.push(...(data as Row[]));
    if (!data || data.length < 1000) return out;
  }
}

async function fetchFavorites(c: SupabaseClient): Promise<FavoriteRow[]> {
  const out: FavoriteRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await c.from('favorites').select('kind,ref,removed,updated_at').order('kind').order('ref').range(from, from + 999);
    if (error) throw error;
    out.push(...(data as FavoriteRow[]));
    if (!data || data.length < 1000) return out;
  }
}

async function send(c: SupabaseClient, fn: 'merge_progress' | 'put_progress' | 'put_favorites', rows: (Row | FavoriteRow)[]) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await c.rpc(fn, { items: rows.slice(i, i + 500) });
    if (error) throw error;
  }
}

const sameProgress = (a: Snapshot, b: Snapshot) => JSON.stringify({ ...a, at: 0 }) === JSON.stringify({ ...b, at: 0 });

let applying = false;
let running: Promise<void> | null = null;
let again = false;

/** Bring this browser and the account together. Safe to call any time; runs one at a time. */
export function sync(): Promise<void> {
  if (!userId) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    const user = userId!;
    put({ state: 'syncing', message: null });
    try {
      const c = await sb();
      const before = lastSynced(user);
      const sent = snapshot();
      if (!before) {
        // First sync of this account on this browser: merge, never lowering anything.
        await send(c, 'merge_progress', snapshotToRows(sent));
      } else {
        const rows = changedRows(sent, before);
        if (rows.length) await send(c, 'put_progress', rows);
      }
      // Saved items: the newest change wins on both sides (a removal included), so
      // the same call merges on the first sync and saves changes after it.
      const favs = changedFavorites(sent.favorites, before?.favorites ?? null);
      if (favs.length) await send(c, 'put_favorites', favs);
      const server = rowsToSnapshot(await fetchAll(c));
      server.favorites = rowsToFavorites(await fetchFavorites(c));
      if (!sameProgress(snapshot(), sent)) {
        // Something was saved here while this ran: send that first, then take the account's copy.
        again = true;
        return;
      }
      // The account is the source of truth from here on.
      applying = true;
      try {
        restore(server);
      } finally {
        applying = false;
      }
      remember(user, server);
      put({ state: 'saved', at: Date.now() });
    } catch (e) {
      put({ state: navigator.onLine === false ? 'pending' : 'error', message: (e as Error)?.message ?? null });
    } finally {
      running = null;
      if (again) {
        again = false;
        void sync();
      }
    }
  })();
  return running;
}

let debounce = 0;
function schedule() {
  if (applying || !userId) return;
  put({ state: 'pending' });
  clearTimeout(debounce);
  debounce = window.setTimeout(() => void sync(), 1500);
}

/** Start accounts (from main.tsx). Does nothing unless accounts are switched on. */
export async function startAccounts() {
  if (!accountsOn) return;
  const c = await sb();
  const onSession = async (s: Session | null) => {
    const was = userId;
    userId = s?.user.id ?? null;
    if (!userId) {
      put({ state: 'signed-out', email: null, isPremium: false, recovery: false });
      return;
    }
    put({ email: s!.user.email ?? null });
    if (was !== userId) {
      const { data } = await c.from('profiles').select('is_premium').eq('id', userId).maybeSingle();
      put({ isPremium: !!data?.is_premium });
      void sync();
    }
  };
  const { data } = await c.auth.getSession();
  // A sign-in link leaves ?code= on the address; tidy it once it has been used.
  if (location.search.includes('code=')) history.replaceState(null, '', `${location.pathname}${location.hash}`);
  await onSession(data.session);
  c.auth.onAuthStateChange((e, s) => {
    // The reset link signs in for the reset: ask for the new password at once.
    if (e === 'PASSWORD_RECOVERY') {
      put({ recovery: true });
      openAuth('new-password');
    }
    void onSession(s);
  });
  onProgressWrite(schedule);
  window.addEventListener('online', () => void sync());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void sync());
  setInterval(() => (st.state === 'pending' || st.state === 'error') && void sync(), 30_000);
}

/** For signing out on a shared device: also clear this browser's copy (the account keeps it). */
export function forgetThisBrowser() {
  removeRaw(SYNCED_KEY);
}
