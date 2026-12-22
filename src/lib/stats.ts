// 두 그룹 비교에 필요한 통계 계산. 문헌에 있는 예제 값으로 테스트한다.

export interface Interval {
  diff: number;
  low: number;
  high: number;
}

const Z_95 = 1.959964; // 양측 유의수준 5%
const Z_POWER_80 = 0.841621; // 검정력 80%

/** 비율 하나의 95% Wilson 신뢰구간 */
export function wilson(x: number, n: number): { low: number; high: number } {
  const p = x / n;
  const z2 = Z_95 * Z_95;
  const center = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (Z_95 * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { low: center - half, high: center + half };
}

/**
 * 두 비율의 차이(B - A)와 95% 신뢰구간. Newcombe(1998)의 방법 10.
 * 흔히 쓰는 Wald 구간보다 표본이 작거나 비율이 0에 가까울 때(오류율) 안정적이다.
 */
export function proportionDiff(xA: number, nA: number, xB: number, nB: number): Interval {
  const pA = xA / nA;
  const pB = xB / nB;
  const a = wilson(xA, nA);
  const b = wilson(xB, nB);
  const diff = pB - pA;
  return {
    diff,
    low: diff - Math.hypot(pB - b.low, a.high - pA),
    high: diff + Math.hypot(b.high - pB, pA - a.low),
  };
}

/** 두 평균의 차이(B - A)와 95% 신뢰구간. 분산이 다를 수 있다고 보고 정규 근사를 쓴다. */
export function meanDiff(a: number[], b: number[]): Interval & { meanA: number; meanB: number } {
  const stat = (values: number[]) => {
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1);
    return { mean, se2: variance / values.length };
  };
  const A = stat(a);
  const B = stat(b);
  const diff = B.mean - A.mean;
  const half = Z_95 * Math.sqrt(A.se2 + B.se2);
  return { diff, low: diff - half, high: diff + half, meanA: A.mean, meanB: B.mean };
}

/** 기준 전환율에서 mde(절대값)만큼의 차이를 유의수준 5%, 검정력 80%로 찾는 데 필요한 그룹당 인원 */
export function requiredSampleSize(baseline: number, mde: number): number {
  const p1 = baseline;
  const p2 = baseline + mde;
  const mean = (p1 + p2) / 2;
  const a = Z_95 * Math.sqrt(2 * mean * (1 - mean));
  const b = Z_POWER_80 * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
  return Math.ceil((a + b) ** 2 / mde ** 2);
}

/** 상보 오차 함수. Numerical Recipes의 근사식으로 상대 오차가 1.2e-7보다 작다. */
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const coefficients = [
    -1.26551223, 1.00002368, 0.37409196, 0.09678418, -0.18628806, 0.27886807, -1.13520398,
    1.48851587, -0.82215223, 0.17087277,
  ];
  const poly = coefficients.reduceRight((acc, c) => acc * t + c, 0);
  const result = t * Math.exp(-z * z + poly);
  return x >= 0 ? result : 2 - result;
}

/** 배정 인원이 계획한 비율과 맞는지 보는 카이제곱 적합도 검정(자유도 1) */
export function sampleRatioTest(nA: number, nB: number, treatmentPercent: number) {
  const total = nA + nB;
  const expectedB = (total * treatmentPercent) / 100;
  const expectedA = total - expectedB;
  const chi2 = (nA - expectedA) ** 2 / expectedA + (nB - expectedB) ** 2 / expectedB;
  return { chi2, pValue: erfc(Math.sqrt(chi2 / 2)) };
}
