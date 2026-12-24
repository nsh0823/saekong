# 새콩이 (Saekong)

A small installable web app (PWA) that helps a patient recover after a kidney transplant.

- **오늘** — today's medicines, mouth rinses and meals as a checklist, plus a 1-hour water timer
- **운동** — guided deep breathing, coughing and inspirometer practice with animation, countdown, beeps and Korean voice
- **약** — one card per medicine and rinse, with rinse timers and a place for a photo of the patient's own medicine
- **음식** — the low-microbial diet in pictures
- **생활** — mask, hand washing, visitors, water

Korean by default, English optional. Works offline once opened. Nothing leaves the phone.

## Run locally

```
python3 -m http.server 8765
```

Open http://127.0.0.1:8765.

## Deploy

Static site, no build. On Vercel: import the repository, framework preset "Other", leave the
build command empty, output directory `.`.

## Content

Everything the app tells the patient comes from the hospital handouts in
[docs/handouts.md](docs/handouts.md). Sources for the few outside facts, and the questions
still to be asked at the ward, are in [docs/content-sources.md](docs/content-sources.md).

This app is a helper, not medical advice. The care team's instructions always come first.
