# Licensing inventory and paid-tier verdict (2026-12-01)

This is a report only: no source was changed. Every term below was read from the source's own page on 2026-12-01, and the links are listed at the end. This is not legal advice; a lawyer should confirm it before anything is charged for.

## Inventory

| Source (what the app uses it for) | Licence / terms | Commercial use | Share-alike | Conditions | Blocks a paid tier? |
|---|---|---|---|---|---|
| **Quranic Arabic Corpus v0.4 morphology** (roles, roots, lemmas, grammar colours), via mustafa0x/quran-morphology | GNU GPL v3, plus the corpus's own terms | **Unclear.** The GPL allows charging, but the corpus FAQ states a non-commercial aim ("available freely for non-commercial use under the GNU public license"). | **Yes.** GPL copyleft applies to the derived data files the app serves, not to the app's own code. | Verbatim copies only ("changing it is not allowed"); cite and link corpus.quran.com; keep the notice. | **Permission needed** |
| **QAC 2.0 lemma glosses** (the dictionary meaning on 1,576 cards), from kaisdukes/quranic-corpus-api @17a9062 | **No licence file in the repo.** No licence is published for the 2.0 data. | No grant | n/a | n/a | **Yes**, until a licence is granted. Strictly, this is open even for the free app. |
| **QAC word-by-word English** (the in-context meaning on 3,193 cards; every word gloss in the reader), delivered by api.quran.com | QAC terms (above) and Quran Foundation terms (below) | Unclear | GPL | as above | **Permission needed** |
| **Saheeh International** (verse translation), via QuranEnc | QuranEnc republishing terms: no changes, credit, state the version. The print edition reserves all rights. | Unclear (not addressed) | No | No modification. The app removes footnote markers in example sentences, which arguably counts as one. | **Permission advisable** (QuranEnc / Noor International) |
| **Quran.com / Quran Foundation** (word timings, the Alafasy word recordings at verses.quran.com, transliteration, chapter info) | Quran Foundation Developer Terms (updated 2026-11-20) | **Yes**: "A Developer may charge for an Application, offer subscriptions or in-app purchases" | No | Revocable licence; credit Quran Foundation and the reciter; no caching beyond 1 week; no rehosting; no "build-time bundle" of their data | Charging is allowed. **But the static copy of Quran.com word-by-word data in `public/data` is a build-time bundle these terms disallow, paid or free.** The live word audio (fetched on tap, held in memory) is compliant. |
| **Islamic Network CDN** (verse recitation: EveryAyah recordings of Husary, Alafasy, Minshawi) | alquran.cloud terms | **No**: "personal and educational use"; "If you put them in a commercial product, the reciters may ask you to remove them" | No | Recitations stay the reciters' copyright | **Yes**: replace these recordings, or get the reciters' permission |
| **Tajweed spans** (cpfair/quran-tajweed) | CC BY 4.0 | Yes | No | Attribution | No |
| **Tanzil Uthmani text** | CC BY 3.0 ("can be used in any website or application") | Yes | No | Verbatim only; credit and link tanzil.net | No |
| **risan/quran-json** (surah metadata) | Repo CC BY-SA 4.0; `chapters.json` itself is Tanzil metadata (CC BY 3.0) | Yes | Only on adapted repo data | Attribution | No |
| **HadeethEnc** (narration records and grades) | Same 7 conditions as QuranEnc | Unclear | No | Verbatim, credit, version | Permission advisable |
| **sunnah.com wording** (virtues collection; published hadith translations) | Terms page refused automated reading (403). Its llms.txt: "intended for research, personal study, citation". | **Unconfirmed** | Unconfirmed | Translations belong to their publishers | **Likely yes.** Needs permission. |
| **Mawdudi, *Tafhīm* excerpts** (surah context) | Copyrighted translation; no licence found | No grant | n/a | Short quotes only | **Risky.** Replace or get permission. |
| **Fonts** (Amiri, Amiri Quran, Scheherazade New, Inter, Fraunces) | SIL OFL 1.1 | Yes | Fonts only | Don't sell the fonts on their own | No |

## The owner's specific risks, answered

1. **"QAC is non-commercial and share-alike."**
   - **Share-alike: yes.** GPL copyleft covers the derived data files.
   - **Non-commercial: not in the licence itself.** The GPL allows charging, but the corpus's own FAQ says non-commercial and its download terms say verbatim only. Those conflict.
   - **The lemma glosses come from QAC 2.0,** which has no licence at all.
   - **Treat it as: written permission needed.**
2. **"Saheeh is copyrighted."** Yes. QuranEnc allows republishing unchanged, with credit, and does not address commercial use. Permission is advisable before charging.
3. **"Word-audio terms are revocable and forbid rehosting."** Yes, both. The app complies: it streams on tap, holds the audio in memory only, never stores or rehosts it, and credits the source. They do allow charging. They also make the bundled word-by-word data a problem today.

## Verdict on a paid tier

**Do not put a paywall in front of the current Qur'an data.**

Sources that block charging, or need permission first:

1. **Quranic Arabic Corpus** (morphology, lemma glosses, word-by-word English). This is the core of the app.
   - Written permission is needed from Kais Dukes / the Quran.com team.
   - No commercially licensable English word-by-word gloss was found to replace it.
   - If permission is refused, a paid tier cannot ship with the current grammar and meanings.
2. **Recitation via Islamic Network / EveryAyah.** Replace it with one of:
   - Quran Foundation recitation streams under their Developer Terms, which allow charging (API credentials, no rehosting, credit);
   - written permission from the reciters;
   - the app's own recordings (already supported).
3. **sunnah.com wording and *Tafhīm* excerpts.** Get permission, or replace them with the app's own summaries plus links.
4. **Saheeh International and HadeethEnc.** Permission advisable. Alternatives to Saheeh:
   - ClearQuran (CC BY-ND 4.0: commercial use allowed, no changes);
   - a public-domain translation (Pickthall, Yusuf Ali).

**The lowest-risk model:**
- Keep the Qur'an content free.
- Charge for the app's own features: the learning path, review library, retests and account sync. The `is_premium` flag is ready for this.
- Before launch, write to QAC / Quran.com, Quran Foundation, QuranEnc / Noor International and the sunnah.com team.

## Open even for the free app (worth fixing whatever the paid decision)

- **Quran.com word-by-word data is bundled.** It is held statically in `public/data`, against Quran Foundation's no-bundling and 1-week cache rules. The fix is to fetch it live with credentials, or to use their Content Sync.
- **The QAC 2.0 lemma file has no licence.**
- **Saheeh footnote markers are removed in example sentences,** against QuranEnc's no-modification term.

## Pages read (2026-12-01)

- **Quranic Arabic Corpus:**
  - https://corpus.quran.com/license.jsp
  - https://corpus.quran.com/download/
  - https://corpus.quran.com/faq.jsp
- **GitHub (READMEs and licences):** mustafa0x/quran-morphology, kaisdukes/quranic-corpus-api, kaisdukes/quranic-corpus, cpfair/quran-tajweed, risan/quran-json
- **QuranEnc:**
  - https://quranenc.com/en/browse/english_saheeh
  - https://quranenc.com/api/v1/translations/list/en
- **Quran Foundation:** https://api-docs.quran.foundation/legal/developer-terms/
- **alquran.cloud:**
  - https://alquran.cloud/terms-and-conditions
  - https://alquran.cloud/contributors
- **Islamic Network:** https://islamic.network/terms-and-conditions.html
- **EveryAyah:** https://everyayah.com/
- **Tanzil:** https://tanzil.net/docs/text_license
- **HadeethEnc:** https://hadeethenc.com/en/home
- **sunnah.com:** https://sunnah.com/llms.txt. The about page returned 403.
- **Fonts:** https://openfontlicense.org/open-font-license-official-text/
