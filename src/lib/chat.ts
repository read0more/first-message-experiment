// 가상의 채팅 서비스. 실제 AI API 대신 준비된 답장을 돌려준다.

export const CHARACTER = {
  name: "연우",
  role: "새벽우체국 야간 창구",
  greeting: [
    "어서 오세요. 새벽우체국 야간 창구의 연우예요.",
    "여기는 부치지 못한 말을 맡아 두는 곳이에요. 천천히 말씀하셔도 괜찮아요.",
  ],
};

export const SUGGESTIONS = [
  { id: "letter", text: "부치지 못한 편지가 하나 있어요" },
  { id: "today", text: "오늘 있었던 일을 말하고 싶어요" },
  { id: "why-night", text: "왜 새벽에만 문을 열어요?" },
];

const REPLIES: [RegExp, string][] = [
  [/편지|부치지/, "받는 분 이름은 비워 두셔도 돼요. 첫 줄에 뭐라고 적으셨는지만 들려주실래요?"],
  [/오늘|하루|있었던/, "그럼 오늘 날짜로 소인부터 찍어 둘게요. 아침부터 차례대로 말씀해 주세요."],
  [/왜|새벽|밤/, "낮에는 다들 할 말이 정리돼 있거든요. 정리되지 않은 말은 이 시간에 오더라고요."],
  [/안녕|반가/, "안녕하세요. 밖이 꽤 춥죠? 난로 옆자리가 비어 있어요."],
  [/고마|감사/, "별말씀을요. 맡겨 주신 이야기는 잘 보관해 둘게요."],
];

const FALLBACK_REPLIES = [
  "잘 받았어요. 조금 더 들려주시면 알맞은 봉투를 찾아볼게요.",
  "그 말, 오래 들고 계셨던 것 같아요. 언제부터였어요?",
  "창구 문은 해가 뜰 때까지 열려 있어요. 이어서 말씀하셔도 돼요.",
];

export function replyTo(text: string, turn: number): string {
  const matched = REPLIES.find(([pattern]) => pattern.test(text));
  return matched ? matched[1] : FALLBACK_REPLIES[turn % FALLBACK_REPLIES.length];
}

/** 메시지 전송 API를 대신한다. 실패는 제어 패널에서 켤 수 있다. */
export function requestSend(shouldFail: boolean): Promise<void> {
  return new Promise((resolve, reject) =>
    setTimeout(() => (shouldFail ? reject(new Error("send failed")) : resolve()), 350),
  );
}
