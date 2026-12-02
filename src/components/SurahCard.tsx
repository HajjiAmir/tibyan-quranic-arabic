import { Link } from 'react-router-dom';
import type { ContextSummary } from '../lib/data';
import { surahFav } from '../lib/favorites';
import { surahStudiedCount } from '../lib/progress';
import type { SurahMeta } from '../types';
import { SaveToggle } from './SaveToggle';

/** A surah in the library (and in Saved): number, names, depth chips, studied bar, bookmark. */
export function SurahCard({ s, depth }: { s: SurahMeta; depth?: ContextSummary[string] }) {
  const narrations = depth ? depth.virtues + depth.practice : 0;
  const studied = surahStudiedCount(s.id);
  const pct = Math.round((studied / s.totalVerses) * 100);
  return (
    <li className="relative [container-type:inline-size]">
      <Link
        to={`/surah/${s.id}`}
        className="card card-link group relative flex items-center gap-3 overflow-hidden py-3.5 pl-3.5 pr-11 sm:gap-4 sm:pl-4 sm:pr-12"
      >
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
          <span
            aria-hidden
            className="absolute inset-[6px] rotate-45 rounded-[4px] border border-accent/45 transition-colors duration-200 group-hover:border-accent/80 group-hover:bg-accent/10"
          />
          <span className="tnum relative font-display text-[0.8rem] font-semibold text-accent">{s.id}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="min-w-0 whitespace-nowrap font-display text-[clamp(0.84rem,4.6cqi,1rem)] font-semibold leading-snug">{s.transliteration}</h3>
            <span className="ar-title shrink-0 text-[1.35rem] leading-none text-ink/85">{s.name}</span>
          </div>
          <div className="mt-0.5 flex items-start justify-between gap-2">
            <p className="min-w-0 text-xs leading-snug text-muted">{s.translation}</p>
            <span className="tnum shrink-0 pt-px text-[10px] uppercase tracking-[0.1em] text-muted/90">
              {s.type} · {s.totalVerses}
            </span>
          </div>
          {depth && (
            <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px] font-medium">
              {depth.tafsir && (
                <span className="rounded-full border border-line px-2 py-0.5 text-muted">Context &amp; Tafsir</span>
              )}
              {narrations > 0 && (
                <span className="tnum rounded-full border border-accent/30 bg-accent/[0.07] px-2 py-0.5 text-accent">
                  {narrations} hadith
                </span>
              )}
            </div>
          )}
          {studied > 0 && (
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-emerald" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      </Link>
      {/* Beside the link, not inside it: a button may not sit inside a link. */}
      <SaveToggle id={surahFav(s.id)} label={`surah ${s.transliteration}`} className="absolute right-1 top-1/2 h-11 w-11 -translate-y-1/2" />
    </li>
  );
}
