"use client";

import { useMemo, type ReactNode } from "react";
import {
  analyze,
  PLAN,
  REQUIRED_PER_GROUP,
  toSubjects,
  type Analysis,
  type Guardrail,
  type VerdictKind,
} from "@/lib/analysis";
import { SAMPLE_SIZES, SCENARIOS, simulate, type ScenarioId } from "@/lib/simulation";
import type { Interval } from "@/lib/stats";
import { useStore } from "@/lib/store";
import { buttonStyle, Segmented, VariantChip } from "./ui";

const int = (n: number) => n.toLocaleString("ko-KR");
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const rate = (n: number) => `${(n * 100).toFixed(2)}%`;
const signed = (n: number, digits = 1) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(digits)}`;
const points = (n: number) => `${signed(n * 100)}%p`;
const ms = (n: number) => `${Math.round(n)}ms`;
const seconds = (n: number | null) => (n === null ? "없음" : `${(n / 1000).toFixed(1)}초`);
const pValue = (p: number) => (p < 0.001 ? "0.001 미만" : p.toFixed(3));

export function Results() {
  const { scenario, size, seed } = useStore((s) => s.simulation);
  const setSimulation = (patch: Partial<ReturnType<typeof useStore.getState>["simulation"]>) =>
    useStore.setState((s) => ({ simulation: { ...s.simulation, ...patch } }));
  const simulated = useMemo(() => analyze(simulate(scenario, size, seed)), [scenario, size, seed]);

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="simulation-title">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id="simulation-title" className="text-lg font-bold">
            결과 분석 연습
          </h2>
          <span className="rounded bg-warn px-2 py-0.5 text-[13px] font-medium text-white">가상 데이터</span>
        </div>
        <p className="mt-1 text-sm text-sub">
          분석 과정을 보여주려고 난수로 만든 숫자입니다. 실제 사용자나 실험의 결과가 아닙니다.
        </p>

        <div className="mt-3 grid gap-3 rounded-xl bg-paper p-4 md:grid-cols-[1.7fr_1fr]">
          <Segmented
            name="scenario"
            legend="상황"
            className="grid grid-cols-2 sm:flex"
            options={(Object.keys(SCENARIOS) as ScenarioId[]).map((id) => ({ value: id, label: SCENARIOS[id].label }))}
            value={scenario}
            onChange={(value) => setSimulation({ scenario: value, seed: 1 })}
          />
          <Segmented
            name="sample-size"
            legend="배정 사용자"
            options={SAMPLE_SIZES.map((n) => ({ value: n, label: `${int(n)}명` }))}
            value={size}
            onChange={(value) => setSimulation({ size: value, seed: 1 })}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-2">
            <p className="text-sm">{SCENARIOS[scenario].note}</p>
            <button type="button" className={buttonStyle} onClick={() => setSimulation({ seed: seed + 1 })}>
              같은 조건으로 다시 뽑기
            </button>
          </div>
        </div>
        {simulated && <Report analysis={simulated} />}
      </section>

      <LiveResults />
      <Method />
    </div>
  );
}

function LiveResults() {
  const events = useStore((s) => s.events);
  const users = useStore((s) => s.users);
  const subjects = useMemo(() => toSubjects(events, (id) => users[id]?.mode), [events, users]);
  const analysis = useMemo(() => analyze(subjects), [subjects]);
  const countA = subjects.filter((s) => s.variant === "control").length;
  const excluded = Object.values(users).filter((u) => u.mode !== "live").length;

  return (
    <section aria-labelledby="live-title" data-testid="live-results">
      <h2 id="live-title" className="text-lg font-bold">
        이 브라우저에서 기록한 데이터
      </h2>
      <p className="mt-1 text-sm text-sub">
        기본 설정에서 무작위로 배정된 사용자만 셉니다. 외부로 전송하지 않으며 다른 방문자의 기록도 없습니다.
      </p>
      <p className="mt-3 rounded-xl bg-paper p-4 text-sm">
        통계에 넣은 사용자는 A <b data-testid="live-a">{countA}</b>명, B{" "}
        <b data-testid="live-b">{subjects.length - countA}</b>명이고, 직접 조작해서 뺀 사용자는{" "}
        <b data-testid="live-excluded">{excluded}</b>명입니다.
        {!analysis && " 그룹마다 2명 이상 모이면 아래에 비교 결과가 나옵니다."}
      </p>
      {analysis && <Report analysis={analysis} />}
    </section>
  );
}

// ---------------------------------------------------------------- 보고서

function verdictText(kind: VerdictKind, { a, b, srm, primary, guardrails }: Analysis): [string, string] {
  const smaller = Math.min(a.assigned, b.assigned);
  const names = (status: Guardrail["status"]) =>
    guardrails.filter((g) => g.status === status).map((g) => g.label).join(", ");
  switch (kind) {
    case "srm":
      return [
        "판정 보류: 배정 비율이 계획과 다릅니다",
        `50:50으로 나눴는데 A ${int(a.assigned)}명, B ${int(b.assigned)}명입니다. 우연히 이만큼 벌어질 확률(p값)은 ${pValue(srm.pValue)}입니다. 전환율이 올라 보여도 배정이나 수집 문제부터 찾아야 합니다.`,
      ];
    case "underpowered":
      return [
        "판정 보류: 표본이 부족합니다",
        `전환율 ${PLAN.mde * 100}%p 차이를 확인하려면 그룹당 ${int(REQUIRED_PER_GROUP)}명이 필요한데 지금은 ${int(smaller)}명입니다. 지금 보이는 차이로 승자를 정하지 않습니다.`,
      ];
    case "unclear":
      return [
        "차이를 확인하지 못했습니다",
        "계획한 표본을 모았지만 신뢰구간에 0이 들어 있습니다. 효과가 없다고 증명된 것은 아니며, 이 실험만으로 B안을 출시할 근거는 없습니다.",
      ];
    case "worse":
      return ["B안의 전환율이 낮습니다", "신뢰구간 전체가 0보다 작습니다. A안을 유지합니다."];
    case "guardrail_fail":
      return [
        "출시 보류: 전환율은 올랐지만 다른 지표가 나빠졌습니다",
        `${names("fail")} 지표가 허용한 폭보다 나빠졌습니다. 원인을 고친 뒤 새 실험으로 다시 확인합니다.`,
      ];
    case "guardrail_unclear":
      return [
        "출시 보류: 가드레일을 더 확인해야 합니다",
        `전환율은 올랐지만 ${names("unclear")} 지표가 허용 범위 안이라고 말할 만큼 구간이 좁지 않습니다.`,
      ];
    case "ship":
      return [
        "B안 출시를 검토할 수 있습니다",
        `전환율 차이의 신뢰구간이 0보다 크고(${points(primary.low)}부터 ${points(primary.high)}까지), 가드레일 지표도 허용 범위 안입니다.`,
      ];
  }
}

function Report({ analysis }: { analysis: Analysis }) {
  const { a, b, srm, primary, guardrails, verdict } = analysis;
  const [title, detail] = verdictText(verdict, analysis);
  const enough = Math.min(a.assigned, b.assigned) >= REQUIRED_PER_GROUP;
  const maxRate = Math.max(a.rate, b.rate, 0.01);

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div data-tour="results" className="rounded-xl bg-paper p-4 md:p-5">
        <div role="status" data-testid="verdict" data-verdict={verdict}>
          <h3 className={`text-xl leading-snug font-bold ${verdict === "ship" ? "text-good" : "text-ink"}`}>
            {title}
          </h3>
          <p className="mt-1.5 max-w-[68ch] text-sm leading-relaxed">{detail}</p>
        </div>

        <div className="mt-5 grid gap-6 md:grid-cols-2">
          <div>
            <h4 className="text-sm font-medium">10분 안에 첫 메시지를 보낸 비율</h4>
            <div className="mt-2 flex flex-col gap-2">
              {(
                [
                  ["control", a],
                  ["treatment", b],
                ] as const
              ).map(([variant, group]) => (
                <div key={variant} className="flex items-center gap-2 text-sm">
                  <VariantChip variant={variant} />
                  <div className="flex-1">
                    <div
                      className={`h-5 rounded-r ${variant === "control" ? "bg-a" : "bg-b"}`}
                      style={{ width: `${(group.rate / maxRate) * 100}%` }}
                    />
                  </div>
                  <span className="w-14 text-right font-medium tabular-nums">{rate(group.rate)}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm">
              차이 <b data-testid="primary-diff">{signed(primary.diff * 100, 2)}%p</b>, A안 대비{" "}
              <b>{signed(primary.relative * 100)}%</b>
            </p>
            <IntervalPlot
              interval={primary}
              reference={PLAN.mde}
              referenceLabel={`목표 ${points(PLAN.mde)}`}
              format={points}
              betterWhen="higher"
            />
          </div>

          <div>
            <h4 className="text-sm font-medium">가드레일 지표</h4>
            <ul className="mt-2 flex flex-col gap-4">
              {guardrails.map((g) => {
                const value = g.key === "loadMs" ? ms : pct;
                const delta = g.key === "loadMs" ? (n: number) => `${signed(n, 0)}ms` : points;
                return (
                  <li key={g.key} data-testid={`guardrail-${g.key}`} data-status={g.status}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                      <span>
                        {g.label}{" "}
                        <span className="text-sub tabular-nums">
                          A {value(g.a)}, B {value(g.b)}
                        </span>
                      </span>
                      <StatusLabel status={g.status} />
                    </div>
                    <IntervalPlot
                      interval={g.interval}
                      reference={g.margin}
                      referenceLabel={`허용 ${delta(g.margin)}`}
                      format={delta}
                      betterWhen="lower"
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl bg-paper p-4">
          <h4 className="text-sm font-medium">데이터 확인</h4>
          <ul className="mt-2 flex flex-col gap-2 text-sm">
            <Check ok={!srm.detected} label="배정 비율(SRM)">
              {srm.detected
                ? `계획한 비율과 다릅니다 (p값 ${pValue(srm.pValue)})`
                : `우연으로 설명되는 범위입니다 (p값 ${pValue(srm.pValue)})`}
            </Check>
            <Check ok={enough} label="표본 수">
              그룹당 {int(REQUIRED_PER_GROUP)}명 필요, 현재 최소 {int(Math.min(a.assigned, b.assigned))}명
            </Check>
          </ul>
          <h4 className="mt-5 text-sm font-medium">분모를 노출 사용자로 바꾸면</h4>
          <p className="mt-1 text-sm leading-relaxed">
            차이가 배정 기준 {points(b.rate - a.rate)}에서 노출 기준{" "}
            <b>{points(b.exposedRate - a.exposedRate)}</b>로 바뀝니다. 화면을 보기 전에 떠난 비율이 A{" "}
            {pct(1 - a.exposed / a.assigned)}, B {pct(1 - b.exposed / b.assigned)}이기 때문입니다. 이 비율이
            그룹마다 다르면 노출 기준 비교는 한쪽에 유리해지므로, 판정에는 배정 기준을 씁니다.
          </p>
        </div>

        <div tabIndex={0} role="region" aria-label="그룹별 수치" className="overflow-x-auto rounded-xl bg-paper p-4">
          <table className="w-full text-sm tabular-nums">
            <caption className="mb-2 text-left font-medium">그룹별 수치</caption>
            <thead>
              <tr className="border-b border-line text-right text-sub">
                <th className="py-1.5 text-left font-normal">지표</th>
                <th className="font-normal">A</th>
                <th className="font-normal">B</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["배정 사용자", int(a.assigned), int(b.assigned)],
                  ["노출 사용자", int(a.exposed), int(b.exposed)],
                  ["첫 메시지 전송 성공", int(a.converted), int(b.converted)],
                  ["첫 메시지까지 걸린 시간(중앙값)", seconds(a.medianFirstMessageMs), seconds(b.medianFirstMessageMs)],
                  ["추천 메시지 선택률", "해당 없음", pct(b.selectionRate)],
                  ["선택 후 전송률", "해당 없음", pct(b.selectedToSentRate)],
                  ["두 번째 메시지 전송률", pct(a.secondRate), pct(b.secondRate)],
                ] as const
              ).map(([label, valueA, valueB]) => (
                <tr key={label} className="border-b border-line/60 text-right last:border-0">
                  <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                    {label}
                  </th>
                  <td className="pl-2 whitespace-nowrap">{valueA}</td>
                  <td className="pl-2 whitespace-nowrap">{valueB}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatusLabel({ status }: { status: Guardrail["status"] }) {
  const [text, color] = {
    pass: ["✓ 허용 범위 안", "text-good"],
    fail: ["✕ 허용 범위 초과", "text-bad"],
    unclear: ["? 판단 보류", "text-warn"],
  }[status];
  return <span className={`text-[13px] font-medium ${color}`}>{text}</span>;
}

function Check({ ok, label, children }: { ok: boolean; label: string; children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <span className={`font-bold ${ok ? "text-good" : "text-bad"}`} aria-label={ok ? "정상" : "문제 있음"}>
        {ok ? "✓" : "✕"}
      </span>
      <span>
        <b className="font-medium">{label}</b> <span className="text-sub">{children}</span>
      </span>
    </li>
  );
}

/** 신뢰구간을 0과 기준값에 견주어 그린다. */
function IntervalPlot({
  interval,
  reference,
  referenceLabel,
  format,
  betterWhen,
}: {
  interval: Interval;
  reference: number;
  referenceLabel: string;
  format: (n: number) => string;
  betterWhen: "higher" | "lower";
}) {
  const reach = Math.max(Math.abs(interval.low), Math.abs(interval.high), Math.abs(reference)) * 1.15;
  const x = (value: number) => `${((value + reach) / (2 * reach)) * 100}%`;
  const label = `차이 ${format(interval.diff)}, 95% 신뢰구간 ${format(interval.low)}부터 ${format(interval.high)}까지, ${referenceLabel}`;

  return (
    <figure className="mt-1.5">
      <div role="img" aria-label={label} title={label} className="relative h-7">
        <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
        <span className="absolute inset-y-0 w-px bg-ink" style={{ left: x(0) }} />
        <span className="absolute inset-y-0 border-l-[1.5px] border-dashed border-sub" style={{ left: x(reference) }} />
        <span
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-ink"
          style={{ left: x(interval.low), right: `calc(100% - ${x(interval.high)})` }}
        />
        <span
          className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full bg-ink ring-2 ring-paper"
          style={{ left: x(interval.diff) }}
        />
      </div>
      <figcaption className="mt-1 flex flex-wrap justify-between gap-x-3 text-xs text-sub tabular-nums">
        <span>
          95% 신뢰구간 {format(interval.low)} ~ {format(interval.high)}
        </span>
        <span>
          실선 0, 점선 {referenceLabel}, {betterWhen === "higher" ? "오른쪽" : "왼쪽"}이 좋음
        </span>
      </figcaption>
    </figure>
  );
}

function Method() {
  return (
    <section aria-labelledby="method-title" className="rounded-xl bg-paper p-4 text-sm leading-relaxed md:p-5">
      <h2 id="method-title" className="text-lg font-bold">
        계산 방법과 가정
      </h2>
      <dl className="mt-3 grid gap-x-8 gap-y-4 md:grid-cols-2 [&_dd]:text-sub [&_dt]:font-medium">
        <div>
          <dt>전환율 차이</dt>
          <dd>
            Newcombe의 방법 10으로 95% 신뢰구간을 구합니다. 사용자 한 명이 한 번만 집계되고 서로 영향을 주지
            않는다고 가정합니다.
          </dd>
        </div>
        <div>
          <dt>표본 수</dt>
          <dd>
            기준 전환율 {PLAN.baseline * 100}%에서 {PLAN.mde * 100}%p 차이를 유의수준 5%, 검정력 80%로 찾는
            조건입니다. 그룹당 {int(REQUIRED_PER_GROUP)}명이 필요합니다.
          </dd>
        </div>
        <div>
          <dt>표본 수와 기간을 미리 정하는 이유</dt>
          <dd>
            결과를 보다가 좋아 보일 때 멈추면 차이가 없는데도 있다고 결론 낼 확률이 5%보다 커집니다. 요일마다 사용
            습관이 다르므로 필요한 인원이 빨리 모여도 주 단위로 채웁니다.
          </dd>
        </div>
        <div>
          <dt>배정 비율 이상(SRM)</dt>
          <dd>
            카이제곱 검정의 p값이 {PLAN.srmThreshold}보다 작으면 이상으로 봅니다. 같은 52:48이라도 100명이면 흔한
            일이고 10,000명이면 이상 신호입니다.
          </dd>
        </div>
        <div>
          <dt>가드레일</dt>
          <dd>
            악화 폭의 신뢰구간이 허용치 안에 모두 들어와야 통과합니다. 허용치(로딩 {PLAN.margins.loadMs}ms, 전송
            오류 {PLAN.margins.sendError * 100}%p, 초기 이탈 {PLAN.margins.bounce * 100}%p)는 데모용 가정입니다.
          </dd>
        </div>
        <div>
          <dt>10분 기준</dt>
          <dd>
            첫 진입 후 10분은 데모를 위한 가정입니다. 실제 서비스에서는 기존 사용자가 첫 메시지를 보내기까지 걸린
            시간의 분포를 보고 정합니다.
          </dd>
        </div>
      </dl>
    </section>
  );
}
