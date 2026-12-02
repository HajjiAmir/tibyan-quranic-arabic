import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadIndex, loadSurah } from '../lib/data';
import { savedItems, setSaved, useFavorites, type SavedItem } from '../lib/favorites';
import { accountsOn, useAccount } from '../lib/account';
import { AccountPanel } from '../components/AccountPanel';
import { BookmarkIcon } from '../components/SaveToggle';
import type { Surah, SurahMeta } from '../types';

/** Footnote markers ("[7]") shown as small raised numbers, as in the reader; the wording is untouched. */
function Translation({ text }: { text: string }) {
  const parts = text.split(/\[(\d+)\]/);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <sup key={i} className="mx-0.5 text-[0.6rem] text-muted">
            {p}
          </sup>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

function Remove({ item, label }: { item: SavedItem; label: string }) {
  return (
    <button
      type="button"
      onClick={() => setSaved(item.id, false)}
      aria-label={`Remove ${label} from Saved`}
      title="Remove from Saved"
      className="tap inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-accent transition-colors hover:text-ink"
    >
      <BookmarkIcon on />
    </button>
  );
}

/** Everything the learner has saved: surahs, then verses, each most recent first. */
export default function Saved() {
  const n = useFavorites();
  const items = useMemo(() => savedItems(), [n]);
  const account = useAccount();
  const [index, setIndex] = useState<SurahMeta[] | null>(null);
  const [surahs, setSurahs] = useState<Record<number, Surah>>({});

  useEffect(() => {
    loadIndex().then(setIndex).catch(() => {});
  }, []);
  // The text of each saved verse comes from its surah's data, as in the reader.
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
    <div className="mx-auto flex max-w-[52rem] flex-col gap-8">
      <header className="flex flex-col gap-2 pt-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Saved</h1>
        <p className="text-sm text-muted">
          Surahs and verses you have kept, newest first. Tap one to open it in the reader.
        </p>
      </header>

      {items.length === 0 && (
        <div className="card flex flex-col items-start gap-3 px-5 py-6">
          <p className="text-[0.95rem]">Nothing saved yet.</p>
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
            Tap <span className="inline-flex text-accent"><BookmarkIcon on={false} size={16} /></span> beside a surah in the
            library, at the top of a surah, or beside any āyah.
          </p>
          <Link to="/" className="btn btn-secondary btn-sm">
            Browse surahs
          </Link>
        </div>
      )}

      {savedSurahs.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="saved-surahs">
          <h2 id="saved-surahs" className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted">
            Surahs · {savedSurahs.length}
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {savedSurahs.map((it) => {
              const m = meta(it.surah);
              const name = m?.transliteration ?? `Surah ${it.surah}`;
              return (
                <li key={it.id} className="relative">
                  <Link to={`/surah/${it.surah}`} className="card card-link flex items-center gap-4 py-3.5 pl-4 pr-14">
                    <span className="tnum w-7 shrink-0 text-center font-display text-[0.85rem] font-semibold text-accent">{it.surah}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-display text-base font-semibold">{name}</span>
                        {m && <span className="ar-title shrink-0 text-[1.3rem] leading-none text-ink/85">{m.name}</span>}
                      </span>
                      {m && <span className="block truncate text-xs text-muted">{m.translation}</span>}
                    </span>
                  </Link>
                  <span className="absolute right-1.5 top-1/2 -translate-y-1/2">
                    <Remove item={it} label={`surah ${name}`} />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {savedVerses.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="saved-verses">
          <h2 id="saved-verses" className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted">
            Verses · {savedVerses.length}
          </h2>
          <ul className="flex flex-col gap-3">
            {savedVerses.map((it) => {
              const s = surahs[it.surah];
              const v = s?.verses.find((x) => x.id === it.verse);
              const name = meta(it.surah)?.transliteration ?? `Surah ${it.surah}`;
              const ref = `${it.surah}:${it.verse}`;
              return (
                <li key={it.id} className="relative">
                  <Link to={`/surah/${it.surah}?v=${it.verse}`} className="card card-link flex flex-col gap-3 py-4 pl-4 pr-14 sm:px-5 sm:pr-16">
                    <span className="tnum text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
                      {name} · {ref}
                    </span>
                    {v ? (
                      <>
                        <span dir="rtl" lang="ar" className="ar text-[1.5rem] leading-[2] text-ink/90">
                          {v.arabic}
                        </span>
                        <span className="line-clamp-2 text-[0.875rem] leading-6 text-ink/70">
                          <Translation text={v.translation} />
                        </span>
                      </>
                    ) : (
                      <span aria-hidden className="flex flex-col gap-2">
                        <span className="skeleton h-8 w-[85%] self-end rounded-xl" />
                        <span className="skeleton h-4 w-[70%] rounded-full" />
                      </span>
                    )}
                  </Link>
                  <span className="absolute right-1.5 top-2.5">
                    <Remove item={it} label={`verse ${ref}`} />
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="text-[0.75rem] text-muted">Translation: Saheeh International (via QuranEnc).</p>
        </section>
      )}

      {accountsOn && !account.email && (
        <section className="flex flex-col gap-2">
          <p className="text-sm text-muted">Saved items stay in this browser. Sign in to find them on your other devices too.</p>
          <AccountPanel />
        </section>
      )}
    </div>
  );
}
