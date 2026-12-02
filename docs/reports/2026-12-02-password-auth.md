# Email + password sign-in, header account control, compact Saved page (2026-12-02)

The brief: make email and password the default way in, put the account in the header on every page, make the Saved page compact and premium, and clear the test data so the owner's account starts clean.

Shipped in `404fc1a` on `main`. The live site serves the same build: the bundle is `index-DA9m7ogv.js`.

## Sign-in

**What changed in Supabase** (`supabase config push`, with `config.toml` first matched to the live settings so the push held only these):
- **Email confirmation is off.** A new account is signed in at once.
- **New "Reset your Tibyān password" email** (`supabase/templates/recovery.html`). It carries both the reset link and a 6-digit code.

**In the app:**
- **The main flow:** Supabase's own email + password sign-in. The magic link and the 6-digit sign-in code are gone from it.
- **Sign in:** email and password, with Show / Hide on the password.
- **Create account:** at least 8 characters, checked before anything is sent.
  - What was learned in this browser is added to the new account by the same never-lower merge as before.
  - If the address already has an account, it says so and offers Sign in.
- **Forgot password?** emails a link and a 6-digit code.
  - Opening the link, or typing the code, leads to "Choose a new password".
  - The code matters because a link opened on a phone's mail app may open in a different browser.
- **Loading, success and error states:**
  - a spinner on the button while working;
  - a green check ("Signed in", "Account created", "Password saved"), then the window closes;
  - errors in plain English in a red box. For example, a wrong password reads "That email and password do not match.", not Supabase's raw text.
- **Underneath, nothing changed:** the tables, row-level security, sync, and the merge that never lowers a box.
- **Google sign-in** stays hidden until `VITE_AUTH_GOOGLE=on`, as before.

## Header

The account control is in the header on every page.

- **Signed out:** a "Sign in" button.
- **Signed in:** a round initial with a small status dot (green when synced). It opens a menu with:
  - "Signed in as" and the email;
  - the sync state: "Progress synced · just now", "Syncing…", or "Saved here · sync will retry", with "Sync now" in the last case;
  - Sign out.

  Tapping outside or pressing Escape closes the menu.

**On phones the "← Surahs" button is hidden**, so everything fits at 375 px with no horizontal scroll; the logo already goes home. Measured at 375 px, every button is 44 px high. Signed in, the account button is 44 × 44.

**The sign-in window** is a centred modal over a dimmed, blurred page:
- Escape or the backdrop closes it, and the page behind does not scroll.
- Focus starts in the first field.
- With reduced motion on, the entrance animation is off.
- The old "Keep your progress" panel on Home and Learn is now one quiet line linking to the same window.

## Saved page

- **Verse card:**
  - the reference pill (e.g. `2:255`) and the surah name;
  - one or two lines of the Arabic. When the āyah runs longer, the second line fades out. Short āyāt are not faded;
  - two lines of the Saheeh International translation, with the footnote markers kept as small raised numbers (QuranEnc's no-modification term);
  - a bookmark at the top right to remove it.

  Tapping the card opens the reader at that verse. All cards are the same height.
- **Surahs:** the same card as the library, shared code (`SurahCard`).
- **Sections:** "Surahs" and "Verses", each with a count and newest first. Two columns on wider screens.
- **Empty state:** a bookmark in a circle, "Nothing saved yet", one line of help and "Browse the surahs".
- **Signed out:** the intro says the list is kept in this browser and links to sign in.
- **No content changed.** Every text shown comes from the existing data files.

## Test data cleared

Deleted from the live database, after first clearing both test browsers so nothing could sync back:
- **21 progress rows.**
- **5 favorites rows.** All had been written by the testing on 2 December, before 07:00 UTC.

**Kept:** the one user and the one profile.

**Checked after you signed in for the screenshots:**

| | Count |
|---|---|
| `progress` rows | 0 |
| `favorites` rows | 0 |
| `profiles` | 1 |
| Users | 1, now with a password, set by you through "Forgot password?" |

Nothing was dropped or altered in the schema. The deletion was data only, as the brief asked.

## Checks

- `npx tsc -b`: clean.
- `npm test`: 21 of 21.
- `npm run build`: succeeds.
- **Service-role key:** no reference in `src/` or the build. Only the anon key is in the client.
- **Live site, signed out at phone size:** "Sign in" is in the header and the console shows no errors.
- **Real-user run** (Browser pane, phone size, live database):
  - the create-account error for a short password;
  - your own "Forgot password?" → emailed code → new password → signed in;
  - the menu showing "Progress synced · just now".

**Not tested by me:**
- Signing in with your password. I never type passwords.
- The reset link opened from the email; you used the code.
- Real iPhone Safari.

## Screenshots (phone, 375 px) in `docs/screenshots/accounts/`

The email is blurred in the menu shots.

| | Midnight | Day |
|---|---|---|
| Header, signed out | `01-header-signed-out-midnight.jpg` | `06-header-signed-out-day.jpg` |
| Sign-in window | `02-sign-in-modal-midnight.jpg` | `07-sign-in-modal-day.jpg` |
| Create account, error state | `03-create-account-error-midnight.jpg` | |
| Saved: surahs | `04-saved-surahs-midnight.jpg` | `08-saved-surahs-day.jpg` |
| Saved: verses | `05-saved-verses-midnight.jpg` | `09-saved-verses-day.jpg` |
| Header, signed in | `10-header-signed-in-midnight.jpg` | `12-header-signed-in-day.jpg` |
| Account menu | `11-account-menu-midnight.jpg` | `13-account-menu-day.jpg` |

## For the owner

- **Nothing to run:** no migration, and the auth settings are already pushed.
- **Your account now has a password.** From any device: Sign in → email and password.
- **Built-in email sender:** Supabase still sends only a few emails an hour. Custom SMTP matters only once more people reset passwords.
