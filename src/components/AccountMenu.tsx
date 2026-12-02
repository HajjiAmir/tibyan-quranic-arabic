import { useEffect, useRef, useState } from 'react';
import { accountsOn, openAuth, signOut, sync, useAccount } from '../lib/account';
import { ago } from '../lib/review';

/**
 * The header's account control. Signed out: "Sign in". Signed in: a round
 * initial that opens a small menu with the email, the sync state and Sign out.
 */
export function AccountMenu() {
  const a = useAccount();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!accountsOn) return null;

  if (!a.email)
    return (
      <button type="button" onClick={() => openAuth('signin')} className="btn btn-sm btn-pill btn-primary font-medium">
        Sign in
      </button>
    );

  const status =
    a.state === 'saved'
      ? { dot: 'bg-emerald', text: 'Progress synced', sub: ago(a.at) === 'today' ? 'just now' : ago(a.at) }
      : a.state === 'syncing'
        ? { dot: 'bg-accent', text: 'Syncing…', sub: '' }
        : a.state === 'pending'
          ? { dot: 'bg-accent', text: 'Saved here', sub: 'syncs when online' }
          : { dot: 'bg-[var(--role-negation)]', text: 'Saved here', sub: 'sync will retry' };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${a.email}`}
        className="btn btn-pill btn-secondary relative h-11 w-11 justify-center !px-0 font-display text-[0.95rem] font-semibold text-accent"
      >
        {a.email.slice(0, 1).toUpperCase()}
        <span aria-hidden className={`absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full ring-2 ring-[rgb(var(--paper))] ${status.dot}`} />
      </button>
      {open && (
        <div role="menu" className="account-menu card-raised absolute right-0 top-[calc(100%+0.5rem)] z-40 w-[16.5rem] rounded-2xl border border-line p-2">
          <div className="px-3 pb-2.5 pt-2">
            <p className="text-[0.7rem] font-medium uppercase tracking-[0.14em] text-muted">Signed in as</p>
            <p className="truncate text-[0.9rem] font-medium" title={a.email}>
              {a.email}
            </p>
          </div>
          <div role="status" className="mx-1 flex items-center gap-2 rounded-xl bg-surface-2/60 px-3 py-2.5 text-[0.82rem]">
            <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${status.dot}`} />
            <span className="font-medium">{status.text}</span>
            {status.sub && <span className="text-muted">· {status.sub}</span>}
          </div>
          {(a.state === 'error' || a.state === 'pending') && (
            <button role="menuitem" type="button" onClick={() => void sync()} className="tap-y mt-1 w-full rounded-xl px-3 py-2 text-left text-[0.85rem] hover:bg-surface-2/70">
              Sync now
            </button>
          )}
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setOpen(false);
              void signOut();
            }}
            className="tap-y mt-1 w-full rounded-xl px-3 py-2 text-left text-[0.85rem] text-muted hover:bg-surface-2/70 hover:text-ink"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
