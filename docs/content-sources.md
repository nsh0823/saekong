# Where every piece of content comes from

The handouts in [handouts.md](handouts.md) are the source of truth. This file records
(1) how each screen maps to them, (2) the few things taken from outside sources,
(3) values that are not medical content at all, and (4) questions nobody has answered yet.

Update this file in the same change whenever app content changes.

Last checked against the five photos, sentence by sentence (screen text and `js/say.js`):
2026-12-24. That check tightened six sentences to the printed wording — the quoted "한 시간에
10회 이상" sentence is now the whole printed sentence, "30초쯤" where the sheet has "30초 가량",
"수술 전 준비와 수술 뒤 환자의 노력으로", "예방" instead of "막아 줘요", "내보내는 기분으로", and
"간격을 지켜 규칙적으로" only on the tacrolimus card, where Sheet 3 prints it.

## 1. Screen → handout

| Screen | Handout |
|---|---|
| 오늘: rinse rows and times (7, 9, 11, 1, 3, 7, 11) | Sheet 2, "4. 가그린시간" |
| 오늘: 면역억제제 at 10:00 / 22:00, breakfast 8:00, dinner 18:00 | Sheet 3, FK and Cellcept sections |
| 오늘: prednisolone right after breakfast | Sheet 3, Prednisolone |
| 오늘 / 생활: water timer (1 hour) | Sheet 1 "개봉 후 1시간 이내", Sheet 3 "1시간 이내" |
| 운동: deep breathing + coughing steps, 5 breaths + 3 coughs, "한 시간에 10회 이상" | Sheet 5, "3. 심호흡과 기침연습" |
| 운동: posture picture and its three tags (반쯤 앉기 · 무릎 세우기 · 손은 아랫배), and the first exercise step "반쯤 앉은 자세로 누워 무릎을 세워요" | Sheet 5, "3. 심호흡과 기침연습" steps 1–2: "반좌위로 누워 무릎을 세웁니다", "손으로 아랫배를 지지합니다" |
| Spoken sentences (`js/say.js`) | Same sheets as the screen text they go with. They keep "약" (rinse times) and "쯤" for "30초 가량" |
| 운동: inspirometer steps, 30-second rest | Sheet 5, inspirometer paragraph |
| 약: all five cards | Sheet 2 (rinses), Sheet 3 (pills) |
| 약 / 오늘: medicine photos | Supplied by the user — see "Medicine photos" below |
| 음식 | Sheet 1 |
| 생활 | Sheet 4, plus visitor lines on Sheets 2 and 3 |
| 💡 "왜 하나요?" (운동) | Sheet 5, opening paragraph: "전신마취에는 2가지 단점… 장마비와 폐합병증… 수술후 환자의 노력으로 예방할 수 있습니다" |
| 💡 "면역억제제는 왜 먹나요?" (약) | Sheet 4, "1. 격리요법이란?" (거부반응을 억제하기 위해) and "3. 기타" (평생 복용); Sheet 3 (간격을 지켜서 규칙적으로) |
| 💡 "가글은 왜 하나요?" (약) | Sheet 2, "1. 가그린의 목적" |
| 💡 "저균식이란?" (음식) | Sheet 1, first sentence and "저균식 주의사항" first line |
| 💡 "격리요법이란?" (생활) | Sheet 4, "1. 격리요법이란?" |
| 생활: reasons added to the cards — 상기도 감염이 가장 흔해서 마스크, 면회 제한의 이유, 병원에서는 각별히 조심, 헥사메딘 가글의 목적 | Sheet 4, "2. 방법" (환자, 보호자) and "3. 기타" |

Not in the app, on purpose, because it is for a patient who has already had the operation:

- Sheet 5's pre-surgery items: fasting, bowel prep, hair removal and shower, jewellery,
  clothing, what to bring, and "수술전 충분히 연습하십시오".
- Sheet 5's other drawback of general anesthesia, 장마비: the sheet's only instruction for it
  is the pre-surgery bowel prep, so the app has nothing to tell the patient to do.
- Sheet 4's pre-surgery items: 면역억제제는 수술 2일 전부터, 베타딘 샤워, 락스 방청소.

Everything else on the five sheets is in the app. Topics the sheets do not cover (pain
control, drains, the urinary catheter, discharge teaching) are not in the app either: they
need the ward's own material, not a general source.

Two rows have no printed clock time, so the app does not invent one:

- **Prednisolone** follows the breakfast row ("아침 식사 직후").
- **Lunch** is shown as falling between the 11 AM and 1 PM rinses, because Sheet 2 only says
  "아침과 점심 식간에" (11시) and "점심 식후 양치질 후" (1시).

## 2. From outside the handouts

| What the app says | Source | Why it is there |
|---|---|---|
| The inspirometer is something you breathe **in** from, to lift the **ball** ("부는 것이 아니라… 공을 올리는 것") | Seoul National University Hospital surgery guides: [식도 수술 환자의 수술 안내문](https://www.snuh.org/board/B016/view.do?bbs_no=3587&searchKey=all&searchWord=&pageIndex=1), [폐 수술 환자의 수술 안내문](https://cancer.snuh.org/board/B016/view.do?bbs_no=3604&searchKey=&searchWord=&pageIndex=1), [비디오 흉강경수술 안내문](https://cancer.snuh.org/board/B016/view.do?bbs_no=3586&searchKey=&searchWord=&pageIndex=1) | Same hospital; confirms the device has a ball and is used by inhaling |
| 오늘 / 생활: "하루 목표 1.5~2L", counted in bottles of 330ml until another size is entered (`WATER_GOAL`, `BOTTLE_ML` in `js/app.js`) | **Told to us by the user (2026-12-28)** for this patient; not on any of the five sheets. Compared with [Cleveland Clinic](https://health.clevelandclinic.org/kidney-transplant-recovery) (typically 2 litres a day) and [Imperial College Healthcare NHS](https://imperial.nhs.uk/our-services/kidney-and-transplant/kidney-and-pancreas-transplantation/kidney-transplantation/living-with-a-transplant) (at least 3 litres early on, later 2, then 1.5), both read only as search summaries. They differ by hospital and by time since surgery, so neither replaces the ward's own number — see Open question 10 | The user asked for a daily water total. Sheet 1 says "300cc 생수" for the bottle in hospital; the patient's bottle is 330ml, so the app starts at 330 |
| "마신 양 입력" and "용량 바꾸기": the amount drunk, and the size of the bottle, are entered by the patient (`openAmount`) | Entered, not sourced. The quick picks are a quarter, half and three quarters of the bottle; the size picks (200, 300, 330, 500) and limits (`BOTTLE_RANGE`) are interface only | Asked for by the user (2026-12-28), so any bottle can be counted |
| 오늘 / 기록: "오늘 소변량", the time and ml of each entry and the day's total (`urineCard`, `openUrine` in `js/app.js`) | Entered by the patient, not sourced; the handouts say nothing about urine. The quick picks (100, 200, 300, 400) and the limit (`URINE_RANGE`) are interface only | Asked for by the user (2026-12-29). The app only keeps the numbers: it sets no goal, does not judge an amount, and does not compare it with the water drunk (soup, milk and drips may not be in the water count) — see Open question 13 |
| "목표를 다 채웠어요. 더 마셔도 되는지는 간호사에게 물어봐요" (from 2 L) | Deferring to the care team; no source sets what to do above 2 L | The app does not call 2 L a limit, and does not urge the patient past it |
| "어지러우면 멈추고 쉬어요" on the exercise tab | [Kaiser Permanente — Using a manual incentive spirometer](https://healthy.kaiserpermanente.org/health-wellness/health-encyclopedia/he.abj5949): "If you feel dizzy or like you're going to pass out, stop the exercise and rest." | General safety line; the handouts do not cover it |

### Medicine photos

The five photos in `images/meds/` were supplied by the user (the app's earlier "add your own
photo" button was removed at the same time). They are pictures from Korean drug databases and
still carry those databases' watermarks (약학정보원 KPIC on the three pills, FirstDIS on the two
bottles). Each was matched to its card by what is visible in the photo, and the name printed
under it in the app (`shown` in `MEDS`) was checked as follows:

| File | What the photo shows | Card | How it was identified |
|---|---|---|---|
| `tac.jpg` | White capsule, red print "1mg" and "f 617", 11.1 mm | 타크로리무스 → "프로그랍캡슐 1mg" | [Astellas Korea product information](https://www.astellas.com/kr/system/files/prograf.pdf) and [약학정보원](https://health.kr/drug/A11ABBBBB1685): white hard capsule, mark "1mg / 617"; [drugs.com imprint "1 mg f 617"](https://www.drugs.com/imprints/1-mg-f-617-984.html) = Prograf 1 mg |
| `myc.jpg` | White oblong tablet, "CKD" / "500", 17.1 mm | 마이코페놀레이트 → "마이렙트정 500mg" | [약학정보원, 마이렙트정500mg](https://www.health.kr/drug/2010082400003): 종근당, white oblong film-coated tablet, mark listed as "500CKD". Sheet 3 has "Myrept" highlighted by hand |
| `pred.jpg` | White round tablet, "YH" / "P 5" with a score line, 6.5 mm | 프레드니솔론 → "소론도정 (프레드니솔론 5mg)" | [약학정보원, 소론도정](https://health.kr/drug/A11A4290B0015): 유한양행, prednisolone 5 mg, white round tablet, mark "YHP5" |
| `nys.jpg` | White bottle and box printed "제이티 니스타틴 시럽" | 니스타틴 가글 → "제이티 니스타틴 시럽" | The name is printed on the box in the photo |
| `hex.jpg` | Brown bottle, white cap, green-and-white label | 헥사메딘 가글 → "헥사메딘" | Matched by the user; the label is too small to read in the photo, so no product name or strength is printed in the app |

`*-s.jpg` are close crops of the same photos for the schedule. Because the photos show one
strength of each pill, the 약 tab says: "받은 약이 사진과 다르게 생겼으면, 먹기 전에 간호사에게
물어봐요." (and the same for the rinses, "쓰기 전에", on the 가글 half of the tab).

### Reference video for the posture

The posture picture was added at the user's request, who pointed to a patient-education video,
"신장이식 수술환자의 입원간호교육" ([YouTube](https://www.youtube.com/watch?v=U1d9toZLCoY), 7:33–9:33).
It is an animated video carrying a healthbreeze.com / HiChart watermark — a general
education video, **not** this ward's instruction. It was used only to see how a half-sitting
position in a hospital bed is drawn (head of the bed raised, patient leaning back). Everything
the app says about the posture is the handout's wording.

From that video, deliberately **not** used, because Sheet 5 does not say it:

- "침대 머리를 30~40도 정도 올리고" and "침대 아래를 약간 올린 상태". The app's drawing shows a
  raised bed head but states no angle, and shows no raised bed foot or pillow under the knees.
- "복대를 하고 상처 부위를 지그시 누르면 통증을 덜 느낄 수 있습니다" when coughing. Sheet 5 says
  only "손으로 아랫배를 지지합니다", so the app shows hands on the lower belly and no binder.
- The three-ball device used "다섯 번 … 매 시간마다 15회씩" (five breaths, then rest; 15 an hour). Sheet 5 gives no
  number of inspirometer breaths; the app still sets none (see Open question 5).
- Sitting upright for the breathing device. Sheet 5 gives no posture for the inspirometer, so
  the app does not show one.

### Other sources

Checked and deliberately **not** used, because the handouts do not say it:

- Holding the breath for 2–5 seconds (Kaiser Permanente, Saint Luke's). Sheet 5 has no breath-hold.
- "Do not swallow" for hexamedine. Sheet 2 says only "뱉어 내십시오", so the app says only "spit it out".
  (The Korean label for 0.12% chlorhexidine says rinse-only, not for internal use; the 0.1% wording was not confirmed.)
- The product label for 0.1% chlorhexidine says about 1 minute, twice a day. Sheet 2 says about
  30 seconds, three times a day. **The ward's sheet wins.**
- Any number of deep breaths or inspirometer breaths per hour from other hospitals (7–10 an hour,
  3 every 20 minutes, and so on). They disagree with each other and are not this ward's instruction.

### Search: how many seconds does a deep breath take? (2026-12-24)

Asked by the user. Result: **no source sets seconds for breathing in or out in deep breathing
after surgery** — they say "slowly and deeply" and "slowly", like Sheet 5. What sources do set:

| Source | In | Hold | Out | How many |
|---|---|---|---|---|
| [CHUM Montréal, Breathing exercises after surgery](https://www.chumontreal.qc.ca/sites/default/files/2026-02/1329-1-Breathing-exercises-after-surgery.pdf) (2025) | "slowly and deeply", no seconds | 3 seconds | "slowly… until you have no air left", no seconds | 10 breaths, then cough 2 times; at least once every hour |
| [St George Hospital (NSW), Physiotherapy after surgery](https://www.seslhd.health.nsw.gov.au/sites/default/files/groups/St_George_Hospital/SGH_Documents/Physio-post-op.pdf) | "slow deep", no seconds | 3 seconds | no seconds | 5 breaths, cough or huff twice, repeat; every hour during the day |
| [MedlinePlus, Deep breathing after surgery](https://medlineplus.gov/ency/patientinstructions/000440.htm) (2025) | "slow, deep", no seconds | about 2 to 5 seconds | "gently and slowly", no seconds | 10 to 15 times, or as the provider says |
| [MSK, 폐활량 측정기 사용법](https://www.mskcc.org/ko/cancer-care/patient-education/how-use-your-incentive-spirometer) (inspirometer) | "천천히", no seconds | 3~5초 이상 | "천천히", no seconds | 10 breaths every waking hour |
| [Cleveland Clinic, Pursed-lip breathing](https://my.clevelandclinic.org/health/treatments/9443-pursed-lip-breathing) (a different exercise, for shortness of breath) | 2 seconds, "you don't need to take a deep breath" | none | 4 or more seconds; always longer out than in | 5–10 minutes, 4–5 times a day |
| [MedlinePlus, pursed lip breathing](https://medlineplus.gov/ency/patientinstructions/000053.htm) | 2 counts | "Do not hold your breath" | 4 or more counts | 4 or 5 times a day |

A Korean systematic review ([기본간호학회지 2014;21(4):423-432](https://koreascience.kr/article/JAKO201436351074752.page?lang=ko))
concludes that standardized guidelines for postoperative deep breathing still need study.

What this means for the app:

- The seconds in `PACE` stay pacing only. Nothing above supports 4 and 6 seconds in particular.
- The one timing rule with a source is for pursed-lip breathing out: at least twice as long as
  breathing in. Sheet 5 also has the patient breathe out through pursed lips, slowly, "폐에 있는
  공기를 모두 뱉어 내는 기분으로". The app's speeds were 5·8, 4·6 and 3·4, shorter than that rule;
  on the user's decision (2026-12-24) they are now 5·10, 4·8 and 3·6. This is still pacing, not
  an instruction: the rule comes from a different exercise, and the ward has not been asked.
- Several sources add a breath-hold of about 3 seconds. Sheet 5 has none, so the app has none
  (the handout wins). Worth asking the ward.

## 3. Not medical content (pacing and interface only)

These numbers exist only so the animation and countdown can run. No handout and no source
above sets them. The app says so on the exercise start screens.

| Value | Where | Note |
|---|---|---|
| Seconds to breathe in / out: slow 5·10, medium 4·8, fast 3·6 | `PACE` in `js/app.js` | The patient picks the speed. Out is twice in (see the search above) |
| Inspirometer: 3 seconds in, 6 seconds out | `SPIRO_PACE` | Handout says "힘껏" and "아주 천천히", no seconds |
| 3 seconds per cough, 4–6 second "get ready" steps (6 seconds to take up the posture) | exercise step lists | Interface timing |
| The slope of the bed in the posture drawing | `breathStage` in `js/art.js` | Sheet 5 says "반좌위" and gives no angle; the app prints none |
| Beeps, and the 0.35-second gap between a beep and the spoken sentence | `sfx` in `js/player.js`, `CUE_GAP` in `js/app.js` | Sound design only |
| Vibration patterns (one pulse to breathe in, two to breathe out, and so on) | `BUZZ` in `js/player.js` | Interface only; Android browsers only |
| The recorded voice (Typecast "Seonha", model ssfm-v31) | `tools/make-voice.mjs`, `audio/voice/` | Reads the sentences in `js/say.js` word for word. The recordings were checked by length and loudness only — **they still need to be listened to** |
| Inspirometer session ends when the patient presses 끝내기 (hard stop at 30) | `SPIRO_MAX` | Handout gives no number of repeats |
| "Do this now" window: from 15 minutes before to 90 minutes after a time | `allItems()` | Decides only which card is shown first |
| Push reminder wording: "오전 10시 · 면역억제제" and, under it, "빈속에 · 아침 약" | `pushState` in `js/app.js` | No new content: the time, name and line of the schedule row already on screen (rows in section 1). One per row that has a clock time, the same rows as the in-app chime; none for a row that is ticked or switched off |
| 기록 screen: ticks with the time they were tapped, water, breathing sets | `openRecord` in `js/app.js` | No new content: it lists what the app already kept for that day. It says "체크 안 한 일정", never that something was not taken. Past days use today's schedule times |
| Water alerts: about 10 minutes before the hour is up, and when it is up (in the app, and as a push) | `WATER_WARN_MS`, `WATER_SAY`, `waterPush` in `js/app.js` | The hour is Sheets 1 and 3 ("개봉 후 1시간 이내"). The 10 minutes is our choice of warning time. No "time to drink" reminder: nothing says how to spread the water over the day |
| Push reminder timing: sent at the row's time, up to 30 minutes late if the scheduler was late; kept 1 hour for a phone that is offline | `LATE_MIN`, `PUSH_TTL` in `api/push.js` | Delivery only. A push can be late or lost, so the settings screen keeps the advice to set a phone alarm for medicine times |
| First notification when 시간 알림 is switched on ("알림이 켜졌어요. 일정 시간에 알려 드릴게요.") and the settings notes about push | `HELLO`, `pushSection` in `js/app.js` | Interface only |
| The question shown once when the installed app is opened ("시간에 맞춰 알려 드릴까요?") | `askPush` in `js/app.js` | Interface only. Shown only from the Home Screen, only while the phone has not been asked, and not again after either answer |
| 기록 백업: every sentence in its settings and screens (2026-12-29) | `backupSection`, `openBackupCode`, `watchSection` (보호자 보기) in `js/app.js` | Interface only; no medical text |
| Drawing of the inspirometer with three balls | `spiroStage` in `js/art.js` | SNUH confirms "ball"; the number of balls is not confirmed |
| Small icons beside the rules and foods | `js/icons.js` | Decoration only (2026-12-29: redrawn in one style in place of emoji, same subjects); the words beside them carry the instruction |
| Drawings of pills and bottles | `medArt` in `js/art.js` | Only a fallback for a medicine with no photo; labelled in the app as not the real appearance |

## 4. Open questions (ask the ward; do not guess)

1. **Tacrolimus time.** Sheet 3 prints "10A-10P", with "9시 - 11시" handwritten beside it.
   The app uses the printed 10:00 / 22:00. What does the handwriting mean?
2. **Marks on Sheet 3.** A highlighter mark crosses "FK(=tacrolimus=prograf" and "Myrept" is
   highlighted. Which brands does the patient actually take? (The app lists all brands printed.
   The photos the user supplied are of Prograf 1 mg, Myrept 500 mg and Solondo 5 mg.)
3. **"한 시간에 10회 이상".** Is one 회 a single deep breath, or one full round of
   5 breaths + 3 coughs? The app counts rounds and quotes the sentence without claiming a goal is met.
4. **"생우유".** Does it mean only unpasteurised milk, or ordinary fresh (pasteurised) milk too?
   The app shows the handout's word as printed.
5. **Inspirometer.** How many breaths per session, and how many balls does the ward's device have?
   (The reference video shows a three-ball device and says 5 breaths, 15 times an hour, but it
   is not this ward's instruction.)
6. **Breathing pace.** Does the ward want a breath-hold at the top of each deep breath (other
   hospitals say about 3 seconds), and a particular length for breathing out?
7. **Posture details.** Is there a bed-head angle the ward wants, and should the patient use
   an abdominal binder or press on the wound when coughing? Sheet 5 says only 반좌위, knees up,
   hands supporting the lower belly; the reference video says 30–40° and a binder.
8. **Myrept and food.** Sheet 3 names three mycophenolate brands but gives a food rule only for
   Cellcept (empty stomach recommended) and Myfortic (with or without food). The photo the user
   supplied is Myrept, and "Myrept" is highlighted on the sheet. Which rule applies to Myrept?
   The app shows the sheet's two sentences and says nothing about Myrept.
9. **Medicine photos.** Do the photos match what the patient is actually given — the same
   product and the same strength (1 mg capsule, 500 mg tablet, 5 mg tablet)? Other strengths
   can look different. And which hexamedine product and strength is used: Sheet 2 says 0.1%,
   and the label in the supplied photo cannot be read.
10. **Daily water.** Is 1.5~2L the ward's number for this patient, and does it change as
    recovery goes on? Is 2L an upper limit? Does it include soup, milk and the water taken
    with medicine? The app counts only what is entered on the water card.
11. **Breathing exercise.** How many days after surgery should it go on? Sheet 5 gives no end.
    On the user's decision (2026-12-28, about 4 days after surgery) its card was taken off the
    오늘 tab; the exercise is still on the 운동 tab.
12. **Spreading the water.** Should the patient drink evenly through the day, or stop at some
    hour in the evening? The app gives no reminder to drink until the ward says.
13. **Urine.** From what hour to what hour does the ward count a day's urine, and what amount
    (too little or too much) should be reported straight away? The app counts from midnight to
    midnight and gives no judgement until the ward says.
