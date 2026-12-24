// say.js — every sentence the app speaks. Always Korean.
//
// These follow the hospital handouts just like the text on screen (docs/handouts.md):
// keep "약" and "쯤" where the handout has "약" or "가량", and do not add instructions here.
//
// Each line is recorded once with Typecast and saved in audio/voice/. After changing,
// adding or removing a line, run:   node tools/make-voice.mjs
// A line with no recording (or whose wording changed since it was recorded) is read by
// the phone's own Korean voice instead, so the words spoken always match this file.

export const SAY = {
  // deep breathing + coughing (handout sheet 5, "3. 심호흡과 기침연습")
  pose: '반쯤 앉은 자세로 누워, 무릎을 세워요',
  belly: '손으로 아랫배를 받쳐요',
  in1: '코로 숨을 깊이 들이마셔요',
  in: '들이마셔요',
  out1: '입을 오므리고 천천히 내쉬어요',
  out: '내쉬어요',
  precough: '이제 기침을 세 번 해요. 손으로 아랫배를 받쳐요',
  cough: '기침!',

  // inspirometer (handout sheet 5)
  spiroReady: '기구를 입에 물어요',
  spiroIn1: '입으로 숨을 힘껏 들이마셔요',
  spiroIn: '힘껏 들이마셔요',
  spiroOut1: '기구를 입에서 떼고, 아주 천천히 내쉬어요',
  spiroOut: '아주 천천히 내쉬어요',
  spiroRest: '삼십 초쯤 쉬어요',

  // mouth rinses (handout sheet 2, "3. 가그린 방법")
  nysReady: '니스타틴 오 씨씨를 입안에 넣어요',
  nysHold: '입안에 골고루 퍼지게, 약 일 분 동안 머금어요',
  nysDone: '이제 뱉거나 삼켜요',
  hexReady: '헥사메딘 십오 씨씨를 입안에 넣어요',
  hexHold: '약 삼십 초 동안 입안에 머금어요',
  hexDone: '이제 뱉어 내요',

  // interface
  done: '잘했어요!',
  voiceOn: '말로 안내해 드릴게요',
};
