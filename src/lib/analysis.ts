import { EXPERIMENT, type Variant } from "./experiment";
import type { DataMode, TrackedEvent } from "./events";
import {
  meanDiff,
  proportionDiff,
  requiredSampleSize,
  sampleRatioTest,
  type Interval,
} from "./stats";

/** 사용자 한 명의 실험 결과. 배정 단위가 사용자이므로 분석 단위도 사용자로 맞춘다. */
export interface Subject {
  variant: Variant;
  exposed: boolean;
  /** 첫 진입 후 10분 안에 첫 메시지 전송 성공 */
  converted: boolean;
  loadMs: number | null;
  hadSendError: boolean;
  bouncedEarly: boolean;
  firstMessageMs: number | null;
  selectedSuggestion: boolean;
  sentWithSuggestion: boolean;
  sentSecond: boolean;
}

/** 실험을 시작하기 전에 정해 두는 값. 결과를 본 뒤에 바꾸지 않는다. */
export const PLAN = {
  baseline: 0.4,
  /** 이보다 작은 개선은 출시할 가치가 없다고 본 최소 차이(절대값) */
  mde: 0.05,
  treatmentPercent: EXPERIMENT.treatmentPercent,
  /** 정상 실험에서 잘못 경고할 확률을 낮추려고 0.05보다 엄격하게 둔다 */
  srmThreshold: 0.001,
  /** 가드레일별로 허용하는 최대 악화 폭 */
  margins: { loadMs: 100, sendError: 0.01, bounce: 0.02 },
};

export const REQUIRED_PER_GROUP = requiredSampleSize(PLAN.baseline, PLAN.mde);

const EARLY_BOUNCE_MS = 10_000;

/** 이벤트를 사용자별 결과로 바꾼다. 통계에 넣는 사용자(live)만 남긴다. */
export function toSubjects(
  events: TrackedEvent[],
  modeOf: (userId: string) => DataMode | undefined,
): Subject[] {
  const byUser = new Map<string, TrackedEvent[]>();
  for (const event of events) {
    // 이벤트에 적힌 data_mode가 아니라 사용자의 현재 상태로 거른다.
    // 중간에 설정을 바꾼 사용자는 이전 이벤트까지 통째로 빠져야 분모와 분자가 함께 맞는다.
    if (modeOf(event.anonymous_user_id) !== "live") continue;
    const list = byUser.get(event.anonymous_user_id) ?? [];
    list.push(event);
    byUser.set(event.anonymous_user_id, list);
  }

  const subjects: Subject[] = [];
  for (const list of byUser.values()) {
    const find = (name: TrackedEvent["event_name"]) => list.find((e) => e.event_name === name);
    const assigned = find("experiment_assigned");
    if (!assigned?.variant) continue;

    const first = find("first_message_sent");
    const left = find("chat_room_left");
    const cameBack = left && list.indexOf(left) < list.findLastIndex((e) => e.event_name === "chat_room_entered");
    subjects.push({
      variant: assigned.variant,
      exposed: Boolean(find("experiment_exposure")),
      converted: first?.properties.within_window === true,
      loadMs: (find("chat_ready")?.properties.load_ms as number | undefined) ?? null,
      hadSendError: Boolean(find("message_send_failed")),
      bouncedEarly: Boolean(
        left && !first && !cameBack && Number(left.properties.dwell_ms) < EARLY_BOUNCE_MS,
      ),
      firstMessageMs: (first?.properties.elapsed_ms as number | undefined) ?? null,
      selectedSuggestion: Boolean(find("suggestion_selected")),
      sentWithSuggestion: first?.properties.used_suggestion === true,
      sentSecond: Boolean(find("second_message_sent")),
    });
  }
  return subjects;
}

export type GuardrailStatus = "pass" | "fail" | "unclear";

export interface Guardrail {
  key: "loadMs" | "sendError" | "bounce";
  label: string;
  a: number;
  b: number;
  interval: Interval;
  margin: number;
  status: GuardrailStatus;
}

export type VerdictKind =
  | "srm"
  | "underpowered"
  | "unclear"
  | "worse"
  | "guardrail_fail"
  | "guardrail_unclear"
  | "ship";

interface GroupSummary {
  assigned: number;
  exposed: number;
  converted: number;
  rate: number;
  exposedRate: number;
  medianFirstMessageMs: number | null;
  selectionRate: number;
  selectedToSentRate: number;
  secondRate: number;
}

export interface Analysis {
  a: GroupSummary;
  b: GroupSummary;
  srm: { chi2: number; pValue: number; detected: boolean };
  primary: Interval & { relative: number };
  guardrails: Guardrail[];
  verdict: VerdictKind;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((x, y) => x - y);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const count = (group: Subject[], key: keyof Subject) => group.filter((s) => s[key] === true).length;
const ratio = (x: number, n: number) => (n ? x / n : 0);

function summarize(group: Subject[]): GroupSummary {
  const converted = count(group, "converted");
  const exposed = count(group, "exposed");
  const selected = count(group, "selectedSuggestion");
  return {
    assigned: group.length,
    exposed,
    converted,
    rate: ratio(converted, group.length),
    exposedRate: ratio(group.filter((s) => s.exposed && s.converted).length, exposed),
    medianFirstMessageMs: median(
      group.flatMap((s) => (s.converted && s.firstMessageMs !== null ? [s.firstMessageMs] : [])),
    ),
    selectionRate: ratio(selected, group.length),
    selectedToSentRate: ratio(count(group, "sentWithSuggestion"), selected),
    secondRate: ratio(count(group, "sentSecond"), group.length),
  };
}

/** 악화 폭의 신뢰구간이 허용치 안에 다 들어오면 통과, 통째로 넘으면 악화, 걸치면 판단 보류. */
function judge(interval: Interval, margin: number): GuardrailStatus {
  if (interval.high < margin) return "pass";
  if (interval.low > margin) return "fail";
  return "unclear";
}

/** 그룹별로 최소 2명은 있어야 분산을 계산할 수 있다. */
export function analyze(subjects: Subject[]): Analysis | null {
  const groupA = subjects.filter((s) => s.variant === "control");
  const groupB = subjects.filter((s) => s.variant === "treatment");
  if (groupA.length < 2 || groupB.length < 2) return null;

  const a = summarize(groupA);
  const b = summarize(groupB);
  const nA = a.assigned;
  const nB = b.assigned;

  const srmTest = sampleRatioTest(nA, nB, PLAN.treatmentPercent);
  const srm = { ...srmTest, detected: srmTest.pValue < PLAN.srmThreshold };
  const primary = proportionDiff(a.converted, nA, b.converted, nB);

  const guardrails: Guardrail[] = [];
  const loads = [groupA, groupB].map((g) => g.flatMap((s) => (s.loadMs === null ? [] : [s.loadMs])));
  if (loads[0].length > 1 && loads[1].length > 1) {
    const load = meanDiff(loads[0], loads[1]);
    guardrails.push({
      key: "loadMs",
      label: "채팅방 로딩 시간",
      a: load.meanA,
      b: load.meanB,
      interval: load,
      margin: PLAN.margins.loadMs,
      status: judge(load, PLAN.margins.loadMs),
    });
  }
  for (const [key, label, field] of [
    ["sendError", "전송 오류를 겪은 사용자", "hadSendError"],
    ["bounce", "초기 이탈률", "bouncedEarly"],
  ] as const) {
    const [xA, xB] = [count(groupA, field), count(groupB, field)];
    const interval = proportionDiff(xA, nA, xB, nB);
    const margin = PLAN.margins[key];
    guardrails.push({
      key,
      label,
      a: xA / nA,
      b: xB / nB,
      interval,
      margin,
      status: judge(interval, margin),
    });
  }

  return {
    a,
    b,
    srm,
    primary: { ...primary, relative: a.rate ? primary.diff / a.rate : 0 },
    guardrails,
    verdict: getVerdict(),
  };

  // 순서가 중요하다. 데이터 품질과 표본 수를 통과하기 전에는 승패를 말하지 않는다.
  function getVerdict(): VerdictKind {
    if (srm.detected) return "srm";
    if (Math.min(nA, nB) < REQUIRED_PER_GROUP) return "underpowered";
    if (primary.high < 0) return "worse";
    if (primary.low <= 0) return "unclear";
    if (guardrails.some((g) => g.status === "fail")) return "guardrail_fail";
    if (guardrails.some((g) => g.status === "unclear")) return "guardrail_unclear";
    return "ship";
  }
}
