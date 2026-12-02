# Accounts live, favorites, verse unmarks that sync (2026-12-02)

The brief: activate accounts against the live Supabase project, close the open gap from the last report (unmarking a studied verse did not reach the account), and add Saved surahs and verses with the same two-layer model as progress.

## Database (Supabase project `tibyan`, ref `empeklyzvrpymygiymrb`, us-east-1)

I applied both migrations with the CLI (`supabase init`, `supabase link --project-ref empeklyzvrpymygiymrb`, `supabase db push --linked`). A dry run first showed that only these two would be applied, to an empty schema.

| Migration | What it adds |
|---|---|
| `20261201000000_accounts.sql` | `profiles` (with `is_premium`), `progress`, the new-user trigger, `merge_progress`, `put_progress` |
| `20261202000000_favorites.sql` | `favorites`, its three policies, `put_favorites` |

Both are additive only. Nothing was dropped, reset or overwritten.

Checked on the live database afterwards:

| Table | Row-level security | Policies |
|---|---|---|
| `profiles` | on | 1 (read own) |
| `progress` | on | 3 (read / insert / update own; no delete) |
| `favorites` | on | 3 (read / insert / update own; no delete) |

- **Write functions:** `merge_progress`, `put_progress` and `put_favorites` are not executable by `anon`. All three run as the caller, so the policies apply.
- **Linter:** `supabase db lint --linked` reports no errors.

**Auth settings** (applied with `supabase config push`):
- **Site URL:** `https://tibyan-quran.org`.
- **Redirect URLs:** `https://tibyan-quran.org` and `https://tibyan-quran.org/`.
- **Code length:** 6 digits. It was 8.
- **Emails:** the Magic Link and Confirm signup templates now carry the link and the `{{ .Token }}` code. A brand-new address receives Confirm signup, so both had to change. The templates are in `supabase/templates/`.

I first set every other auth value in `config.toml` to match what the project already had. The diff I pushed therefore held only the settings above, and the storage changes the CLI offered were declined.

**Not set up, as the brief asked:** Google sign-in and custom SMTP. The Google button is now hidden unless `VITE_AUTH_GOOGLE=on`. With the built-in sender, Supabase allows only a few emails an hour, so allow a few minutes between sign-ins.

## Vercel (Production)

- **Variables:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_ACCOUNTS=on`.
- **Anon key:** I read it with the Supabase CLI and piped it straight into `vercel env add` without printing it. It is the legacy anon key, role `anon`. Vercel asked whether it should be public, and it is stored as type `config` because the browser needs it.
- **Service-role key:** never read, never stored. A search of `src/` and the build finds no reference to it.
- **Repo:** no secrets. `.env.local`, used only for local testing, is gitignored.

## What shipped

**Unmarking a studied verse now syncs.**
- **What is stored:** each mark or unmark is kept with its time (`tibyan.verseMarks.v1`). An unmark stays as a record that the verse is off, rather than disappearing.
- **How it reaches the account:** as a `verse` row with `data.on = false`.
- **Merge rule:** the latest change wins, so an unmark is never undone by an older copy that still has the verse, and a later re-mark wins over the unmark. Verses marked before this change count as marked at time 0, so any later unmark beats them.

**Favorites ("Saved").**
- **Where to save:**
  - a bookmark on every surah card in the library;
  - a "Save / Saved" button under the surah title in the reader;
  - a bookmark beside each āyah, next to Mark studied.
- **Saving:** tap to save, tap again to remove. A quiet "Saved" or "Removed from Saved" pill shows once, and reduced motion is respected.
- **The Saved page** (`#/saved`, the bookmark in the header):
  - saved surahs, then saved verses, each most recent first;
  - each verse shows its full Arabic, two lines of the Saheeh International translation, and the surah and reference;
  - tapping an item opens it in the reader, at the verse for verses;
  - each item has a remove button.
- **Signed out:** the Saved page offers sign-in, so the list can be found on other devices.
- **Targets and layout:** 44 px tap targets on phones, and no horizontal scroll at 375 px.
- **Stored in the browser** (`tibyan.favorites.v1`) at once, even signed out; in the account when signed in.
- **Removals are kept as records** (the `removed` flag with its time). An un-save on one device reaches the others, and a merge never brings a removed item back.
- **The account rule** (`put_favorites`): the newest change wins. When a save and a removal carry the same moment, the save wins.

**Unchanged from the last brief:**
- the sign-in merge never lowers a box, and running it twice changes nothing;
- saves are written through to the account, and failed writes stay queued and retry;
- "Progress saved" and "Continue where you left off" work as before.

**Saved-data format: version 3.** Two keys are new, and nothing existing moves. Backups now include saved items, and backups and moves from version 2 are still accepted.

**No content changed.** Favorites only reference existing surah and verse ids, and every text shown comes from the existing data files.

## Testing

**Automated:**
- `npm test`: 21 of 21. New tests cover:
  - unmark versus an older mark, both ways;
  - an unmark through the account rows and back;
  - the favorites merge (newest wins, ties keep the save, idempotent);
  - favorites through the account rows and back;
  - favorites in the backup file;
  - marking, unmarking and saving in the browser.
- `tests/sql/run.sh` on PostgreSQL 17: both migrations, each run twice, and both test files pass. The checks:
  - a removal is not brought back by an older save;
  - a replay changes nothing;
  - a newer save wins;
  - ties keep the save;
  - bad references are refused;
  - another learner can neither read nor write your rows;
  - there is no delete;
  - `anon` cannot call the functions;
  - an unmarked verse survives the sign-in merge.

**Real-user run on desktop Chrome** (the Browser pane, phone size, against the live database):

1. **Progress persists.** I learned a batch of 8 words, one of them missed, then closed the tab and opened a new one. All 8 were still there, and Home showed "Continue where you left off".
2. **Two browsers with different progress.** These were two separate browser stores (`localhost` and `b.localhost`):

   | | Browser A | Browser B |
   |---|---|---|
   | Words | 8, one in box 1 | 16, all box 2 |
   | Saved | surah 1, verses 1:2 and 2:255 | surah 36; verse 1:2 saved, then removed |
   | Verses | 2:255 studied, 2:256 unmarked | 36:1 studied |

3. **Sign-in merge.** You signed in on A with the emailed code, then on B. Both browsers ended with the same result:
   - 16 words, all box 2: A's box-1 word was raised, never lowered;
   - saved: surah 1, surah 36 and verse 2:255;
   - verse 1:2 removed: B's later removal beat A's earlier save, so it disappeared from A too;
   - studied: 2:255 and 36:1, with 2:256 still unmarked.
4. **Removals sync.** On B I removed surah 1 from the Saved page and unmarked 2:255. After A reopened, both were gone there.
5. **No loss, no duplicates.** I hashed every account row, made A run the full first-sign-in merge again, and hashed again. The counts and hashes were identical: 21 progress rows and 4 favorite rows.
6. **Profile.** One profile row was created automatically, with `is_premium = false`.

**Not tested by me:** real iPhone Safari, and the sign-in link opened from the email. The code path was used, because links return to the live site. Audio by ear remains the owner's to confirm on an iPhone.

**Screenshots** (phone, 375 px), in `docs/screenshots/favorites/`:

| Step | Midnight | Day |
|---|---|---|
| Saving a surah | `01-save-surah-midnight.jpg` | `05-save-surah-day.jpg` |
| Saving a verse | `02-save-verse-midnight.jpg` | `06-save-verse-day.jpg` |
| The Saved view | `03-saved-view-midnight.jpg` | `07-saved-view-day.jpg` |
| A removal | `04-removal-midnight.jpg` | `08-removal-day.jpg` |
| The library bookmarks | | `09-library-day.jpg` |

## For the owner

- **Nothing to run.** Both migrations are applied, and there is no further migration.
- **Later, to turn on Google sign-in:**
  1. Create a Google OAuth client with the redirect URI `https://empeklyzvrpymygiymrb.supabase.co/auth/v1/callback`.
  2. In Supabase, enable Google with that client's ID and secret.
  3. In Vercel, add `VITE_AUTH_GOOGLE=on` and redeploy.
- **Custom SMTP** only matters if more people sign in.

## Assumptions

- Saved surahs and saved verses are two groups on the Saved page, each newest first.
- The verse's Arabic is shown in full; only the translation is shortened to two lines.
- After sign-in, everyday saving keeps the existing rule: the newest change wins, so a missed card can drop a box. Only the sign-in merge never lowers anything.
