import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  MIN_PASSWORD,
  accountsOn,
  googleOn,
  openAuth,
  sendPasswordReset,
  setNewPassword,
  signIn,
  signInWithGoogle,
  signUp,
  useAuthModal,
  verifyResetCode,
  type AuthMode,
} from '../lib/account';

const TITLE: Record<AuthMode, string> = {
  signin: 'Sign in',
  signup: 'Create your account',
  forgot: 'Reset your password',
  'new-password': 'Choose a new password',
};
const LEAD: Record<AuthMode, string> = {
  signin: 'Your progress and saved verses, on every device.',
  signup: 'What you have learned in this browser is added to your new account.',
  forgot: 'We will email you a link and a 6-digit code to set a new password.',
  'new-password': `At least ${MIN_PASSWORD} characters.`,
};

function Spinner() {
  return <span aria-hidden className="auth-spinner h-4 w-4 rounded-full border-2 border-current border-r-transparent" />;
}

function Field({
  label,
  type = 'text',
  value,
  onChange,
  autoComplete,
  inputMode,
  autoFocus,
  hint,
  trailing,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  inputMode?: 'email' | 'numeric';
  autoFocus?: boolean;
  hint?: string;
  trailing?: ReactNode;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-[0.8rem] font-medium text-ink/80">{label}</span>
      <span className="relative flex">
        <input
          id={id}
          type={type}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          inputMode={inputMode}
          autoFocus={autoFocus}
          autoCapitalize="none"
          spellCheck={false}
          className={`field w-full px-3.5 py-2.5 text-[0.95rem] ${trailing ? 'pr-16' : ''}`}
        />
        {trailing && <span className="absolute inset-y-0 right-1 flex items-center">{trailing}</span>}
      </span>
      {hint && <span className="text-[0.75rem] text-muted">{hint}</span>}
    </label>
  );
}

function PasswordField(props: { label: string; value: string; onChange: (v: string) => void; autoComplete: string; autoFocus?: boolean; hint?: string }) {
  const [show, setShow] = useState(false);
  return (
    <Field
      {...props}
      type={show ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-pressed={show}
          aria-label={show ? 'Hide password' : 'Show password'}
          className="tap rounded-lg px-2.5 text-[0.75rem] font-medium text-muted hover:text-ink"
        >
          {show ? 'Hide' : 'Show'}
        </button>
      }
    />
  );
}

/**
 * The sign-in window: a centred modal over a dimmed page. Email and password
 * sign in, create an account, forgot password (link or code), new password.
 * Escape or the backdrop closes it; focus starts in the first field.
 */
export function AuthModal() {
  const mode = useAuthModal();
  if (!accountsOn || !mode) return null;
  return createPortal(<Dialog key={mode} mode={mode} />, document.body);
}

function Dialog({ mode }: { mode: AuthMode }) {
  const [email, setEmail] = useState(() => sessionStorageGet('tibyan.auth.email'));
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = () => openAuth(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && close();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const back = document.activeElement as HTMLElement | null;
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      back?.focus?.();
    };
  }, [busy]);
  useEffect(() => sessionStorageSet('tibyan.auth.email', email), [email]);

  const run = async (f: () => Promise<void>, success?: string) => {
    setBusy(true);
    setError(null);
    try {
      await f();
      if (success) {
        setDone(success);
        window.setTimeout(close, 1100);
      }
    } catch (e) {
      setError((e as Error)?.message || 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const em = email.trim();
    if (mode === 'signin') void run(() => signIn(em, password), 'Signed in');
    else if (mode === 'signup') void run(() => signUp(em, password), 'Account created');
    else if (mode === 'new-password') void run(() => setNewPassword(password), 'Password saved');
    else if (!sent) void run(async () => {
      await sendPasswordReset(em);
      setSent(true);
    });
    else void run(async () => {
      await verifyResetCode(em, code);
      openAuth('new-password');
    });
  };

  const action =
    mode === 'signin'
      ? ['Sign in', 'Signing in…']
      : mode === 'signup'
        ? ['Create account', 'Creating…']
        : mode === 'new-password'
          ? ['Save password', 'Saving…']
          : sent
            ? ['Continue', 'Checking…']
            : ['Email me a reset link', 'Sending…'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto px-4 py-6" role="presentation">
      <div aria-hidden className="auth-backdrop fixed inset-0 bg-black/55 backdrop-blur-[3px]" onClick={() => !busy && close()} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="auth-panel card-raised relative w-full max-w-[24rem] rounded-[22px] border border-line px-6 pb-6 pt-7 sm:px-7"
      >
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="tap absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>

        <div className="mb-5 flex flex-col items-center gap-2 text-center">
          <span className="ar-title text-[1.9rem] leading-none text-accent">تِبيان</span>
          <h2 id={titleId} className="font-display text-[1.45rem] font-semibold tracking-tight">
            {TITLE[mode]}
          </h2>
          <p className="max-w-[18rem] text-[0.85rem] leading-relaxed text-muted">
            {mode === 'forgot' && sent ? `Sent to ${email.trim()}. Open the link on this device, or type the 6-digit code from the email.` : LEAD[mode]}
          </p>
        </div>

        {done ? (
          <p role="status" className="flex items-center justify-center gap-2 py-6 text-[0.95rem] font-medium text-emerald">
            <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
            {done}
          </p>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate={false}>
            {mode !== 'new-password' && !(mode === 'forgot' && sent) && (
              <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" inputMode="email" autoFocus />
            )}
            {(mode === 'signin' || mode === 'signup' || mode === 'new-password') && (
              <PasswordField
                label={mode === 'new-password' ? 'New password' : 'Password'}
                value={password}
                onChange={setPassword}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                autoFocus={mode === 'new-password'}
                hint={mode === 'signin' ? undefined : `At least ${MIN_PASSWORD} characters.`}
              />
            )}
            {mode === 'forgot' && sent && (
              <Field label="6-digit code" value={code} onChange={setCode} autoComplete="one-time-code" inputMode="numeric" autoFocus />
            )}

            {mode === 'signin' && (
              <button type="button" onClick={() => openAuth('forgot')} className="tap -mt-2 self-end text-[0.8rem] font-medium text-accent hover:text-ink">
                Forgot password?
              </button>
            )}

            {error && (
              <p role="alert" className="rounded-xl border px-3.5 py-2.5 text-[0.82rem] leading-relaxed" style={{ color: 'var(--role-negation)', borderColor: 'color-mix(in srgb, var(--role-negation) 35%, transparent)' }}>
                {error}
              </p>
            )}

            <button className="btn btn-primary w-full justify-center" disabled={busy} aria-busy={busy}>
              {busy && <Spinner />}
              {busy ? action[1] : action[0]}
            </button>

            {googleOn && (mode === 'signin' || mode === 'signup') && (
              <button type="button" className="btn btn-secondary w-full justify-center" onClick={() => run(signInWithGoogle)} disabled={busy}>
                Continue with Google
              </button>
            )}
          </form>
        )}

        {!done && (
          <p className="mt-5 border-t border-line/70 pt-4 text-center text-[0.85rem] text-muted">
            {mode === 'signin' ? (
              <>
                New here?{' '}
                <button type="button" onClick={() => openAuth('signup')} className="tap-y font-medium text-accent hover:text-ink">
                  Create an account
                </button>
              </>
            ) : mode === 'new-password' ? (
              <>You are signed in; this sets the password you will use from now on.</>
            ) : (
              <>
                {mode === 'signup' ? 'Already have an account?' : 'Remembered it?'}{' '}
                <button type="button" onClick={() => openAuth('signin')} className="tap-y font-medium text-accent hover:text-ink">
                  Sign in
                </button>
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

/* The email typed in one mode carries over to the next (sign in → forgot password). */
function sessionStorageGet(k: string): string {
  try {
    return sessionStorage.getItem(k) ?? '';
  } catch {
    return '';
  }
}
function sessionStorageSet(k: string, v: string) {
  try {
    sessionStorage.setItem(k, v);
  } catch {
    /* not kept */
  }
}
