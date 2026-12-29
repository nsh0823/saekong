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
- Vibration (`buzz` in `js/player.js`) uses the same cue names as `sfx`. It keeps going when
  the sound is muted, so the exercise can be followed in a quiet room. Android only: see
  "Known limits".

## Design

- Simple, modern and cute; the mascot 새콩이 (a kidney bean with a sprout) leads.
  All artwork is original SVG in `js/art.js`, and every small icon is one set in `js/icons.js`:
  use `ic('name')`, not an emoji or a text symbol, on screen. Only the ⚙️ button and the tab bar
  keep emoji. Do not copy characters from other apps.
- Super easy to use: large text (17px base), tap targets of at least 44px, one main action per
  screen, no accounts, no typing (the one exception is the recovery code of the backup).
- Medicine photos come only from the user, as files in `images/meds/` (`img`, `thumb` and
  `shown` in `MEDS`; `shown` is the product name printed under the photo). There is no
  in-app camera. Do not download product photos from the web or swap one for another: a wrong
  pill picture is a safety risk. Before adding or changing a photo, check what it shows
  (imprint, label) against a drug database and record it in `docs/content-sources.md`.
  A medicine without a photo falls back to a drawing labelled as not the real appearance.

## Code

No build step, no dependencies. Plain HTML, CSS and ES modules; all state is in
`localStorage` under the `sk:` prefix. The only script that is run by hand is the voice
recorder, and only when a spoken sentence changes.

The backend is two Vercel Functions. `api/backup.js` keeps an encrypted copy of the records for
a phone that switched 기록 백업 on; it cannot read them, and the recovery code must never be sent to
it or logged. A new kind of record must be added to `RECORDS` or `SETTINGS` in `js/backup.js` (and to
`join` there), or it is not backed up. `api/push.js` sends the push
reminders. It is optional (without its environment variables the app hides the 알림 setting)
and it writes no wording of its own: the phone sends each notification's two lines, built in
`js/app.js` (`pushState`) from the schedule row on screen or the water timer (`waterPush`), so the content rules apply there as
to any screen text. Its keys live only in Vercel's environment variables and `.env.local`.

| File | What it holds |
|---|---|
| `index.html` | Shell: header, view, tab bar, overlay |
| `js/app.js` | Schedule, medicines, exercises, all screen wording, screens, actions |
| `js/say.js` | Every spoken sentence |
| `js/art.js` | Mascot and every picture, as inline SVG strings |
| `js/icons.js` | The small icons, one style, as inline SVG strings |
| `js/water.js` | The pouring animation of the water card |
| `js/player.js` | Beeps (Web Audio), vibration, playback of the recorded voice, the step timer |
| `js/push.js` | Push plumbing on the phone: permission, the push address, telling the server |
| `js/backup.js` | Backup on the phone: recovery code, encryption, sending, restoring |
| `api/backup.js` | Backup server (Vercel Function): one encrypted copy per recovery code |
| `api/push.js` | Push server (Vercel Function): stores each phone's times and ticks, sends what is due when the scheduler calls it |
| `tools/make-push-keys.mjs` | Prints the keys the push server needs (run once; see README, "Push reminders") |
| `tools/dev-server.mjs` | Runs the app locally together with the functions in `api/` (developer tool, Node 22+) |
| `audio/voice/` | Recorded sentences (MP3) and `index.json`; written by the script below |
| `tools/make-voice.mjs` | Records the sentences in `js/say.js` with Typecast (developer tool, Node 18+) |
| `css/app.css` | All styles and the exercise animations |
| `sw.js` | Offline cache, network-first; shows a push reminder and opens the app when it is tapped. Bump `CACHE` when files are added |
| `manifest.webmanifest`, `icons/` | Install metadata. PNG icons are rendered from `icons/icon.svg` |
| `docs/` | Handout photos, transcription, content sources and open questions |

Run it locally (a service worker needs http, not `file://`):

```
python3 -m http.server 8765
```

then open http://127.0.0.1:8765. To try push reminders as well, run
`node tools/dev-server.mjs` instead: it serves the same files and answers `/api/push`.
There are no automated tests. After a change, open every tab
at phone width, run each exercise through to its finish screen, and check the browser console
is clean. Say plainly what was and was not checked — sound and speech can only be checked by ear.

Deployment is on Vercel as a static site: no framework, no build command, output directory is
the repository root. Vercel turns `api/push.js` and `api/backup.js` into functions by itself.

## Known limits

- Reminder chimes only play while the app is open. Push reminders (시간 알림) reach a closed
  app, but only after the setup in README "Push reminders", only if a scheduler calls the tick
  every minute, and never guaranteed: a phone can delay or drop a push. Keep the on-screen
  advice to set a phone alarm for medicine times. On an iPhone push needs the app on the Home
  Screen.
- No vibration on iPhone: Safari has no Vibration API, and since iOS 26.5 a page can no longer
  trigger the system haptic from script. The 진동 setting is hidden where it cannot work.
- Open questions that only the ward can answer are listed in `docs/content-sources.md`.
