import { GrowthBook } from "@growthbook/growthbook";
import { describe, expect, test } from "vitest";
import { assignVariant, decide, getBucket } from "@/lib/experiment";

const ids = Array.from({ length: 10_000 }, (_, i) => `u_${i.toString(16).padStart(8, "0")}`);
const share = (percent: number, experimentId = "exp-a") =>
  ids.filter((id) => assignVariant(getBucket(id, experimentId), percent) === "treatment").length /
  ids.length;

describe("그룹 배정", () => {
  test("같은 사용자는 몇 번을 계산해도 같은 그룹이다", () => {
    for (const id of ids.slice(0, 200)) {
      const first = assignVariant(getBucket(id, "exp-a"), 50);
      expect(assignVariant(getBucket(id, "exp-a"), 50)).toBe(first);
    }
  });

  test.each([0, 10, 50, 90, 100])("B안 %i%% 설정이 실제 분배에 반영된다", (percent) => {
    // 1만 명이면 표준오차가 최대 0.5%p이므로 2%p는 4배 여유다.
    expect(Math.abs(share(percent) * 100 - percent)).toBeLessThan(2);
  });

  test("실험 ID가 다르면 서로 독립적으로 배정된다", () => {
    const treatedInA = ids.filter((id) => assignVariant(getBucket(id, "exp-a"), 50) === "treatment");
    const alsoInB = treatedInA.filter((id) => assignVariant(getBucket(id, "exp-b"), 50) === "treatment");
    expect(Math.abs(alsoInB.length / treatedInA.length - 0.5)).toBeLessThan(0.03);
  });

  test("GrowthBook SDK와 같은 그룹을 낸다", () => {
    for (const id of ids.slice(0, 1000)) {
      const sdk = new GrowthBook({ attributes: { id } });
      const result = sdk.run({
        key: "exp-a",
        variations: ["control", "treatment"],
        weights: [0.7, 0.3],
        hashVersion: 2,
      });
      expect(result.inExperiment).toBe(true);
      expect(assignVariant(getBucket(id, "exp-a"), 30)).toBe(result.value);
      sdk.destroy();
    }
  });
});

describe("화면 결정", () => {
  test("플래그가 켜져 있고 배정됐을 때만 배정된 화면을 그린다", () => {
    expect(decide("treatment", "on")).toEqual({ rendered: "treatment", reason: "assigned" });
    expect(decide("control", "on")).toEqual({ rendered: "control", reason: "assigned" });
  });

  test.each(["off", "timeout", "error"] as const)("플래그가 %s이면 B 배정이어도 기본 화면이다", (flag) => {
    expect(decide("treatment", flag)).toEqual({ rendered: "control", reason: flag });
  });

  test("실험 대상이 아니면 기본 화면이다", () => {
    expect(decide(null, "on")).toEqual({ rendered: "control", reason: "not_eligible" });
  });
});
