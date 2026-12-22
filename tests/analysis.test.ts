import { describe, expect, test } from "vitest";
import { analyze, REQUIRED_PER_GROUP } from "@/lib/analysis";
import { simulate } from "@/lib/simulation";
import { meanDiff, proportionDiff, requiredSampleSize, sampleRatioTest, wilson } from "@/lib/stats";

describe("통계 계산을 문헌 값과 비교", () => {
  test("Wilson 구간: 81/263 (Newcombe 1998)", () => {
    const { low, high } = wilson(81, 263);
    expect(low).toBeCloseTo(0.2553, 4);
    expect(high).toBeCloseTo(0.3662, 4);
  });

  test("비율 차이 구간: 56/70과 48/80 (Newcombe 1998, 방법 10)", () => {
    const { diff, low, high } = proportionDiff(48, 80, 56, 70);
    expect(diff).toBeCloseTo(0.2, 6);
    expect(low).toBeCloseTo(0.0524, 4);
    expect(high).toBeCloseTo(0.3339, 4);
  });

  test("비율이 0이어도 구간을 계산한다", () => {
    const { low, high } = proportionDiff(0, 50, 0, 50);
    expect(low).toBeLessThan(0);
    expect(high).toBeGreaterThan(0);
  });

  test("평균 차이 구간", () => {
    const { diff, low, high } = meanDiff([1, 2, 3, 4, 5], [3, 4, 5, 6, 7]);
    expect(diff).toBe(2);
    expect(high - diff).toBeCloseTo(1.96, 2); // 표준오차가 정확히 1인 예
    expect(diff - low).toBeCloseTo(1.96, 2);
  });

  test("표본 크기: 40%에서 45%를 찾으려면 그룹당 1,534명", () => {
    expect(requiredSampleSize(0.4, 0.05)).toBe(1534);
  });

  test("카이제곱 임계값에서 p값이 맞는다", () => {
    // 자유도 1의 임계값 3.841(p=0.05), 10.828(p=0.001)
    const nB = (chi2: number, n: number) => n / 2 + Math.sqrt((chi2 * n) / 4);
    for (const [chi2, p] of [[3.8415, 0.05], [10.8276, 0.001]]) {
      const b = nB(chi2, 1_000_000);
      expect(sampleRatioTest(1_000_000 - b, b, 50).pValue).toBeCloseTo(p, 5);
    }
  });

  test("같은 52/48이라도 100명이면 정상, 10,000명이면 이상이다", () => {
    expect(sampleRatioTest(52, 48, 50).pValue).toBeGreaterThan(0.5);
    expect(sampleRatioTest(5200, 4800, 50).pValue).toBeLessThan(0.001);
  });
});

describe("판정", () => {
  test.each([
    ["improved", "ship"],
    ["unclear", "unclear"],
    ["slow", "guardrail_fail"],
    ["srm", "srm"],
  ] as const)("10,000명 %s 시나리오는 %s로 판정한다", (scenario, verdict) => {
    expect(analyze(simulate(scenario, 10_000))?.verdict).toBe(verdict);
  });

  test("표본이 부족하면 차이가 커 보여도 승자를 정하지 않는다", () => {
    expect(REQUIRED_PER_GROUP).toBeGreaterThan(500);
    for (const size of [100, 1_000] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        expect(analyze(simulate("improved", size, seed))?.verdict).toBe("underpowered");
      }
    }
  });

  test("배정 비율에 이상이 있으면 전환율이 올라 보여도 판정하지 않는다", () => {
    const result = analyze(simulate("srm", 10_000))!;
    expect(result.primary.low).toBeGreaterThan(0);
    expect(result.verdict).toBe("srm");
  });

  test("정상 배정에서 SRM 오경보가 드물다", () => {
    let alarms = 0;
    for (let seed = 1; seed <= 100; seed++) {
      if (analyze(simulate("unclear", 1_000, seed))!.srm.detected) alarms++;
    }
    expect(alarms).toBeLessThanOrEqual(2);
  });

  test("한 그룹이 비어 있으면 분석하지 않는다", () => {
    expect(analyze([])).toBeNull();
  });
});
