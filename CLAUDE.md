# 새콩이 (Saekong)

A PWA that helps a patient who has just had a kidney transplant: daily medicine and mouth-rinse
checklist, guided breathing exercises, food rules and daily-care rules. The patient is Korean and
may be tired, in pain and not used to apps. It is a real person's medical routine — accuracy
matters more than features.

## Content rules (read before changing any text, time, number or picture)

1. **The hospital handouts are the only authority.** `docs/handouts.md` is the word-for-word
   transcription; the photos are in `docs/handouts/`. Before writing or changing any
   instruction, time, dose, count or duration, open the handout and check it. If the
   transcription and a photo disagree, the photo wins — fix the transcription.
2. **Never assume, and never fill a gap from memory.** If the handouts do not say something:
   - first, leave it out or show the handout's own words;
   - if it is truly needed, search for an authoritative source (the same hospital first, then
     major hospital patient-education pages or the official drug label), and record the source
     in `docs/content-sources.md` in the same change;
   - if no source settles it, do not pick a value. Add it to "Open questions" in
     `docs/content-sources.md` and tell the user it needs to be asked at the ward.
3. **When a source and the handout disagree, the handout wins** (it is the ward's instruction
   for this patient). Note the disagreement in `docs/content-sources.md`.
4. **Do not strengthen or soften wording.** "착용하는 것이 좋습니다" is not "must wear".
   "뱉어 내십시오" is not "never swallow". Keep "약" (about) where the handout has it.
5. **Pacing numbers are not medical content.** Seconds for breathing in and out exist only to
   drive the animation. Keep them in the named constants (`PACE`, `SPIRO_PACE`), keep them
   adjustable, and keep the on-screen note that the handout sets no number of seconds.
6. Deferring to the care team ("ask your nurse", "ask the hospital") is always allowed.
7. Every content change updates `docs/content-sources.md`.

## Language and sound

- The app is Korean only, on screen and in speech. There is no language setting; do not add
  English strings or English speech.
- Korean copy is short, friendly 해요체. One idea per line. Prefer a picture to a sentence.
- **Every spoken sentence lives in `js/say.js`** and follows the content rules above, like
  screen text. A step's `say` is one of those sentences.
- The sentences are recorded with Typecast into `audio/voice/` (voice and settings are at the
  top of `tools/make-voice.mjs`). After changing, adding or removing a sentence, run
  `node tools/make-voice.mjs` and listen to the new recordings — a synthetic voice can misread
  a word. `audio/voice/index.json` maps each sentence, by its exact wording, to its file; a
  sentence with no matching recording is read by the phone's own Korean voice, so speech never
  says something different from `say.js`.
- The Typecast key is `TYPECAST_API` in `.env.local` (git-ignored). It is used only by that
  script. The app never calls Typecast: never put the key in a file the browser loads.
- Beeps are made with Web Audio in `js/player.js` (`sfx`). A step plays its beep first and
  its sentence a moment later (`CUE_GAP`).

## Design

- Simple, modern and cute; the mascot 새콩이 (a kidney bean with a sprout) leads.
  All artwork is original SVG in `js/art.js`. Do not copy characters from other apps.
- Super easy to use: large text (17px base), tap targets of at least 44px, one main action per
  screen, no accounts, no typing.
- Medicine photos come only from the user, as files in `images/meds/` (`img`, `thumb` and
  `shown` in `MEDS`; `shown` is the product name printed under the photo). There is no
  in-app camera. Do not download product photos from the web or swap one for another: a wrong
  pill picture is a safety risk. Before adding or changing a photo, check what it shows
  (imprint, label) against a drug database and record it in `docs/content-sources.md`.
  A medicine without a photo falls back to a drawing labelled as not the real appearance.

## Code

No build step, no dependencies, no backend. Plain HTML, CSS and ES modules; all state is in
`localStorage` under the `sk:` prefix. The only script that is run by hand is the voice
recorder, and only when a spoken sentence changes.

| File | What it holds |
|---|---|
| `index.html` | Shell: header, view, tab bar, overlay |
| `js/app.js` | Schedule, medicines, exercises, all screen wording, screens, actions |
| `js/say.js` | Every spoken sentence |
| `js/art.js` | Mascot and every picture, as inline SVG strings |
| `js/player.js` | Beeps (Web Audio), playback of the recorded voice, the step timer |
| `audio/voice/` | Recorded sentences (MP3) and `index.json`; written by the script below |
| `tools/make-voice.mjs` | Records the sentences in `js/say.js` with Typecast (developer tool, Node 18+) |
| `css/app.css` | All styles and the exercise animations |
| `sw.js` | Offline cache, network-first. Bump `CACHE` when files are added |
| `manifest.webmanifest`, `icons/` | Install metadata. PNG icons are rendered from `icons/icon.svg` |
| `docs/` | Handout photos, transcription, content sources and open questions |

Run it locally (a service worker needs http, not `file://`):

```
python3 -m http.server 8765
```

then open http://127.0.0.1:8765. There are no automated tests. After a change, open every tab
at phone width, run each exercise through to its finish screen, and check the browser console
is clean. Say plainly what was and was not checked — sound and speech can only be checked by ear.

Deployment is on Vercel as a static site: no framework, no build command, output directory is
the repository root.

## Known limits

- Reminder chimes only play while the app is open; there is no push server.
- Open questions that only the ward can answer are listed in `docs/content-sources.md`.
