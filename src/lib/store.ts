import { create } from "zustand";
import { CHARACTER, replyTo, requestSend, SUGGESTIONS } from "./chat";
import type { DataMode, EventName, TrackedEvent } from "./events";
import {
  assignVariant,
  decide,
  EXPERIMENT,
  getBucket,
  variantLabel,
  type Decision,
  type Variant,
} from "./experiment";
import { loadFlag, type FlagResponse } from "./flag";
import type { SampleSize, ScenarioId } from "./simulation";

// ---------------------------------------------------------------- 상태의 모양

export interface Config {
  flagEnabled: boolean;
  flagResponse: FlagResponse;
  treatmentPercent: number;
  sendFails: boolean;
  /** 이벤트는 저장됐지만 응답이 끊긴 상황. 같은 이벤트를 다시 보낸다. */
  ackLost: boolean;
}

export const DEFAULT_CONFIG: Config = {
  flagEnabled: true,
  flagResponse: "normal",
  treatmentPercent: EXPERIMENT.treatmentPercent,
  sendFails: false,
  ackLost: false,
};

export interface Message {
  id: string;
  from: "me" | "character";
  text: string;
  status: "sending" | "sent" | "failed";
  suggestionId?: string;
  edited?: boolean;
}

export interface Assignment {
  variant: Variant;
  bucket: number;
  treatmentPercent: number;
  source: "hash" | "override";
}

export interface User {
  id: string;
  mode: DataMode;
  /** A/B를 직접 고른 체험이면 그 그룹 */
  forced: Variant | null;
  assignment: Assignment | null;
  firstEnteredAt: number | null;
  entries: number;
  /** 입력창을 한 번이라도 봤는가. 이미 본 사용자는 신규 사용자가 아니므로 새로 배정하지 않는다. */
  seenComposer: boolean;
  /** 이미 기록한 1회성 이벤트 */
  recorded: EventName[];
  messages: Message[];
}

export interface Room {
  status: "lobby" | "deciding" | "ready";
  entryId: string;
  enteredAt: number;
  decision: Decision | null;
  /** 진입할 때 적용한 플래그 설정. 이후 설정이 바뀌어도 이 방의 화면은 유지한다. */
  flag: Pick<Config, "flagEnabled" | "flagResponse"> | null;
  readyLogged: boolean;
  exposureChecked: boolean;
}

export interface DebugEntry {
  id: string;
  at: string;
  kind: "중복 차단" | "플래그" | "노출 제외" | "통계 분리" | "전송" | "배정";
  message: string;
  userId: string;
}

export type ToolTab = "lab" | "results" | "decisions";

interface TourSnapshot {
  config: Config;
  currentId: string;
  homeId: string;
  room: Room;
  draft: string;
  draftSuggestionId: string | null;
  tab: ToolTab;
  view: "chat" | "tools";
  simulation: AppState["simulation"];
}

interface AppState {
  booted: boolean;
  introOpen: boolean;
  config: Config;
  users: Record<string, User>;
  currentId: string;
  /** 무작위 배정 모드로 돌아갈 때 다시 열 사용자 */
  homeId: string;
  room: Room;
  draft: string;
  draftSuggestionId: string | null;
  typingFor: string | null;
  events: TrackedEvent[];
  debug: DebugEntry[];
  reloadCheck: { userId: string; before: Variant | null } | null;
  tab: ToolTab;
  /** 모바일에서 보여줄 화면 */
  view: "chat" | "tools";
  simulation: { scenario: ScenarioId; size: SampleSize; seed: number };
  tour: TourSnapshot | null;
}

const LOBBY: Room = {
  status: "lobby",
  entryId: "",
  enteredAt: 0,
  decision: null,
  flag: null,
  readyLogged: false,
  exposureChecked: false,
};

const initialState: AppState = {
  booted: false,
  introOpen: false,
  config: DEFAULT_CONFIG,
  users: {},
  currentId: "",
  homeId: "",
  room: LOBBY,
  draft: "",
  draftSuggestionId: null,
  typingFor: null,
  events: [],
  debug: [],
  reloadCheck: null,
  tab: "lab",
  view: "chat",
  simulation: { scenario: "improved", size: 10_000, seed: 1 },
  tour: null,
};

export const useStore = create<AppState>()(() => initialState);
const { getState: get, setState: set } = useStore;

export const useCurrentUser = () => useStore((s): User | undefined => s.users[s.currentId]);

const isDefaultConfig = (config: Config) =>
  (Object.keys(DEFAULT_CONFIG) as (keyof Config)[]).every((k) => config[k] === DEFAULT_CONFIG[k]);

const updateUser = (id: string, patch: (user: User) => Partial<User>) =>
  set((s) => (s.users[id] ? { users: { ...s.users, [id]: { ...s.users[id], ...patch(s.users[id]) } } } : s));

// ---------------------------------------------------------------- 저장

// portfolio 등 같은 github.io 주소를 쓰는 다른 페이지와 저장소를 공유하므로 이름을 구분한다.
const STORAGE_KEY = "first-message-experiment:v1";
const SESSION_KEY = "first-message-experiment:session";
const RELOAD_KEY = "first-message-experiment:reload-check";

function save(state: AppState, previous: AppState) {
  const persisted = ["config", "users", "currentId", "homeId", "events", "debug", "introOpen", "tour"] as const;
  if (persisted.every((key) => state[key] === previous[key])) return;
  // 투어 상태는 저장하지 않는다. 투어 도중 새로고침해도 투어 전 상태로 돌아간다.
  if (!state.booted || state.tour) return;
  const { config, users, currentId, homeId, events, debug, introOpen } = state;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ config, users, currentId, homeId, events, debug, introSeen: !introOpen }),
    );
  } catch {
    // 저장이 막힌 브라우저(비공개 모드, 용량 초과)에서도 현재 화면은 계속 동작한다.
  }
}
useStore.subscribe(save);

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
  } catch {
    return null;
  }
}

/** 탭을 닫을 때까지 유지되는 세션 ID */
function getSessionId(): string {
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (saved) return saved;
    const id = `s_${crypto.randomUUID().slice(0, 8)}`;
    sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return "s_unavailable";
  }
}

// ---------------------------------------------------------------- 계측

function log(kind: DebugEntry["kind"], message: string, userId = get().currentId) {
  const entry: DebugEntry = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    kind,
    message,
    userId,
  };
  set((s) => ({ debug: [...s.debug.slice(-199), entry] }));
}

/** 수집 서버를 대신한다. event_id가 같으면 두 번째부터 버리므로 재전송해도 한 번만 남는다. */
export function collect(event: TrackedEvent): "stored" | "duplicate" {
  if (get().events.some((e) => e.event_id === event.event_id)) {
    log("중복 차단", `${event.event_name}이 같은 event_id로 다시 도착해 버렸습니다.`, event.anonymous_user_id);
    return "duplicate";
  }
  set((s) => ({ events: [...s.events, event] }));
  return "stored";
}

function send(event: TrackedEvent) {
  collect(event);
  if (!get().config.ackLost) return;
  log("전송", `${event.event_name}의 응답이 유실돼 같은 event_id로 재전송합니다.`, event.anonymous_user_id);
  setTimeout(() => {
    // 재전송 전에 투어가 끝나거나 초기화됐으면 이미 사라진 사용자다.
    if (get().users[event.anonymous_user_id]) collect(event);
  }, 500);
}

function track(
  userId: string,
  name: EventName,
  properties: TrackedEvent["properties"] = {},
  { once = false } = {},
) {
  const user = get().users[userId];
  if (!user) return;
  if (once) {
    if (user.recorded.includes(name)) {
      log("중복 차단", `${name}은 이 사용자에게 이미 기록해 다시 남기지 않았습니다.`, userId);
      return;
    }
    updateUser(userId, (u) => ({ recorded: [...u.recorded, name] }));
  }
  const { room, currentId } = get();
  send({
    event_id: crypto.randomUUID(),
    event_name: name,
    experiment_id: EXPERIMENT.id,
    variant: user.assignment?.variant ?? null,
    rendered_variant: userId === currentId ? (room.decision?.rendered ?? null) : null,
    anonymous_user_id: userId,
    session_id: getSessionId(),
    timestamp: new Date().toISOString(),
    data_mode: user.mode,
    properties,
  });
}

// ---------------------------------------------------------------- 사용자

function createUser(mode: DataMode, forced: Variant | null = null): string {
  const id = `u_${crypto.randomUUID().slice(0, 8)}`;
  const user: User = {
    id,
    mode,
    forced,
    assignment: null,
    firstEnteredAt: null,
    entries: 0,
    seenComposer: false,
    recorded: [],
    messages: CHARACTER.greeting.map((text, i) => ({
      id: `greeting-${i}`,
      from: "character",
      text,
      status: "sent",
    })),
  };
  set((s) => ({ users: { ...s.users, [id]: user } }));
  return id;
}

function switchTo(userId: string, options?: EnterOptions) {
  recordLeave();
  set({
    currentId: userId,
    room: LOBBY,
    draft: "",
    draftSuggestionId: null,
    reloadCheck: null,
  });
  return enterRoom(options);
}

/** 새 사용자를 만들어 무작위 배정을 받게 한다. */
export function newUser(options?: EnterOptions) {
  const { tour, config } = get();
  const id = createUser(tour ? "tour" : isDefaultConfig(config) ? "live" : "sandbox");
  set({ homeId: id });
  return switchTo(id, options);
}

/**
 * 사용자를 실험 통계에서 통째로 뺀다.
 * 이벤트 단위로 빼면 배정(분모)만 남고 전환(분자)이 빠져 전환율이 왜곡된다.
 */
function excludeFromStats(userId: string, message: string) {
  if (get().users[userId]?.mode !== "live") return;
  updateUser(userId, () => ({ mode: "sandbox" }));
  log("통계 분리", message, userId);
}

function excludeIfManipulated(userId: string) {
  if (isDefaultConfig(get().config)) return;
  excludeFromStats(
    userId,
    "설정을 바꿔서 이 사용자의 이벤트를 모두 실험 통계에서 뺐습니다. 설정을 되돌려도 다시 넣지 않습니다.",
  );
}

/** A/B를 직접 고른다. 원래 사용자를 건드리지 않도록 체험용 사용자를 따로 만든다. */
export function forceVariant(variant: Variant) {
  const id = createUser(get().tour ? "tour" : "forced", variant);
  const entered = switchTo(id);
  log("통계 분리", `${variantLabel(variant)}안을 직접 골라 별도 사용자로 체험합니다. 실험 통계에 넣지 않습니다.`);
  return entered;
}

export function backToRandom() {
  const { homeId, users } = get();
  return users[homeId] ? switchTo(homeId) : newUser();
}

/** 처음 한 번만 그룹을 정하고 저장한다. 이미 배정된 사용자는 enterRoom에서 걸러진다. */
function assignUser(userId: string): Variant {
  const user = get().users[userId];
  const bucket = getBucket(userId, EXPERIMENT.id);
  const { treatmentPercent } = get().config;
  const assignment: Assignment = {
    variant: user.forced ?? assignVariant(bucket, treatmentPercent),
    bucket,
    treatmentPercent,
    source: user.forced ? "override" : "hash",
  };
  updateUser(userId, () => ({ assignment }));
  track(
    userId,
    "experiment_assigned",
    { bucket, treatment_percent: treatmentPercent, assignment_source: assignment.source },
    { once: true },
  );
  return assignment.variant;
}

// ---------------------------------------------------------------- 채팅방

interface EnterOptions {
  /** 배정은 받았지만 입력창을 보기 전에 나가는 상황을 만든다. */
  leaveBeforeRender?: boolean;
}

export async function enterRoom({ leaveBeforeRender = false }: EnterOptions = {}) {
  const { currentId: userId, config } = get();
  excludeIfManipulated(userId);
  const entryId = crypto.randomUUID();
  const enteredAt = Date.now();
  const { flagEnabled, flagResponse } = config;

  set({ room: { ...LOBBY, status: "deciding", entryId, enteredAt, flag: { flagEnabled, flagResponse } } });
  updateUser(userId, (u) => ({
    entries: u.entries + 1,
    firstEnteredAt: u.firstEnteredAt ?? enteredAt,
  }));
  const { entries } = get().users[userId];
  track(userId, "chat_room_entered", { entry_number: entries, is_first_entry: entries === 1 });

  const isCurrent = () => get().room.entryId === entryId;
  const flag = await loadFlag({
    enabled: flagEnabled,
    response: flagResponse,
    onLate: (status) => {
      if (isCurrent()) {
        log("플래그", `제한 시간 뒤에 도착한 응답(${status === "on" ? "켜짐" : "꺼짐"})은 이번 화면에 적용하지 않았습니다.`);
      }
    },
  });
  // 기다리는 동안 방을 나갔거나 다른 사용자로 바뀌었다.
  if (!isCurrent()) return;

  const user = get().users[userId];
  // 저장된 그룹이 있으면 그대로 쓴다. 매번 해시를 다시 계산하면 도중에 비율을 바꿨을 때
  // 일부 사용자의 그룹이 바뀐다.
  let assigned = user.assignment?.variant ?? null;
  if (!assigned) {
    if (user.forced) assigned = assignUser(userId);
    else if (flag === "off") log("배정", "실험이 꺼져 있어 이 사용자를 배정하지 않았습니다.");
    else if (user.seenComposer) log("배정", "이미 채팅방을 본 사용자라 신규 사용자 대상 실험에 넣지 않았습니다.");
    else assigned = assignUser(userId);
  } else {
    log("배정", `저장된 ${variantLabel(assigned)} 그룹을 그대로 씁니다. 다시 배정하지 않습니다.`);
  }

  if (leaveBeforeRender) {
    excludeFromStats(userId, "이탈 상황을 일부러 만든 사용자라 실험 통계에서 뺐습니다.");
    log("노출 제외", "화면을 보기 전에 나갔습니다. 노출 이벤트가 없어도 배정된 사용자이므로 분모에는 남습니다.");
    leaveRoom();
    return;
  }

  const decision = decide(assigned, flag);
  set((s) => ({ room: { ...s.room, status: "ready", decision } }));
  updateUser(userId, () => ({ seenComposer: true }));

  if (flag === "timeout" || flag === "error") {
    track(userId, "flag_fallback", { reason: flag, timeout_ms: EXPERIMENT.flagTimeoutMs });
  }
  if (flag !== "on") {
    const why = { off: "꺼져 있어", timeout: "제한 시간 안에 오지 않아", error: "실패해" }[flag];
    log("플래그", `플래그가 ${why} 기본 입력창을 표시했습니다.`);
  }
}

function recordLeave() {
  const { room, currentId, users } = get();
  if (room.status === "lobby") return;
  track(currentId, "chat_room_left", {
    dwell_ms: Date.now() - room.enteredAt,
    sent_messages: sentCount(users[currentId]),
  });
}

export function leaveRoom() {
  recordLeave();
  set({ room: LOBBY, draft: "", draftSuggestionId: null });
}

/** 입력창이 화면에 그려진 뒤 컴포넌트가 호출한다. */
export function composerRendered() {
  const { room, currentId } = get();
  if (room.status !== "ready" || room.readyLogged || !room.decision) return;
  set({ room: { ...room, readyLogged: true } });
  track(currentId, "chat_ready", {
    load_ms: Date.now() - room.enteredAt,
    decision_reason: room.decision.reason,
  });
}

/** 입력창(A) 또는 추천 메시지(B)가 실제로 보였을 때 컴포넌트가 호출한다. */
export function composerVisible() {
  const { room, currentId } = get();
  if (room.status !== "ready" || room.exposureChecked || !room.decision) return;
  set({ room: { ...room, exposureChecked: true } });
  const { reason } = room.decision;
  if (reason === "assigned") {
    track(currentId, "experiment_exposure", {}, { once: true });
    return;
  }
  // A 배정 사용자는 같은 화면을 봤더라도 노출로 세지 않는다.
  // B 배정 사용자만 빠지면 노출 기준 비교가 한쪽으로 기운다.
  const why = {
    off: "플래그가 꺼져 있어",
    timeout: "플래그 응답이 늦어",
    error: "플래그 응답이 실패해",
    not_eligible: "실험 대상이 아니어서",
  }[reason];
  log("노출 제외", `${why} 보여준 기본 화면이므로 노출로 기록하지 않았습니다.`);
}

// ---------------------------------------------------------------- 메시지

export const sentCount = (user: User | undefined) =>
  user?.messages.filter((m) => m.from === "me" && m.status === "sent").length ?? 0;

export function setDraft(draft: string) {
  set(draft ? { draft } : { draft, draftSuggestionId: null });
}

/** 추천 메시지는 입력창만 채운다. 전송은 두 그룹 모두 전송 버튼으로만 일어난다. */
export function selectSuggestion(id: string) {
  const suggestion = SUGGESTIONS.find((s) => s.id === id);
  if (!suggestion) return;
  set({ draft: suggestion.text, draftSuggestionId: id });
  track(get().currentId, "suggestion_selected", { suggestion_id: id });
}

export async function sendDraft() {
  const { draft, draftSuggestionId, room, currentId: userId, users } = get();
  const text = draft.trim();
  const busy = users[userId]?.messages.some((m) => m.status === "sending");
  if (!text || busy || room.status !== "ready") return;

  const suggestion = SUGGESTIONS.find((s) => s.id === draftSuggestionId);
  const message: Message = {
    id: crypto.randomUUID(),
    from: "me",
    text,
    status: "sending",
    ...(suggestion && { suggestionId: suggestion.id, edited: suggestion.text !== text }),
  };
  updateUser(userId, (u) => ({ messages: [...u.messages, message] }));
  set({ draft: "", draftSuggestionId: null });
  await submit(userId, message);
}

export async function retryMessage(messageId: string) {
  const { currentId: userId, users } = get();
  const message = users[userId]?.messages.find((m) => m.id === messageId);
  const busy = users[userId]?.messages.some((m) => m.status === "sending");
  if (message?.status !== "failed" || busy) return;
  setMessageStatus(userId, messageId, "sending");
  await submit(userId, message);
}

const setMessageStatus = (userId: string, messageId: string, status: Message["status"]) =>
  updateUser(userId, (u) => ({
    messages: u.messages.map((m) => (m.id === messageId ? { ...m, status } : m)),
  }));

async function submit(userId: string, message: Message) {
  try {
    await requestSend(get().config.sendFails);
  } catch {
    setMessageStatus(userId, message.id, "failed");
    track(userId, "message_send_failed", { error_code: "simulated_network_error" });
    return;
  }
  setMessageStatus(userId, message.id, "sent");

  const user = get().users[userId];
  if (!user) return; // 투어가 끝나 사라진 사용자
  const count = sentCount(user);
  if (count === 1) {
    const elapsed = Date.now() - (user.firstEnteredAt ?? Date.now());
    track(
      userId,
      "first_message_sent",
      {
        elapsed_ms: elapsed,
        within_window: elapsed <= EXPERIMENT.conversionWindowMs,
        used_suggestion: Boolean(message.suggestionId),
        suggestion_edited: message.edited ?? null,
      },
      { once: true },
    );
  } else if (count === 2) {
    track(userId, "second_message_sent", {}, { once: true });
  }

  set({ typingFor: userId });
  setTimeout(() => {
    set((s) => (s.typingFor === userId ? { typingFor: null } : s));
    updateUser(userId, (u) => ({
      messages: [
        ...u.messages,
        { id: crypto.randomUUID(), from: "character", text: replyTo(message.text, count), status: "sent" },
      ],
    }));
  }, 1100);
}

// ---------------------------------------------------------------- 실험 조작

export function configure(patch: Partial<Config>) {
  set((s) => ({ config: { ...s.config, ...patch } }));
  excludeIfManipulated(get().currentId);
}

/** 플래그 설정을 바꿨지만 지금 보고 있는 방에는 아직 적용하지 않은 상태 */
export const hasPendingFlagChange = (s: AppState) =>
  s.room.status !== "lobby" &&
  s.room.flag !== null &&
  (s.room.flag.flagEnabled !== s.config.flagEnabled || s.room.flag.flagResponse !== s.config.flagResponse);

export function reenterRoom() {
  recordLeave();
  set({ draft: "", draftSuggestionId: null });
  return enterRoom();
}

/** 실제로 페이지를 새로고침하고, 돌아온 뒤 같은 그룹인지 비교한다. */
export function reloadAndCheck() {
  const { currentId, users } = get();
  try {
    sessionStorage.setItem(
      RELOAD_KEY,
      JSON.stringify({ userId: currentId, before: users[currentId]?.assignment?.variant ?? null }),
    );
  } catch {}
  window.location.reload();
}

export function resetAll() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {}
  set({ ...initialState, booted: true, view: get().view });
  return newUser();
}

// ---------------------------------------------------------------- 시작과 투어

/** 브라우저에서 한 번만 실행한다. 정적 HTML과 첫 렌더링은 모두 booted: false 상태라 서로 어긋나지 않는다. */
export function boot() {
  if (get().booted) return;
  const saved = readSaved();
  if (!saved?.introSeen) {
    // 첫 방문. 안내를 닫기 전에는 사용자가 채팅방을 보지 못하므로 아직 진입시키지 않는다.
    set({ booted: true, introOpen: true });
    return;
  }
  const { config, users = {}, currentId = "", homeId = "", events = [], debug = [] } = saved;
  set({ booted: true, config: { ...DEFAULT_CONFIG, ...config }, users, currentId, homeId, events, debug });
  if (!users[currentId]) {
    newUser();
    return;
  }
  // 새로고침으로 끊긴 전송은 실패로 바꿔 다시 시도할 수 있게 한다.
  updateUser(currentId, (u) => ({
    messages: u.messages.map((m) => (m.status === "sending" ? { ...m, status: "failed" } : m)),
  }));
  try {
    const check = sessionStorage.getItem(RELOAD_KEY);
    sessionStorage.removeItem(RELOAD_KEY);
    if (check) set({ reloadCheck: JSON.parse(check) });
  } catch {}
  enterRoom();
}

export function handlePageHide() {
  recordLeave();
}

export function explore() {
  set({ introOpen: false });
  if (get().room.status === "lobby") return newUser();
}

export function startTour() {
  const s = get();
  if (s.tour) return;
  const { config, currentId, homeId, room, draft, draftSuggestionId, tab, view, simulation } = s;
  set({
    introOpen: false,
    tour: { config, currentId, homeId, room, draft, draftSuggestionId, tab, view, simulation },
    config: DEFAULT_CONFIG,
    // 원래 사용자의 방은 나간 것이 아니라 잠시 덮어 둔 것이다. 이탈로 기록하지 않는다.
    room: LOBBY,
    tab: "lab",
  });
  return newUser();
}

/** 투어에서 만든 사용자와 기록을 지우고 투어 전 화면으로 돌아간다. */
export function endTour() {
  const { tour, users, events, debug } = get();
  if (!tour) return;
  const isTourUser = (id: string) => users[id]?.mode === "tour";
  set({
    ...tour,
    tour: null,
    users: Object.fromEntries(Object.entries(users).filter(([, u]) => u.mode !== "tour")),
    events: events.filter((e) => !isTourUser(e.anonymous_user_id)),
    debug: debug.filter((d) => !isTourUser(d.userId)),
    typingFor: null,
  });
  // 투어를 시작할 때 방이 아직 준비되지 않았다면 처음부터 다시 들어간다.
  if (!users[tour.currentId]) return newUser();
  if (tour.room.status === "deciding") return enterRoom();
}

/** 테스트에서 매번 깨끗한 상태로 시작하려고 쓴다. */
export const resetStoreForTest = () => set(initialState, true);
