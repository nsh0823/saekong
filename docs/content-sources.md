# Where every piece of content comes from

The handouts in [handouts.md](handouts.md) are the source of truth. This file records
(1) how each screen maps to them, (2) the few things taken from outside sources,
(3) values that are not medical content at all, and (4) questions nobody has answered yet.

Update this file in the same change whenever app content changes.

## 1. Screen → handout

| Screen | Handout |
|---|---|
| 오늘: rinse rows and times (7, 9, 11, 1, 3, 7, 11) | Sheet 2, "4. 가그린시간" |
| 오늘: 면역억제제 at 10:00 / 22:00, breakfast 8:00, dinner 18:00 | Sheet 3, FK and Cellcept sections |
| 오늘: prednisolone right after breakfast | Sheet 3, Prednisolone |
| 오늘 / 생활: water timer (1 hour) | Sheet 1 "개봉 후 1시간 이내", Sheet 3 "1시간 이내" |
| 운동: deep breathing + coughing steps, 5 breaths + 3 coughs, "한 시간에 10회 이상" | Sheet 5, "3. 심호흡과 기침연습" |
| 운동: inspirometer steps, 30-second rest | Sheet 5, inspirometer paragraph |
| 약: all five cards | Sheet 2 (rinses), Sheet 3 (pills) |
| 음식 | Sheet 1 |
| 생활 | Sheet 4, plus visitor lines on Sheets 2 and 3 |

Sheet 5's pre-surgery items (fasting, bowel prep, hair removal, what to bring) are **not** in
the app: it is for a patient who has already had the operation.

Two rows have no printed clock time, so the app does not invent one:

- **Prednisolone** follows the breakfast row ("아침 식사 직후").
- **Lunch** is shown as falling between the 11 AM and 1 PM rinses, because Sheet 2 only says
  "아침과 점심 식간에" (11시) and "점심 식후 양치질 후" (1시).

## 2. From outside the handouts

| What the app says | Source | Why it is there |
|---|---|---|
| The inspirometer is something you breathe **in** from, to lift the **ball** ("부는 것이 아니라… 공을 올리는 것") | Seoul National University Hospital surgery guides: [식도 수술 환자의 수술 안내문](https://www.snuh.org/board/B016/view.do?bbs_no=3587&searchKey=all&searchWord=&pageIndex=1), [폐 수술 환자의 수술 안내문](https://cancer.snuh.org/board/B016/view.do?bbs_no=3604&searchKey=&searchWord=&pageIndex=1), [비디오 흉강경수술 안내문](https://cancer.snuh.org/board/B016/view.do?bbs_no=3586&searchKey=&searchWord=&pageIndex=1) | Same hospital; confirms the device has a ball and is used by inhaling |
| "어지러우면 멈추고 쉬어요" on the exercise tab | [Kaiser Permanente — Using a manual incentive spirometer](https://healthy.kaiserpermanente.org/health-wellness/health-encyclopedia/he.abj5949): "If you feel dizzy or like you're going to pass out, stop the exercise and rest." | General safety line; the handouts do not cover it |

Checked and deliberately **not** used, because the handouts do not say it:

- Holding the breath for 2–5 seconds (Kaiser Permanente, Saint Luke's). Sheet 5 has no breath-hold.
- "Do not swallow" for hexamedine. Sheet 2 says only "뱉어 내십시오", so the app says only "spit it out".
  (The Korean label for 0.12% chlorhexidine says rinse-only, not for internal use; the 0.1% wording was not confirmed.)
- The product label for 0.1% chlorhexidine says about 1 minute, twice a day. Sheet 2 says about
  30 seconds, three times a day. **The ward's sheet wins.**
- Any number of deep breaths or inspirometer breaths per hour from other hospitals (7–10 an hour,
  3 every 20 minutes, and so on). They disagree with each other and are not this ward's instruction.

## 3. Not medical content (pacing and interface only)

These numbers exist only so the animation and countdown can run. No handout and no source
above sets them. The app says so on the exercise start screens.

| Value | Where | Note |
|---|---|---|
| Seconds to breathe in / out: slow 5·8, medium 4·6, fast 3·4 | `PACE` in `js/app.js` | The patient picks the speed |
| Inspirometer: 3 seconds in, 6 seconds out | `SPIRO_PACE` | Handout says "힘껏" and "아주 천천히", no seconds |
| 3 seconds per cough, 4–5 second "get ready" steps | exercise step lists | Interface timing |
| Inspirometer session ends when the patient presses 끝내기 (hard stop at 30) | `SPIRO_MAX` | Handout gives no number of repeats |
| "Do this now" window: from 15 minutes before to 90 minutes after a time | `allItems()` | Decides only which card is shown first |
| Drawing of the inspirometer with three balls | `spiroStage` in `js/art.js` | SNUH confirms "ball"; the number of balls is not confirmed |
| Drawings of pills and bottles | `medArt` in `js/art.js` | Labelled in the app as not the real appearance |

## 4. Open questions (ask the ward; do not guess)

1. **Tacrolimus time.** Sheet 3 prints "10A-10P", with "9시 - 11시" handwritten beside it.
   The app uses the printed 10:00 / 22:00. What does the handwriting mean?
2. **Marks on Sheet 3.** A highlighter mark crosses "FK(=tacrolimus=prograf" and "Myrept" is
   highlighted. Which brands does the patient actually take? (The app lists all brands printed.)
3. **"한 시간에 10회 이상".** Is one 회 a single deep breath, or one full round of
   5 breaths + 3 coughs? The app counts rounds and quotes the sentence without claiming a goal is met.
4. **"생우유".** Does it mean only unpasteurised milk, or ordinary fresh (pasteurised) milk too?
   The app shows the handout's word as printed.
5. **Inspirometer.** How many breaths per session, and how many balls does the ward's device have?
6. **Medicine photos.** Real photos of the patient's medicines are still to be added
   (`images/meds/`, `img` field of `MEDS` in `js/app.js`).
