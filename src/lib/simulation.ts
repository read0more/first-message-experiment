import type { Subject } from "./analysis";
import { assignVariant, EXPERIMENT, getBucket, type Variant } from "./experiment";

// 결과 분석 화면을 보여주기 위한 가상 데이터. 실제 이벤트 저장소와 섞이지 않도록
// 이벤트를 만들지 않고 분석 함수의 입력(Subject)만 메모리에서 생성한다.

interface GroupModel {
  /** 배정된 사용자 기준 첫 메시지 전송률 */
  send: number;
  /** 입력창을 보기 전에 떠난 비율 */
  leftBeforeExposure: number;
  loadMs: [mean: number, sd: number];
  sendError: number;
  bounce: number;
  firstMessageSec: number;
}

const CONTROL: GroupModel = {
  send: 0.4,
  leftBeforeExposure: 0.02,
  loadMs: [420, 140],
  sendError: 0.02,
  bounce: 0.12,
  firstMessageSec: 52,
};

const TREATMENT: GroupModel = { ...CONTROL, send: 0.46, bounce: 0.105, firstMessageSec: 34 };

export const SCENARIOS = {
  improved: {
    label: "B안 개선",
    note: "추천 메시지가 효과를 내고 다른 지표는 그대로인 상황입니다.",
    treatment: TREATMENT,
    lostAssignments: 0,
  },
  unclear: {
    label: "차이 불분명",
    note: "두 그룹의 실제 전환율이 거의 같은 상황입니다.",
    treatment: { ...TREATMENT, send: 0.402, bounce: 0.12, firstMessageSec: 45 },
    lostAssignments: 0,
  },
  slow: {
    label: "전환 개선, 로딩 악화",
    note: "추천 메시지를 불러오느라 B안의 입력창이 늦게 뜨는 상황입니다.",
    treatment: { ...TREATMENT, loadMs: [830, 260], leftBeforeExposure: 0.08, bounce: 0.135 },
    lostAssignments: 0,
  },
  srm: {
    label: "배정 비율 이상",
    note: "B안에서 메시지를 보내지 않은 사용자의 배정 이벤트가 3명 중 1명꼴로 유실된 상황입니다. 두 그룹의 실제 전환율은 같습니다.",
    treatment: { ...TREATMENT, send: 0.4, bounce: 0.12 },
    lostAssignments: 1 / 3,
  },
} satisfies Record<
  string,
  { label: string; note: string; treatment: GroupModel; lostAssignments: number }
>;

export type ScenarioId = keyof typeof SCENARIOS;
export const SAMPLE_SIZES = [100, 1_000, 10_000] as const;
export type SampleSize = (typeof SAMPLE_SIZES)[number];

/** 시드가 같으면 항상 같은 결과를 내는 난수 생성기(mulberry32) */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function simulate(scenarioId: ScenarioId, size: SampleSize, seed = 1): Subject[] {
  const scenario = SCENARIOS[scenarioId];
  const random = createRandom(seed * 7919 + size);
  const normal = () =>
    Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

  const subjects: Subject[] = [];
  for (let i = 0; i < size; i++) {
    // 가상 사용자도 실제 데모와 같은 배정 함수를 거친다.
    const bucket = getBucket(`sim_${seed}_${i}`, EXPERIMENT.id);
    const variant: Variant = assignVariant(bucket, EXPERIMENT.treatmentPercent);
    const model: GroupModel = variant === "control" ? CONTROL : scenario.treatment;

    const exposed = random() >= model.leftBeforeExposure;
    const converted = exposed && random() < model.send / (1 - model.leftBeforeExposure);
    if (variant === "treatment" && !converted && random() < scenario.lostAssignments) continue;

    const selected = variant === "treatment" && exposed && random() < (converted ? 0.62 : 0.2);
    subjects.push({
      variant,
      exposed,
      converted,
      loadMs: Math.max(80, model.loadMs[0] + model.loadMs[1] * normal()),
      hadSendError: exposed && random() < model.sendError,
      bouncedEarly: !converted && random() < model.bounce / (1 - model.send),
      firstMessageMs: converted ? model.firstMessageSec * 1000 * Math.exp(0.6 * normal()) : null,
      selectedSuggestion: selected,
      sentWithSuggestion: selected && converted && random() < 0.9,
      sentSecond: converted && random() < 0.68,
    });
  }
  return subjects;
}
