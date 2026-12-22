import { beforeEach, describe, expect, test, vi } from "vitest";
import { analyze, toSubjects } from "@/lib/analysis";
import type { EventName } from "@/lib/events";
import { simulate } from "@/lib/simulation";
import {
  backToRandom,
  boot,
  composerRendered,
  composerVisible,
  configure,
  endTour,
  enterRoom,
  explore,
  forceVariant,
  hasPendingFlagChange,
  newUser,
  resetStoreForTest,
  retryMessage,
  selectSuggestion,
  sendDraft,
  setDraft,
  startTour,
  useStore,
} from "@/lib/store";

const state = () => useStore.getState();
const user = () => state().users[state().currentId];
const names = (id = state().currentId) =>
  state().events.filter((e) => e.anonymous_user_id === id).map((e) => e.event_name);
const countOf = (name: EventName, id?: string) => names(id).filter((n) => n === name).length;
const debugText = () => state().debug.map((d) => d.message).join("\n");
const liveSubjects = () => toSubjects(state().events, (id) => state().users[id]?.mode);

/** 타이머(플래그 지연, 전송, 답장)를 모두 흘려보내며 동작을 끝까지 실행한다. */
async function run(action: () => unknown) {
  const done = Promise.resolve(action());
  await vi.advanceTimersByTimeAsync(5000);
  await done;
}
/** 컴포넌트가 하는 일을 대신한다: 입력창을 그리고, 화면에 보였다고 알린다. */
const show = () => {
  composerRendered();
  composerVisible();
};
async function sendText(text: string) {
  setDraft(text);
  await run(sendDraft);
}
/** 앱을 새로 여는 것과 같다. 메모리는 비우고 저장소만 남긴다. */
async function reopen() {
  const saved = localStorage.getItem("first-message-experiment:v1")!;
  resetStoreForTest();
  localStorage.setItem("first-message-experiment:v1", saved);
  await run(boot);
}

beforeEach(async () => {
  vi.useFakeTimers();
  boot();
  await run(explore);
});

describe("재방문과 배정 유지", () => {
  test("다시 열어도 같은 사용자와 같은 그룹이고 배정을 다시 기록하지 않는다", async () => {
    show();
    const before = user();
    await reopen();
    show();
    expect(user().id).toBe(before.id);
    expect(user().assignment).toEqual(before.assignment);
    expect(countOf("experiment_assigned")).toBe(1);
    expect(countOf("experiment_exposure")).toBe(1);
    expect(countOf("chat_room_entered")).toBe(2);
    expect(debugText()).toContain("experiment_exposure은 이 사용자에게 이미 기록해");
  });

  test("비율을 바꿔도 이미 배정된 사용자의 그룹은 그대로다", async () => {
    const before = user().assignment!.variant;
    configure({ treatmentPercent: before === "control" ? 100 : 0 });
    await run(enterRoom);
    expect(user().assignment!.variant).toBe(before);
    await run(newUser);
    expect(user().assignment!.variant).not.toBe(before);
  });
});

describe("플래그", () => {
  test("꺼져 있으면 신규 사용자를 배정하지 않고 기본 화면으로 채팅할 수 있다", async () => {
    configure({ flagEnabled: false });
    await run(newUser);
    show();
    expect(user().assignment).toBeNull();
    expect(state().room.decision).toEqual({ rendered: "control", reason: "off" });
    await sendText("안녕하세요");
    expect(user().messages.filter((m) => m.from === "me")[0].status).toBe("sent");
    expect(countOf("experiment_assigned")).toBe(0);
    expect(countOf("experiment_exposure")).toBe(0);
  });

  test("꺼진 동안 채팅방을 본 사용자는 다시 켜도 신규 대상 실험에 넣지 않는다", async () => {
    configure({ flagEnabled: false });
    await run(newUser);
    configure({ flagEnabled: true });
    await run(enterRoom);
    expect(user().assignment).toBeNull();
    expect(state().room.decision?.reason).toBe("not_eligible");
  });

  test("배정된 뒤 끄면 배정은 남고 화면만 기본으로 돌아간다. 보고 있던 화면은 재진입 전까지 유지한다", async () => {
    await run(() => forceVariant("treatment"));
    configure({ flagEnabled: false });
    expect(state().room.decision?.rendered).toBe("treatment");
    expect(hasPendingFlagChange(state())).toBe(true);
    await run(enterRoom);
    expect(user().assignment?.variant).toBe("treatment");
    expect(state().room.decision).toEqual({ rendered: "control", reason: "off" });
  });

  test("응답이 제한 시간을 넘기면 기본 화면으로 확정하고 늦은 응답은 무시한다", async () => {
    configure({ flagResponse: "late", treatmentPercent: 100 });
    const entering = newUser();
    await vi.advanceTimersByTimeAsync(900);
    expect(state().room.status).toBe("deciding");
    await vi.advanceTimersByTimeAsync(200);
    await entering;
    show();
    expect(state().room.decision).toEqual({ rendered: "control", reason: "timeout" });
    await vi.advanceTimersByTimeAsync(5000);
    expect(state().room.decision?.rendered).toBe("control");
    expect(user().assignment?.variant).toBe("treatment");
    expect(countOf("flag_fallback")).toBe(1);
    expect(countOf("experiment_exposure")).toBe(0);
    expect(debugText()).toContain("제한 시간 뒤에 도착한 응답(켜짐)은 이번 화면에 적용하지 않았습니다");
  });

  test("제한 시간 안에 늦게 온 응답은 정상 처리한다", async () => {
    configure({ flagResponse: "slow", treatmentPercent: 100 });
    await run(newUser);
    expect(state().room.decision).toEqual({ rendered: "treatment", reason: "assigned" });
  });

  test("응답이 실패하면 배정은 하고 기본 화면을 보여준다", async () => {
    configure({ flagResponse: "error", treatmentPercent: 100 });
    await run(newUser);
    show();
    expect(user().assignment?.variant).toBe("treatment");
    expect(state().room.decision).toEqual({ rendered: "control", reason: "error" });
    expect(countOf("experiment_exposure")).toBe(0);
  });

  test("기다리는 동안 다른 사용자로 바뀌면 이전 응답을 버린다", async () => {
    configure({ flagResponse: "slow" });
    const first = newUser();
    const firstId = state().currentId;
    await vi.advanceTimersByTimeAsync(100);
    const second = newUser();
    await vi.advanceTimersByTimeAsync(5000);
    await Promise.all([first, second]);
    expect(state().users[firstId].assignment).toBeNull();
    expect(user().assignment).not.toBeNull();
  });
});

describe("이벤트 계측", () => {
  test("화면을 보기 전에 나가면 배정만 있고 노출은 없다", async () => {
    await run(() => newUser({ leaveBeforeRender: true }));
    expect(names()).toEqual(["chat_room_entered", "experiment_assigned", "chat_room_left"]);
    expect(state().room.status).toBe("lobby");
  });

  test("노출은 여러 번 알려도 한 번만 남는다", () => {
    show();
    show();
    composerVisible();
    expect(countOf("experiment_exposure")).toBe(1);
  });

  test("추천 메시지를 골라도 전송이나 전환으로 세지 않는다", async () => {
    selectSuggestion("letter");
    await vi.advanceTimersByTimeAsync(5000);
    expect(countOf("suggestion_selected")).toBe(1);
    expect(countOf("first_message_sent")).toBe(0);
    expect(user().messages.some((m) => m.from === "me")).toBe(false);
    await run(sendDraft);
    const sent = state().events.find((e) => e.event_name === "first_message_sent")!;
    expect(sent.properties).toMatchObject({ used_suggestion: true, suggestion_edited: false, within_window: true });
  });

  test("첫 메시지는 한 번만 전환으로 남고 두 번째는 따로 기록한다", async () => {
    await sendText("하나");
    await sendText("둘");
    await sendText("셋");
    expect(countOf("first_message_sent")).toBe(1);
    expect(countOf("second_message_sent")).toBe(1);
  });

  test("전송 버튼을 연달아 눌러도 한 번만 보낸다", async () => {
    setDraft("하나");
    await run(() => Promise.all([sendDraft(), sendDraft()]));
    expect(user().messages.filter((m) => m.from === "me")).toHaveLength(1);
  });

  test("전송에 실패하면 전환으로 세지 않고, 다시 보내 성공하면 한 번 센다", async () => {
    configure({ sendFails: true });
    await sendText("하나");
    expect(countOf("message_send_failed")).toBe(1);
    expect(countOf("first_message_sent")).toBe(0);
    configure({ sendFails: false });
    const failed = user().messages.find((m) => m.status === "failed")!;
    await run(() => retryMessage(failed.id));
    expect(countOf("first_message_sent")).toBe(1);
  });

  test("10분이 지나서 보낸 첫 메시지는 기록하되 전환으로 세지 않는다", async () => {
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    await sendText("늦은 인사");
    expect(countOf("first_message_sent")).toBe(1);
    expect(liveSubjects()[0].converted).toBe(false);
  });

  test("응답이 유실돼 재전송해도 이벤트는 한 번만 저장된다", async () => {
    configure({ ackLost: true });
    await run(newUser);
    const ids = state().events.map((e) => e.event_id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(countOf("experiment_assigned")).toBe(1);
    expect(debugText()).toContain("같은 event_id로 다시 도착해 버렸습니다");
  });

  test("메시지 내용은 이벤트에 남지 않는다", async () => {
    await sendText("비밀 이야기 1234");
    expect(JSON.stringify(state().events)).not.toContain("비밀 이야기");
  });
});

describe("데이터 분리", () => {
  test("강제 체험 사용자는 통계에 없고, 무작위로 돌아오면 원래 사용자다", async () => {
    const home = state().currentId;
    await run(() => forceVariant("treatment"));
    show();
    await sendText("강제");
    expect(liveSubjects()).toHaveLength(1);
    expect(liveSubjects()[0].converted).toBe(false);
    await run(backToRandom);
    expect(state().currentId).toBe(home);
  });

  test("설정을 바꾸면 그 사용자의 이전 이벤트까지 통계에서 빠지고 되돌려도 다시 들어가지 않는다", async () => {
    await sendText("정상 전환");
    expect(liveSubjects()).toHaveLength(1);
    configure({ sendFails: true });
    expect(liveSubjects()).toHaveLength(0);
    configure({ sendFails: false });
    expect(liveSubjects()).toHaveLength(0);
    await run(newUser);
    expect(liveSubjects()).toHaveLength(1);
  });

  test("강제 체험 중에 바꾼 설정은 원래 사용자로 돌아왔을 때도 통계를 오염시키지 않는다", async () => {
    await run(() => forceVariant("control"));
    configure({ flagResponse: "error" });
    await run(backToRandom);
    expect(user().mode).toBe("sandbox");
  });

  test("시뮬레이션은 이벤트를 만들지 않는다", () => {
    const before = state().events;
    analyze(simulate("improved", 1_000));
    expect(state().events).toBe(before);
  });
});

describe("투어", () => {
  test("끝나면 설정, 사용자, 화면이 투어 전으로 돌아가고 투어 기록은 남지 않는다", async () => {
    show();
    await sendText("투어 전 메시지");
    const before = structuredClone({ ...state(), tour: null });

    await run(startTour);
    expect(user().mode).toBe("tour");
    await run(() => forceVariant("treatment"));
    show();
    await sendText("투어 메시지");
    configure({ flagEnabled: false });
    await run(enterRoom);
    await run(endTour);

    const after = structuredClone({ ...state() });
    for (const key of ["config", "users", "currentId", "homeId", "room", "events", "tab", "view"] as const) {
      expect(after[key], key).toEqual(before[key]);
    }
    expect(state().debug.some((d) => !state().users[d.userId])).toBe(false);
  });

  test("투어 도중에는 저장하지 않아 새로고침하면 투어 전 상태로 돌아간다", async () => {
    const home = state().currentId;
    await run(startTour);
    await reopen();
    expect(state().currentId).toBe(home);
    expect(Object.values(state().users).some((u) => u.mode === "tour")).toBe(false);
  });

  test("첫 방문에서 바로 투어를 시작하면 투어가 끝난 뒤에 실제 사용자가 처음 진입한다", async () => {
    localStorage.clear();
    resetStoreForTest();
    boot();
    expect(state().introOpen).toBe(true);
    expect(state().events).toHaveLength(0);
    await run(startTour);
    await run(endTour);
    expect(user().mode).toBe("live");
    expect(user().entries).toBe(1);
  });
});
