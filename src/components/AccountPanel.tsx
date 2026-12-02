import { useState } from 'react';
import { accountsOn, googleOn, signInWithEmail, signInWithGoogle, signOut, sync, useAccount, verifyEmailCode } from '../lib/account';
import { ago } from '../lib/review';

/**
 * Save progress to an account (shown only when accounts are switched on).
 * Signed out: email link / code, or Google. Signed in: who, and whether it is saved.
 */
export function AccountPanel() {
  const a = useAccount();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!accountsOn) return null;

  const run = async (f: () => Promise<void>, ok?: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await f();
      if (ok) setMsg(ok);
    } catch (e) {
      setMsg((e as Error)?.message || 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (a.email) {
    const line =
      a.state === 'saved'
        ? `Saved to your account ${ago(a.at) === 'today' ? 'just now' : ago(a.at)}`
        : a.state === 'syncing'
          ? 'Saving to your account…'
          : a.state === 'pending'
            ? 'Saved here; will save to your account when online'
            : a.state === 'error'
              ? 'Saved here; the account save will retry'
              : '';
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-line px-4 py-3">
        <p className="text-[0.85rem]">
          Signed in as <span className="font-medium">{a.email}</span>
        </p>
        <p role="status" className="text-[0.8rem] text-muted">
          {line}
        </p>
        <div className="flex flex-wrap gap-2">
          {(a.state === 'error' || a.state === 'pending') && (
            <button className="btn btn-sm btn-secondary" onClick={() => void sync()}>
              Save now
            </button>
          )}
          <button className="btn btn-sm btn-ghost" onClick={() => run(signOut)} disabled={busy}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line px-4 py-3">
      <p className="text-[0.85rem] leading-relaxed">
        <span className="font-medium">Keep your progress on every device.</span>{' '}
        <span className="text-muted">Sign in and what you have learned here is added to your account.</span>
      </p>
      {!sent ? (
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await signInWithEmail(email.trim());
              setSent(true);
            });
          }}
        >
          <label className="sr-only" htmlFor="acct-email">
            Email
          </label>
          <input
            id="acct-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="field w-full px-3 py-2 text-sm"
          />
          <button className="btn btn-primary shrink-0" disabled={busy}>
            Email me a sign-in link
          </button>
        </form>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => verifyEmailCode(email.trim(), code));
          }}
        >
          <p className="text-[0.82rem] text-muted">
            Sent to {email}. Open the link in this browser, or type the 6-digit code from the email here.
          </p>
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="acct-code">
              Code
            </label>
            <input
              id="acct-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6,10}"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="field w-32 px-3 py-2 text-sm tracking-widest"
            />
            <button className="btn btn-secondary" disabled={busy || code.trim().length < 6}>
              Sign in
            </button>
          </div>
        </form>
      )}
      {googleOn && (
        <button className="btn btn-secondary self-start" onClick={() => run(signInWithGoogle)} disabled={busy}>
          Continue with Google
        </button>
      )}
      {msg && (
        <p role="status" className="text-[0.8rem] text-muted">
          {msg}
        </p>
      )}
    </div>
  );
}
