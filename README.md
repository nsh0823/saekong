# 새콩이 (Saekong)

A small installable web app (PWA) that helps a patient recover after a kidney transplant.

- **오늘** — today's medicines, mouth rinses and meals as a checklist, plus a 1-hour water timer and a jug that fills up with each bottle (330ml, or the size entered), towards 1.5–2 L a day, and a urine log (time and ml)
- **기록** (from 오늘) — what was ticked each day and when, water drunk, urine and breathing sets; kept only on the phone
- **운동** — guided deep breathing, coughing and inspirometer practice, drawn in the posture the handout describes, with animation, countdown, beeps, vibration (Android) and a recorded Korean voice
- **약** — one card per medicine and rinse, with a photo of each and rinse timers
- **음식** — the low-microbial diet in pictures
- **생활** — mask, hand washing, visitors, water

Korean only. Works offline once opened. Nothing leaves the phone, unless 시간 알림 (push
reminders) is switched on: then the schedule times, the water timer's times and today's ticks are kept on the app's
push server (see [Push reminders](#push-reminders)); or 기록 백업 is switched on: then an encrypted copy of the
records is kept there too (see [Backup](#backup)).

## Run locally

```
python3 -m http.server 8765
```

Open http://127.0.0.1:8765. That is enough for everything except push reminders; to run those
too, use `node tools/dev-server.mjs` instead (same address, Node 22+).

## Voice

The spoken sentences are in `js/say.js` and are recorded with [Typecast](https://typecast.ai)
into `audio/voice/`. After changing a sentence, put `TYPECAST_API=…` in `.env.local` and run:

```
node tools/make-voice.mjs
```

The voice is chosen at the top of that script (`--all` records everything again with a new
voice). Without a recording the phone's own Korean voice reads the sentence.

## Deploy

Static site, no build. On Vercel: import the repository, framework preset "Other", leave the
build command empty, output directory `.`.

## Push reminders

Optional. Without the setup below the app works as before and the 알림 setting is not shown.

A reminder is a notification at each clock time on the schedule, sent while the app is closed.
`api/push.js` is the whole server: one Vercel Function, no dependencies. A phone that switches
시간 알림 on gives it a push address, its schedule times, the open water bottle's
two alert times and what is ticked today; the server
sends nothing for a row that is already ticked. No name or account is stored.

Setup, once:

1. **Keys.** Run `node tools/make-push-keys.mjs` and add the three lines it prints
   (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`) to the Vercel project's
   environment variables. Do not commit them.
2. **Store.** In the Vercel project: Storage → Upstash for Redis → create (the free plan is
   enough) and connect it to the project. That sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
3. **Deploy again**, so the function sees the variables.
4. **Scheduler.** Something must call the tick once a minute:
   `GET https://<the app>/api/push` with the header `Authorization: Bearer <CRON_SECRET>`.
   - Vercel Pro: add `vercel.json` with
     `{ "crons": [{ "path": "/api/push", "schedule": "* * * * *" }] }`. Vercel sends the
     header by itself.
   - Vercel Hobby: its cron runs once a day, at some point within the hour, and a
     once-a-minute schedule fails the deployment. Use an outside scheduler that can send a
     header (cron-job.org, for example).
5. **On the phone:** ⚙️ 설정 → 알림 → 시간 알림. An iPhone must first add the app to the Home
   Screen (iOS 16.4 or newer) and switch it on from there.

The tick sends what came due in the last 30 minutes and was not sent yet, so a late call still
delivers. Push is best-effort: a phone can delay or drop a notification, which is why the app
still tells the patient to set a phone alarm for medicine times.

## Backup

Optional, and off until the patient switches it on (⚙️ 설정 → 기록 백업). It needs only step 2
of the push setup (the Upstash store); without it the setting is not shown.

`js/backup.js` encrypts the records and settings on the phone and sends them to `api/backup.js`
after each change. The patient gets a 16-character recovery code. The code opens the copy after the
app was deleted or on a new phone, and it is never sent to the server: **if both the app and the code
are lost, nobody can bring the records back.** The copies have no expiry. Keep **eviction switched
off** for the database in the Upstash console, or a full store could drop one.

One phone backs up at a time. Restoring on a second phone stops the first, which says so on its
오늘 tab.

**보호자 보기** (⚙️ 설정, on a relative's phone) shows the patient's latest copy with the same code. It only
reads: the patient's backup goes on, and only the code is kept on the relative's phone. The code itself
can still restore or take over the backup, so it is for trusted people only.

## Content

Everything the app tells the patient comes from the hospital handouts in
[docs/handouts.md](docs/handouts.md). Sources for the few outside facts, and the questions
still to be asked at the ward, are in [docs/content-sources.md](docs/content-sources.md).

This app is a helper, not medical advice. The care team's instructions always come first.
