import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useTheme } from './lib/theme';
import Home from './pages/Home';
import Reader from './pages/Reader';
import Practice from './pages/Practice';
import Learn from './pages/Learn';
import LearnStudy from './pages/LearnStudy';
import LearnReview from './pages/LearnReview';
import LearnWord from './pages/LearnWord';
import { RootFamily, RootsIndex } from './pages/LearnRoots';
import Saved from './pages/Saved';
import { BookmarkIcon } from './components/SaveToggle';
import { AccountMenu } from './components/AccountMenu';
import { AuthModal } from './components/AuthModal';
import { TermHost } from './components/Term';
import { AddressGate, MoveIn, SaveNotice } from './components/ProgressKit';
import { AudioUnavailableNote } from './components/Speak';
import { setLastPlace } from './lib/storage';
import { usePhone } from './lib/useMedia';

const TRACK_NAME: Record<string, string> = { words: 'words', attached: 'attached forms', roots: 'roots' };

/** Where a learner is, in words, for "Continue where you left off"; null for pages that are not a lesson. */
function placeOf(path: string): string | null {
  let m = /^\/learn\/study\/(\w+)$/.exec(path);
  if (m) return `Learning new ${TRACK_NAME[m[1]] ?? m[1]}`;
  m = /^\/learn\/review\/(\w+)$/.exec(path);
  if (m) return `Reviewing ${TRACK_NAME[m[1]] ?? m[1]}`;
  m = /^\/surah\/(\d+)\/practice$/.exec(path);
  if (m) return `Practising surah ${m[1]}`;
  m = /^\/surah\/(\d+)$/.exec(path);
  if (m) return `Reading surah ${m[1]}`;
  return null;
}

function ThemeButton() {
  const [theme, cycle] = useTheme();
  const label = theme === 'system' ? 'Auto' : theme === 'light' ? 'Light' : 'Dark';

  return (
    <button
      onClick={cycle}
      className="btn btn-sm btn-pill btn-secondary font-medium text-muted hover:text-ink"
      aria-label={`Theme: ${label}`}
      title={`Theme: ${label}`}
    >
      <ThemeIcon theme={theme} />
      {/* On phones the icon alone keeps the header from crowding the wordmark. */}
      <span className="hidden min-[400px]:inline">{label}</span>
    </button>
  );
}

/**
 * Theme icons: one hairline set, drawn in currentColor so they take the button's
 * muted ink in both themes. Same 24-unit grid, size and stroke for all three.
 */
function ThemeIcon({ theme }: { theme: 'light' | 'dark' | 'system' }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {theme === 'dark' && (
        // a thin crescent, lit from the lower left like the hero moon
        <path d="M19.5 14.6A7.6 7.6 0 0 1 9.4 4.5a7.6 7.6 0 1 0 10.1 10.1Z" />
      )}
      {theme === 'light' && (
        <>
          <circle cx="12" cy="12" r="3.6" />
          <path d="M12 3.5v1.6M12 18.9v1.6M3.5 12h1.6M18.9 12h1.6M6 6l1.1 1.1M16.9 16.9 18 18M6 18l1.1-1.1M16.9 7.1 18 6" />
        </>
      )}
      {theme === 'system' && (
        <>
          <circle cx="12" cy="12" r="7.5" />
          <path d="M12 4.5a7.5 7.5 0 0 0 0 15Z" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}

/**
 * Phones: Saved and the theme share one compact "More" menu, so the header
 * keeps the wordmark, Learn and the account control in full at 320px.
 */
function MoreMenu({ showSaved }: { showSaved: boolean }) {
  const [theme, cycle] = useTheme();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const label = theme === 'system' ? 'Auto' : theme === 'light' ? 'Light' : 'Dark';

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

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={showSaved ? 'More: Saved and theme' : 'More: theme'}
        className="btn btn-pill btn-secondary h-11 w-11 shrink-0 justify-center !px-0 text-muted hover:text-ink"
      >
        <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
          <circle cx="5.5" cy="12" r="1.5" />
          <circle cx="12" cy="12" r="1.5" />
          <circle cx="18.5" cy="12" r="1.5" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="account-menu card-raised absolute right-0 top-[calc(100%+0.5rem)] z-40 w-[13.5rem] rounded-2xl border border-line p-1.5">
          {showSaved && (
            <Link
              role="menuitem"
              to="/saved"
              onClick={() => setOpen(false)}
              className="tap-y flex items-center gap-3 rounded-xl px-3 text-[0.9rem] font-medium hover:bg-surface-2/70"
            >
              <span className="text-muted"><BookmarkIcon on={false} size={16} /></span>
              Saved
            </Link>
          )}
          <button
            role="menuitem"
            type="button"
            onClick={cycle}
            aria-label={`Theme: ${label}. Tap to change`}
            className="tap-y flex w-full items-center gap-3 rounded-xl px-3 text-left text-[0.9rem] font-medium hover:bg-surface-2/70"
          >
            <span className="text-muted"><ThemeIcon theme={theme} /></span>
            Theme
            <span className="ml-auto text-[0.82rem] font-normal text-muted">{label}</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const loc = useLocation();
  const onReader = loc.pathname.startsWith('/surah/') || loc.pathname.startsWith('/learn');
  const phone = usePhone();

  // The fade replays per page, but not between surahs: next/previous keeps the
  // reader mounted, as it was before the fade existed.
  const fadeKey = loc.pathname.replace(/^\/surah\/\d+$/, '/surah');

  // The header is transparent at the top of the page and fades in a veil as the page
  // scrolls. Its scroll state only changes paint (two overlay layers fade their
  // opacity; height, padding and border never change), so it cannot move the
  // layout and re-trigger itself.
  //  - frosted: on past 60px of scroll, off only back under 10px (hysteresis), read
  //    once per animation frame;
  //  - past: driven by an IntersectionObserver on a sentinel at the end of the
  //    landing hero; pages without a hero use the frosted state for it.
  const [frosted, setFrosted] = useState(false);
  const [pastHero, setPastHero] = useState(false);
  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const y = window.scrollY;
      setFrosted((on) => (on ? y > 10 : y > 60));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [loc.pathname]);
  const [hasHero, setHasHero] = useState(false);
  useEffect(() => {
    const end = document.querySelector('[data-hero-end]');
    setHasHero(!!end);
    setPastHero(false);
    if (!end || !('IntersectionObserver' in window)) return;
    // The sentinel counts as passed once it has gone up behind the header (4rem + inset).
    const io = new IntersectionObserver(
      ([e]) => setPastHero(!e.isIntersecting && e.boundingClientRect.top < window.innerHeight / 2),
      { rootMargin: '-80px 0px 0px 0px' },
    );
    io.observe(end);
    return () => io.disconnect();
  }, [loc.pathname]);
  const headerState = (hasHero ? pastHero : frosted) ? 'past' : frosted ? 'hero' : '';

  // Remember the lesson the learner is in, for Home's "Continue where you left off".
  useEffect(() => {
    const label = placeOf(loc.pathname);
    if (label) setLastPlace(loc.pathname + loc.search, label);
  }, [loc.pathname, loc.search]);

  // Each page starts at the top (hash routing would otherwise keep the old offset).
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [loc.pathname]);

  return (
    <div className="min-h-[100svh]">
      <header
        className="site-header sticky top-0 z-20"
        data-scrolled={headerState || undefined}
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="gutter mx-auto flex h-16 max-w-5xl items-center justify-between">
          <Link to="/" aria-label="Tibyān home" className="tap group flex shrink-0 items-center gap-2.5">
            <span className="ar-title text-[1.6rem] leading-none text-accent transition-opacity group-hover:opacity-85">
              تِبيان
            </span>
            <span className="hidden font-display text-lg font-semibold tracking-tight sm:inline">Tibyān</span>
            <span className="hidden text-xs text-muted md:inline">· Quranic Arabic</span>
          </Link>
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            {onReader && (
              // On phones the wordmark is the way home, which leaves room for Sign in.
              <Link to="/" className="btn btn-sm btn-pill btn-secondary hidden font-medium text-muted hover:text-ink sm:inline-flex">
                ← Surahs
              </Link>
            )}
            {!phone && loc.pathname !== '/saved' && (
              <Link to="/saved" className="btn btn-sm btn-pill btn-secondary font-medium text-muted hover:text-ink" aria-label="Saved">
                <BookmarkIcon on={false} size={16} />
                <span className="hidden sm:inline">Saved</span>
              </Link>
            )}
            {!loc.pathname.startsWith('/learn') && (
              <Link to="/learn" className="btn btn-sm btn-pill btn-secondary">
                Learn
              </Link>
            )}
            {phone ? <MoreMenu showSaved={loc.pathname !== '/saved'} /> : <ThemeButton />}
            <AccountMenu />
          </div>
        </div>
      </header>

      <main className="gutter mx-auto max-w-5xl pt-6 sm:pt-8" style={{ paddingBottom: 'calc(6rem + env(safe-area-inset-bottom, 0px))' }}>
        <AddressGate />
        <div key={fadeKey} className="route-fade">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/surah/:id" element={<Reader />} />
            <Route path="/surah/:id/practice" element={<Practice />} />
            <Route path="/learn" element={<Learn />} />
            <Route path="/learn/study/:track" element={<LearnStudy />} />
            <Route path="/learn/review/:track" element={<LearnReview />} />
            <Route path="/learn/practice" element={<Navigate to="/learn/study/words" replace />} />
            <Route path="/learn/word/:key" element={<LearnWord />} />
            <Route path="/learn/roots" element={<RootsIndex />} />
            <Route path="/learn/root/:root" element={<RootFamily />} />
            <Route path="/saved" element={<Saved />} />
            <Route path="/move-in" element={<MoveIn />} />
          </Routes>
        </div>
      </main>
      <TermHost />
      <SaveNotice />
      <AuthModal />
      <AudioUnavailableNote />
    </div>
  );
}
