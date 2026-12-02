import { useState } from 'react';
import { isSaved, setSaved, useFavorites, type FavoriteId } from '../lib/favorites';

/** A hairline bookmark, filled when saved; drawn in currentColor like the theme icons. */
export function BookmarkIcon({ on, size = 18 }: { on: boolean; size?: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={on ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d="M6.5 4.5h11a.5.5 0 0 1 .5.5v15l-6-4-6 4V5a.5.5 0 0 1 .5-.5Z" />
    </svg>
  );
}

/**
 * Save / remove a surah or verse. Tap to save, tap again to remove; the save pill
 * says which, once. A 44px target on phones (.tap).
 */
export function SaveToggle({ id, label, className = '', text = false }: { id: FavoriteId; label: string; className?: string; text?: boolean }) {
  useFavorites(); // re-render when it changes elsewhere (the same item elsewhere on screen, the account)
  const [, bump] = useState(0);
  const on = isSaved(id);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setSaved(id, !on);
        bump((n) => n + 1);
      }}
      aria-pressed={on}
      aria-label={on ? `Remove ${label} from Saved` : `Save ${label}`}
      title={on ? 'Saved: tap to remove' : 'Save'}
      className={`tap inline-flex items-center justify-center gap-1.5 rounded-full transition-colors ${
        on ? 'text-accent' : 'text-muted hover:text-ink'
      } ${className}`}
    >
      <BookmarkIcon on={on} />
      {text && <span className="text-xs font-medium">{on ? 'Saved' : 'Save'}</span>}
    </button>
  );
}
