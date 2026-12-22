import type { Variant } from "./experiment";
import {
  configure,
  DEFAULT_CONFIG,
  forceVariant,
  newUser,
  reenterRoom,
  selectSuggestion,
  sendDraft,
  sentCount,
  setDraft,
  useStore,
  type ToolTab,
  type User,
} from "./store";

type State = ReturnType<typeof useStore.getState>;

export interface TourStep {
  /** 사용자에게 보이는 단계 번호. 한 단계 안에서 강조 위치가 바뀌면 같은 번호를 쓴다. */
  step: number;
  /** 강조할 요소의 data-tour 값 */
  target: string;
  view: "chat" | "tools";
  tab?: ToolTab;
  title: string;
  body: string;
  /** 해 볼 행동. perform과 done이 함께 있으면 행동을 마쳤을 때 자동으로 넘어간다. */
  action?: string;
  /** 기본은 말풍선으로 포커스를 옮긴다. 입력하는 단계에서는 입력창에 둔다. */
  focus?: "element" | "none";
  /** 강조할 요소가 화면 높이에 가까우면 말풍선 자리를 남기도록 한쪽으로 붙인다. */
  block?: ScrollLogicalPosition;
  /** 이 단계를 보여주는 데 필요한 상태를 만든다. 이전 버튼으로 돌아와도 같은 상태가 된다. */
  prepare?: () => unknown;
  done?: (state: State) => boolean;
  /** 직접 하지 않고 넘어갈 때 대신 실행한다. */
  perform?: () => unknown;
}

const current = (s: State): User | undefined => s.users[s.currentId];

/** 원하는 그룹의 체험 사용자가 이미 있으면 그대로 쓰고, 없으면 새로 만든다. */
async function ensurePreview(variant: Variant, usable: (user: User) => boolean) {
  const { config } = useStore.getState();
  const user = current(useStore.getState());
  const flagWasChanged = config.flagEnabled !== DEFAULT_CONFIG.flagEnabled;
  configure(DEFAULT_CONFIG);
  if (user?.forced !== variant || !usable(user)) await forceVariant(variant);
  else if (flagWasChanged) await reenterRoom();
  // 실제 네트워크 문제로 플래그를 못 받아 다른 화면이 나왔다면 한 번만 다시 시도한다.
  if (!tourEnded() && useStore.getState().room.decision?.rendered !== variant) await reenterRoom();
}

/** 기다리는 사이 투어가 끝났으면 남은 동작을 실제 사용자에게 실행하지 않는다. */
const tourEnded = () => useStore.getState().tour === null;

/** 플래그를 끄고 다시 들어와 기본 화면을 보고 있는가. 응답까지 실패했더라도 화면은 같다. */
const seesFlagOff = ({ room }: State) =>
  room.flag?.flagEnabled === false && room.decision?.rendered === "control";

const nothingSent = (user: User) => sentCount(user) === 0;

async function ensureRandomUser() {
  configure(DEFAULT_CONFIG);
  const user = current(useStore.getState());
  if (!user || user.forced) await newUser();
}

async function ensureDraft() {
  await ensurePreview("treatment", nothingSent);
  if (!tourEnded() && !useStore.getState().draft) selectSuggestion("letter");
}

export const TOUR_STEPS: TourStep[] = [
  {
    step: 1,
    target: "hypothesis",
    view: "tools",
    tab: "lab",
    title: "무엇을 확인하는 실험인가요?",
    body: "처음 들어온 사용자는 첫 문장을 고르기 어려울 수 있습니다. A안은 입력창만, B안은 추천 메시지를 함께 보여주고 첫 메시지를 보낸 비율을 비교합니다.",
    prepare: ensureRandomUser,
  },
  {
    step: 2,
    target: "user",
    view: "tools",
    tab: "lab",
    title: "사용자 ID가 그룹을 정합니다",
    body: "ID를 해시하면 0부터 9999 사이의 자리가 나오고, 그 자리가 A와 B 중 어느 구간인지로 그룹이 정해집니다. ID가 같으면 결과도 같아서 새로고침해도 같은 화면을 봅니다.",
    action: "신규 사용자를 몇 번 눌러 자리가 바뀌는 모습을 확인해 보세요.",
    prepare: ensureRandomUser,
  },
  {
    step: 3,
    target: "composer",
    view: "chat",
    title: "A안: 직접 첫 문장 쓰기",
    body: "기존 화면입니다. 무슨 말로 시작할지 스스로 정해야 합니다.",
    action: "아무 말이나 입력해 보내 보세요.",
    focus: "element",
    prepare: () => ensurePreview("control", nothingSent),
    done: (s) => current(s)?.forced === "control" && sentCount(current(s)) > 0,
    perform: () => {
      setDraft("안녕하세요");
      return sendDraft();
    },
  },
  {
    step: 4,
    target: "force",
    view: "tools",
    tab: "lab",
    title: "이제 B안을 볼 차례입니다",
    body: "직접 고른 화면은 별도 사용자로 열립니다. 실험 통계에는 넣지 않습니다.",
    action: "B안 보기를 눌러 보세요.",
    prepare: () => ensurePreview("control", () => true),
    done: (s) => current(s)?.forced === "treatment" && s.room.status === "ready",
    perform: () => forceVariant("treatment"),
  },
  {
    step: 4,
    target: "composer",
    view: "chat",
    title: "B안: 추천 메시지로 시작하기",
    body: "입력창은 A안과 같고 위에 추천 메시지만 더했습니다.",
    action: "추천 메시지 하나를 골라 보세요.",
    prepare: async () => {
      await ensurePreview("treatment", nothingSent);
      if (!tourEnded()) setDraft("");
    },
    done: (s) => current(s)?.forced === "treatment" && s.draftSuggestionId !== null,
    perform: () => selectSuggestion("letter"),
  },
  {
    step: 5,
    target: "composer",
    view: "chat",
    title: "아직 전송하지 않았습니다",
    body: "문구가 입력창에만 들어갔습니다. 고쳐 써도 됩니다. 두 그룹 모두 직접 보내야 전환으로 셉니다.",
    action: "전송을 눌러 보세요.",
    focus: "none",
    prepare: ensureDraft,
    done: (s) => current(s)?.forced === "treatment" && sentCount(current(s)) > 0,
    perform: async () => {
      await ensureDraft();
      if (!tourEnded()) await sendDraft();
    },
  },
  {
    step: 5,
    target: "log",
    view: "tools",
    tab: "lab",
    title: "방금 한 행동이 이렇게 기록됐습니다",
    body: "assigned는 그룹이 정해진 것, exposure는 그 화면이 실제로 보인 것, selected는 추천 문구를 누른 것, first_message_sent가 전환입니다. 배정된 뒤 화면을 못 보고 나가는 사람도 있어 따로 남깁니다.",
    action: "이벤트를 눌러 기록된 이유와 내용을 확인해 보세요.",
    block: "end",
    prepare: async () => {
      const user = current(useStore.getState());
      if (user?.forced === "treatment" && sentCount(user) > 0) return;
      await ensureDraft();
      if (!tourEnded()) await sendDraft();
    },
  },
  {
    step: 6,
    target: "flag",
    view: "tools",
    tab: "lab",
    title: "문제가 생기면 플래그로 끕니다",
    body: "배포하지 않고 기본 화면으로 돌아가는 스위치입니다. 쓰는 중인 화면은 그대로 두고 다음에 들어올 때 적용합니다.",
    action: "플래그를 끄고 다시 들어가서 적용을 눌러 보세요.",
    prepare: () => ensurePreview("treatment", () => true),
    done: seesFlagOff,
    perform: () => {
      configure({ flagEnabled: false });
      return reenterRoom();
    },
  },
  {
    step: 6,
    target: "composer",
    view: "chat",
    title: "기본 입력창으로 돌아왔습니다",
    body: "이 사용자는 여전히 B 그룹이지만 화면은 A안입니다. 채팅은 그대로 쓸 수 있습니다. 플래그 응답이 늦거나 실패해도 같은 화면으로 돌아옵니다.",
    prepare: async () => {
      if (seesFlagOff(useStore.getState())) return;
      await ensurePreview("treatment", () => true);
      if (tourEnded()) return;
      configure({ flagEnabled: false });
      await reenterRoom();
    },
  },
  {
    step: 7,
    target: "results",
    view: "tools",
    tab: "results",
    // 화면보다 긴 카드를 가운데로 맞추면 판정 제목이 위에서 잘린다. 이미 다 보이면 움직이지 않는다.
    block: "nearest",
    title: "전환율이 올라도 바로 출시하지 않습니다",
    body: "가상 데이터입니다. B안의 전환율은 올랐지만 로딩 시간이 허용 범위를 넘었습니다. 핵심 지표만 봤다면 놓쳤을 문제입니다.",
    prepare: () => useStore.setState({ simulation: { scenario: "slow", size: 10_000, seed: 1 } }),
  },
];

export const TOTAL_STEPS = 8;
