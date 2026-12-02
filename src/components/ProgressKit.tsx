import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  acceptIncoming,
  canonicalUrl,
  downloadBackup,
  moveProgress,
  oldAddressState,
  readIncoming,
  restoreBackup,
  type Incoming,
} from '../lib/address';
import { ago } from '../lib/review';
import { accountsOn, openAuth, useAccount } from '../lib/account';
import { onSavedToast } from '../lib/favorites';
import { PROGRESS_KEYS, hasProgress, lastPlace, onSaveStatus, progressCounts, saveStatus, snapshot, type SaveStatus, type Snapshot } from '../lib/storage';

const counts = (s: Snapshot) => {
  const c = progressCounts(s);
  const parts = [
    c.words && `${c.words.toLocaleString()} word${c.words === 1 ? '' : 's'}`,
    c.roots && `${c.roots.toLocaleString()} root${c.roots === 1 ? '' : 's'}`,
    c.practice && `${c.practice.toLocaleString()} practice card${c.practice === 1 ? '' : 's'}`,
    c.verses && `${c.verses.toLocaleString()} verse${c.verses === 1 ? '' : 's'} studied`,
    c.saved && `${c.saved.toLocaleString()} saved`,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'no cards yet';
};

/* ------------------------------ older address ----------------------------- */

/**
 * On the vercel.app or GitHub Pages address: go to tibyan-quran.org, or, when this
 * address holds progress, offer to move it there first.
 */
export function AddressGate() {
  const [state] = useState(oldAddressState);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (state === 'redirect') location.replace(canonicalUrl());
  }, [state]);
  if (state !== 'offer') return null;
  const snap = snapshot();
  const move = () => {
    setMoving(true);
    moveProgress().catch(() => setMoving(false));
  };
  return (
    <div role="region" aria-label="Tibyān has moved" className="card mb-6 flex flex-col gap-3 border-accent/40 px-5 py-4">
      <p className="font-display text-[1.05rem] font-semibold">Tibyān now lives at tibyan-quran.org</p>
      <p className="text-[0.9rem] leading-relaxed text-muted">
        This address keeps its own copy of your progress ({counts(snap)}), separate from tibyan-quran.org. Move it
        there once; anything you already have at tibyan-quran.org is kept, and nothing is lowered.
      </p>
      <div className="flex flex-wrap gap-2">
        <button onClick={move} disabled={moving} className="btn btn-primary">
          {moving ? 'Moving…' : 'Move my progress there'}
        </button>
        <button onClick={downloadBackup} className="btn btn-secondary">
          Download a backup
        </button>
      </div>
    </div>
  );
}

/** tibyan-quran.org/#/move-in: progress arriving from an older address, merged once the learner confirms. */
export function MoveIn() {
  const [incoming, setIncoming] = useState<Incoming | null | undefined>(undefined);
  const [merged, setMerged] = useState<Snapshot | null>(null);
  useEffect(() => {
    readIncoming().then(setIncoming, () => setIncoming(null));
  }, []);
  const accept = () => incoming && setMerged(acceptIncoming(incoming));
  return (
    <div className="card mx-auto flex max-w-lg flex-col gap-3 px-5 py-6" role="status">
      {incoming === undefined ? (
        <p className="text-[0.95rem] text-muted">Reading your progress…</p>
      ) : incoming === null ? (
        <>
          <p className="text-[0.95rem] text-muted">No progress arrived with this link, so nothing was changed.</p>
          <Link to="/" replace className="btn btn-secondary self-start">
            Home
          </Link>
        </>
      ) : merged ? (
        <>
          <p className="font-display text-[1.1rem] font-semibold">Your progress is here</p>
          <p className="text-[0.9rem] leading-relaxed text-muted">
            Brought in from {incoming.from} and merged with what was already here: {counts(merged)}.
          </p>
          <Link to="/learn" replace className="btn btn-primary self-start">
            Continue learning →
          </Link>
        </>
      ) : (
        <>
          <p className="font-display text-[1.1rem] font-semibold">Bring in your progress?</p>
          <p className="text-[0.9rem] leading-relaxed text-muted">
            From {incoming.from}: {counts(incoming.snapshot)}. It is merged with anything already here; nothing is lowered or
            lost.
          </p>
          <div className="flex flex-wrap gap-2">
            <button onClick={accept} className="btn btn-primary">
              Bring it in
            </button>
            {incoming.back && (
              <a href={incoming.back} className="btn btn-ghost">
                Not now
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------- save notice ------------------------------ */

/**
 * "Progress saved" shows briefly after a save (at most every 30 s, so tests are
 * not interrupted); a failed save shows until the next one works.
 */
export function SaveNotice() {
  const [s, setS] = useState<SaveStatus>(saveStatus);
  const [show, setShow] = useState(false);
  // A save or removal in Saved: said at once, every time, in place of "Progress saved".
  const [fav, setFav] = useState<{ msg: string; n: number } | null>(null);
  const lastShown = useRef(0);
  useEffect(() => onSavedToast((msg, n) => setFav({ msg, n })), []);
  useEffect(() => {
    if (!fav) return;
    const t = setTimeout(() => setFav(null), 1600);
    return () => clearTimeout(t);
  }, [fav]);
  useEffect(
    () =>
      onSaveStatus((n, key) => {
        setS(n);
        if (!n.ok) return setShow(true);
        // Opening a lesson saves where you are, quietly; the pill is for what you learn.
        // Saved items have their own line; a verse mark is written with its studied list.
        if (key === PROGRESS_KEYS.last || key === PROGRESS_KEYS.favorites || key === PROGRESS_KEYS.marks) return;
        if (Date.now() - lastShown.current > 30_000) {
          lastShown.current = Date.now();
          setShow(true);
        }
      }),
    [],
  );
  useEffect(() => {
    if (!show || !s.ok) return;
    const t = setTimeout(() => setShow(false), 1800);
    return () => clearTimeout(t);
  }, [show, s]);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-30 flex justify-center px-4"
      style={{ top: 'calc(4.25rem + env(safe-area-inset-top, 0px))' }}
    >
      {fav && s.ok ? (
        <span
          key={fav.n}
          className="save-pill flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2 text-[0.8rem] shadow-sm"
          style={{ color: 'rgb(var(--muted))' }}
        >
          <Check /> {fav.msg}
        </span>
      ) : show && (
        <span
          className="save-pill flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2 text-[0.8rem] shadow-sm"
          style={{ color: s.ok ? 'rgb(var(--muted))' : 'var(--role-negation)' }}
        >
          {s.ok ? (
            <>
              <Check /> Progress saved
            </>
          ) : (
            <>Not saved on this device: storage is full or blocked (private browsing?)</>
          )}
        </span>
      )}
    </div>
  );
}

function Check() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="rgb(var(--emerald))" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="m3.5 8.5 3 3 6-7" />
    </svg>
  );
}

/* ------------------------------ continue card ----------------------------- */

/** Home: where the learner left off, that progress is saved, and backup / restore. */
export function ContinueCard() {
  const [snap, setSnap] = useState(snapshot);
  const [note, setNote] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const last = lastPlace();
  const account = useAccount();
  if (!hasProgress(snap) && !last && !accountsOn) return null;
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const merged = await restoreBackup(f);
    setNote(merged ? `Restored and merged: ${counts(merged)}.` : 'That file is not a Tibyān backup, so nothing was changed.');
    if (merged) setSnap(merged);
  };
  return (
    <section aria-label="Your progress" className="card flex flex-col gap-3 px-5 py-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="font-display text-[1.05rem] font-semibold">Continue where you left off</span>
        <span className="flex shrink-0 items-center gap-1.5 text-[0.75rem] text-muted">
          <Check /> Progress saved
        </span>
      </div>
      {last && (
        <Link to={last.path} className="card-link group flex items-center gap-3 rounded-xl border border-line px-4 py-3">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium">{last.label}</span>
            <span className="text-[0.78rem] text-muted">{ago(last.at)}</span>
          </span>
          <span className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5">→</span>
        </Link>
      )}
      <p className="text-[0.82rem] leading-relaxed text-muted">
        Saved in this browser: {counts(snap)}.
        {account.email ? ' Your account keeps a copy for your other devices.' : ' It stays on this device and browser only.'}
      </p>
      {accountsOn && !account.email && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.82rem] text-muted">
          Keep it on every device:
          <button type="button" onClick={() => openAuth('signin')} className="tap-y font-medium text-accent hover:text-ink">
            Sign in or create an account
          </button>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button onClick={downloadBackup} className="btn btn-sm btn-secondary">
          Download a backup
        </button>
        <button onClick={() => file.current?.click()} className="btn btn-sm btn-ghost">
          Restore a backup
        </button>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
      {note && (
        <p role="status" className="text-[0.82rem] text-muted">
          {note}
        </p>
      )}
    </section>
  );
}
