# Phone header and reader toolbar: everything fits, nothing clipped (2026-12-02)

The brief: on phones, the reader's top bars overflowed and were cramped once the account control joined the header. Make everything fit from 320 to 390 px, with no horizontal scroll and no clipped labels. Verify it fully, then deploy without waiting for the owner.

Shipped in `abe048a` on `main`. The live site serves the same build, `index-fWNjFWkq.js`.

## What was wrong

I measured each problem at 320 px before changing anything:

- **Header:** the wordmark, Saved, Learn, Theme and the account control filled the bar edge to edge. Signed out, "Sign in" left no room at all, and any larger text setting pushed the account control off.
- **Reader toolbar:** Meanings / Grammar / Tajweed / Translation sat in a scrolling strip beside Listen and Practice. At 320 px only Meanings and half of "Grammar" showed, with no hint that more was there.
- **Reciter picker:** in the phone player's options it was squeezed to "Mahmoud K…".
- **Verse row:** "ĀYAH 2" and "Mark studied" each broke onto two lines.
- **Library cards:** long names were cut with an ellipsis: Adh-Dhaariyat, Al-Munaafiqoon, Aal-i-Imraan and others at 320 px, and two at 640 px, where the library turns into two columns.

## What changed (phones, below 640 px; the desktop layout is unchanged)

**Header.** Two anchors, both always in full:
- the wordmark on the left;
- the account control on the right: "Sign in", or the round initial when signed in.

Between them are Learn and a compact **More** menu (⋯), which holds:
- **Saved** (hidden on the Saved page itself);
- **Theme**, showing the current setting (Dark, Light or Auto). Tapping it changes the theme in place, and the menu stays open.

It closes on Escape or a tap outside, and it uses the same panel style as the account menu, which switches its animation off under reduced motion. Signed out at 320 px, the bar uses about 246 of 288 px, so there is room to spare even with larger text.

**Reader toolbar.** Two rows, nothing scrolled or cut:
1. Meanings / Grammar / Tajweed / Translation as one four-part segmented control. Every label is in full, and "on" shows as a raised cell.
2. Listen (now labelled on phones too) and Practice, side by side at half width each.

Every control is 44 px tall. The bar stays pinned under the header, as before.

**Phone player options.** The reciter picker has its own row, beside the speed. All three names show in full at 320 px; the longest, Muhammad Siddiq Al-Minshawi, needs 167 of the 174 px available.

**Verse row.** "Āyah n", play, play-from-here, the bookmark and "Mark studied" stay on one line at 320 px.

**Library cards.** Surah names scale with the card's own width (13.4–16 px) and stay on one line. All 114 fit at every width I checked: 320, 390, 640 and 768 px.

**Verse text and surah header.** I checked them at each width. The Arabic, the word-by-word lines and the translation keep the 16 px page margins, and nothing runs off the edge, so I made no change there.

## Verification (Browser pane, real layout, measured rather than eyeballed)

On every page I ran a script that flags:
- any horizontal scroll;
- any element past the screen edge;
- any button, link or heading whose text overflows its box;
- any header or toolbar control smaller than 44 px.

| Width | Signed in | Signed out |
|---|---|---|
| 320 | clean | clean |
| 375 | clean | clean |
| 390 | clean | clean |

**Pages in each run:** Home, the reader (surahs 1, 2 and 114), Practice, Saved, Learn and Root families. 640 and 768 px were also checked, so the desktop and two-column layouts are unaffected.

**Also checked by hand:**
- the More menu opens, keeps the scroll position, and its Theme cycles Light → Auto → Dark → Light and saves the choice;
- the player options at 320 px;
- the live site after the deploy: 320 px audit clean, More and Sign in present, no console errors.

**Automated:** `npx tsc -b` clean, `npm test` 21 of 21, and the build succeeds.

**Not done:** a real iPhone. Larger iOS text settings were not simulated.

## Screenshots (phone, 375 px unless noted) in `docs/screenshots/mobile-header/`

| | Midnight | Day |
|---|---|---|
| Reader header + toolbar, signed out | `01-reader-signed-out-midnight.jpg` | `04-reader-signed-out-day.jpg` |
| More menu open | `02-more-menu-midnight.jpg` | `05-more-menu-day.jpg` |
| Signed in, player options open | `03-reader-signed-in-player-midnight.jpg` | `06-reader-signed-in-player-day.jpg` |
| Narrowest phone (320 px), signed out | | `07-reader-320-signed-out-day.jpg` |

**No content or data changed.**
