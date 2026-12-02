import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadContextSummary, loadIndex, loadSurah, type ContextSummary } from '../lib/data';
import { savedItems, useFavorites, verseFav, type SavedItem } from '../lib/favorites';
import { accountsOn, openAuth, useAccount } from '../lib/account';
import { BookmarkIcon, SaveToggle } from '../components/SaveToggle';
import { SurahCard } from '../components/SurahCard';
import type { Surah, SurahMeta } from '../types';

/** The translation as published: footnote markers ("[7]") kept, shown as small raised numbers. */
function Snippet({ text }: { text: string }) {
  return (
    <>
      {text.split(/\[(\d+)\]/).map((p, i) =>
        i % 2 ? (
          <sup key={i} className="mx-px text-[0.6rem]">
            {p}
          </sup>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/** One or two lines of the āyah; when it runs on, the second line fades out. */
function ArabicPreview({ text }: { text: string }) {
  const el = useRef<HTMLParagraphElement>(null);
  const [more, setMore] = useState(false);
  useLayoutEffect(() => {
    const p = el.current;
    if (!p) return;
    // Only a preview that fills both lines and still runs on is faded (the
    // diacritics of a single line can reach a little past its box).
    const inner = p.firstElementChild as HTMLElement;
    const check = () => setMore(inner.getBoundingClientRect().height > p.clientHeight + 6);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(p);
    return () => ro.disconnect();
  }, [text]);
  return (
    <p
      ref={el}
      dir="rtl"
      lang="ar"
      data-more={more || undefined}
      className="ar ar-preview flex h-[4.2em] items-center text-right text-[1.35rem] leading-[2.1] text-ink/90"
    >
      <span className={`block w-full ${more ? "self-start" : ""}`}>{text}</span>
    </p>
  );
}

function VerseCard({ it, surah, name }: { it: SavedItem; surah: Surah | undefined; name: string }) {
  const v = surah?.verses.find((x) => x.id === it.verse);
  const ref = `${it.surah}:${it.verse}`;
  return (
    <li className="relative">
      <Link
        to={`/surah/${it.surah}?v=${it.verse}`}
        aria-label={`${name} ${ref}: open in the reader`}
        className="card card-link group flex h-full flex-col gap-2.5 py-4 pl-4 pr-4"
      >
        <span className="flex items-center gap-2 pr-10">
          <span className="tnum rounded-full border border-accent/35 bg-accent/[0.08] px-2 py-0.5 text-[0.72rem] font-semibold text-accent">{ref}</span>
          <span className="truncate font-display text-[0.92rem] font-semibold">{name}</span>
        </span>
        {v ? (
          <>
            <ArabicPreview text={v.arabic} />
            <span className="line-clamp-2 min-h-[2.7rem] text-[0.82rem] leading-[1.35rem] text-muted"><Snippet text={v.translation} /></span>
          </>
        ) : (
          <span aria-hidden className="flex flex-col gap-2 py-1">
            <span className="skeleton h-7 w-[85%] self-end rounded-xl" />
            <span className="skeleton h-3.5 w-[70%] rounded-full" />
          </span>
        )}
      </Link>
      <SaveToggle id={verseFav(it.surah, it.verse!)} label={`verse ${ref}`} className="absolute right-1.5 top-1.5 h-11 w-11" />
    </li>
  );
}

/** Everything the learner has saved: surahs, then verses, each most recent first. */
export default function Saved() {
  const n = useFavorites();
  const items = useMemo(() => savedItems(), [n]);
  const account = useAccount();
  const [index, setIndex] = useState<SurahMeta[] | null>(null);
  const [depth, setDepth] = useState<ContextSummary | null>(null);
  const [surahs, setSurahs] = useState<Record<number, Surah>>({});

  useEffect(() => {
    loadIndex().then(setIndex).catch(() => {});
    loadContextSummary().then(setDepth).catch(() => {});
  }, []);
  // Each saved verse's text comes from its surah's data, as in the reader.
  const needed = useMemo(() => [...new Set(items.filter((i) => i.kind === 'verse').map((i) => i.surah))], [items]);
  useEffect(() => {
    for (const id of needed)
      if (!surahs[id])
        loadSurah(id)
          .then((s) => setSurahs((m) => ({ ...m, [id]: s })))
          .catch(() => {});
  }, [needed, surahs]);

  const meta = (id: number) => index?.find((m) => m.id === id);
  const savedSurahs = items.filter((i) => i.kind === 'surah');
  const savedVerses = items.filter((i) => i.kind === 'verse');

  return (
    <div className="mx-auto flex max-w-[56rem] flex-col gap-10 sm:gap-12">
      <header className="flex flex-col gap-2 pt-2">
        <h1 className="font-display text-[2rem] font-semibold tracking-tight">Saved</h1>
        <p className="max-w-[34rem] text-[0.92rem] leading-relaxed text-muted">
          Surahs and āyāt you have kept, newest first.
          {accountsOn && !account.email && items.length > 0 && (
            <>
              {' '}They are kept in this browser;{' '}
              <button type="button" onClick={() => openAuth('signin')} className="font-medium text-accent hover:text-ink">
                sign in
              </button>{' '}
              to have them on every device.
            </>
          )}
        </p>
      </header>

      {items.length === 0 && (
        <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface text-accent">
            <BookmarkIcon on={false} size={22} />
          </span>
          <div className="flex flex-col gap-1.5">
            <p className="font-display text-[1.15rem] font-semibold">Nothing saved yet</p>
            <p className="max-w-[20rem] text-[0.88rem] leading-relaxed text-muted">
              Tap the bookmark beside a surah, or beside any āyah as you read, and it will wait for you here.
            </p>
          </div>
          <Link to="/" className="btn btn-secondary btn-sm mt-1">
            Browse the surahs
          </Link>
        </div>
      )}

      {savedSurahs.length > 0 && (
        <section className="flex flex-col gap-4" aria-labelledby="saved-surahs">
          <h2 id="saved-surahs" className="flex items-baseline gap-2 font-display text-[1.15rem] font-semibold">
            Surahs <span className="tnum text-[0.8rem] font-normal text-muted">{savedSurahs.length}</span>
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {savedSurahs.map((it) => {
              const m = meta(it.surah);
              return m ? (
                <SurahCard key={it.id} s={m} depth={depth?.[m.id]} />
              ) : (
                <li key={it.id} aria-hidden className="skeleton h-[74px] rounded-[18px]" />
              );
            })}
          </ul>
        </section>
      )}

      {savedVerses.length > 0 && (
        <section className="flex flex-col gap-4" aria-labelledby="saved-verses">
          <h2 id="saved-verses" className="flex items-baseline gap-2 font-display text-[1.15rem] font-semibold">
            Verses <span className="tnum text-[0.8rem] font-normal text-muted">{savedVerses.length}</span>
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {savedVerses.map((it) => (
              <VerseCard key={it.id} it={it} surah={surahs[it.surah]} name={meta(it.surah)?.transliteration ?? `Surah ${it.surah}`} />
            ))}
          </ul>
          <p className="text-[0.72rem] text-muted">Translation: Saheeh International (via QuranEnc). Tap a verse to read it in full.</p>
        </section>
      )}
    </div>
  );
}
