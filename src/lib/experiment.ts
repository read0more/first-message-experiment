// 실험군 배정과 화면 결정. 네트워크와 React에 의존하지 않는 순수 함수만 둔다.

export type Variant = "control" | "treatment";

export const EXPERIMENT = {
  id: "first-message-suggestions-v1",
  /** B안에 배정할 비율(%). 나머지는 A안. */
  treatmentPercent: 50,
  /** 첫 진입 후 이 시간 안에 보낸 첫 메시지만 전환으로 센다. 데모용 가정값이다. */
  conversionWindowMs: 10 * 60 * 1000,
  /** 플래그 응답을 기다리는 최대 시간. 넘기면 기본 화면을 그린다. */
  flagTimeoutMs: 1000,
} as const;

export const BUCKET_COUNT = 10_000;

function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return hash >>> 0;
}

/**
 * 사용자를 0~9999 사이의 고정된 자리에 놓는다.
 * 실험 ID를 함께 섞어 실험마다 자리가 독립적으로 정해진다.
 * GrowthBook SDK의 hashVersion 2와 같은 계산이며, 테스트에서 SDK 결과와 대조한다.
 */
export function getBucket(userId: string, experimentId: string): number {
  return fnv1a(String(fnv1a(experimentId + userId))) % BUCKET_COUNT;
}

/** 앞쪽 자리는 A안, 뒤쪽 자리는 B안. */
export function assignVariant(bucket: number, treatmentPercent: number): Variant {
  const controlEnd = (100 - treatmentPercent) * (BUCKET_COUNT / 100);
  return bucket < controlEnd ? "control" : "treatment";
}

export type FlagStatus = "on" | "off" | "timeout" | "error";

export interface Decision {
  /** 실제로 그릴 화면. 배정된 그룹과 다를 수 있다. */
  rendered: Variant;
  reason: "assigned" | "not_eligible" | Exclude<FlagStatus, "on">;
}

/** 배정(누가 어느 그룹인가)과 플래그(지금 켜도 되는가)를 합쳐 화면을 정한다. 기본값은 항상 A안이다. */
export function decide(assigned: Variant | null, flag: FlagStatus): Decision {
  if (flag !== "on") return { rendered: "control", reason: flag };
  if (!assigned) return { rendered: "control", reason: "not_eligible" };
  return { rendered: assigned, reason: "assigned" };
}

export const variantLabel = (variant: Variant | null) =>
  variant === "control" ? "A" : variant === "treatment" ? "B" : "없음";
