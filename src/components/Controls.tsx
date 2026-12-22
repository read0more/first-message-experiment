"use client";

import type { FlagResponse } from "@/lib/flag";
import {
  backToRandom,
  configure,
  forceVariant,
  hasPendingFlagChange,
  newUser,
  reenterRoom,
  resetAll,
  useCurrentUser,
  useStore,
} from "@/lib/store";
import { buttonStyle, Segmented, Switch } from "./ui";

const FLAG_RESPONSES: { value: FlagResponse; label: string }[] = [
  { value: "normal", label: "정상" },
  { value: "slow", label: "0.6초" },
  { value: "late", label: "2.5초" },
  { value: "error", label: "실패" },
];

export function Controls() {
  const config = useStore((s) => s.config);
  const pending = useStore(hasPendingFlagChange);
  const user = useCurrentUser();
  const disabled = !user;

  return (
    <div className="flex flex-col gap-3">
      <section data-tour="force" className="rounded-xl bg-paper p-4">
        <h3 className="text-sm font-medium">화면 고르기</h3>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {(
            [
              ["무작위", null, () => backToRandom()],
              ["A안 보기", "control", () => forceVariant("control")],
              ["B안 보기", "treatment", () => forceVariant("treatment")],
            ] as const
          ).map(([label, variant, onClick]) => {
            const active = Boolean(user) && user!.forced === variant;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={active ? undefined : onClick}
                className={`min-h-10 rounded-lg border px-1 text-sm font-medium transition-colors ${active ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[13px] text-sub">
          A안이나 B안을 직접 고르면 별도 사용자로 열려 실험 통계에 섞이지 않습니다.
        </p>
      </section>

      <section data-tour="flag" className="rounded-xl bg-paper p-4">
        <Switch
          label="추천 메시지 피처 플래그"
          hint={config.flagEnabled ? "배정된 그룹의 화면을 보여줍니다" : "모두에게 기본 입력창을 보여줍니다"}
          checked={config.flagEnabled}
          onChange={(flagEnabled) => configure({ flagEnabled })}
        />
        <div className="mt-3">
          <Segmented
            name="flag-response"
            legend="플래그 응답 (제한 시간 1초)"
            options={FLAG_RESPONSES}
            value={config.flagResponse}
            onChange={(flagResponse) => configure({ flagResponse })}
          />
        </div>
        {pending && (
          <div role="status" className="rise mt-3 rounded-lg bg-warn/10 p-3 text-[13px]">
            <p>보고 있던 화면은 바꾸지 않았습니다. 다음에 채팅방에 들어올 때 적용됩니다.</p>
            <button type="button" className={`${buttonStyle} mt-2 border-ink`} onClick={() => reenterRoom()}>
              다시 들어가서 적용
            </button>
          </div>
        )}
      </section>

      <section className="rounded-xl bg-paper p-4">
        <label className="block text-sm font-medium" htmlFor="treatment-percent">
          B안 배정 비율{" "}
          <output className="tabular-nums" htmlFor="treatment-percent">
            {config.treatmentPercent}%
          </output>
        </label>
        <input
          id="treatment-percent"
          type="range"
          min={0}
          max={100}
          step={10}
          value={config.treatmentPercent}
          onChange={(event) => configure({ treatmentPercent: Number(event.target.value) })}
          className="mt-2 h-6 w-full accent-ink"
        />
        <p className="mt-1 text-[13px] text-sub">
          새로 배정되는 사용자부터 적용됩니다. 이미 배정된 사용자는 그룹이 바뀌지 않습니다.
        </p>
      </section>

      <section className="rounded-xl bg-paper p-4">
        <h3 className="text-sm font-medium">예외 상황</h3>
        <Switch
          label="메시지 전송 실패"
          checked={config.sendFails}
          onChange={(sendFails) => configure({ sendFails })}
        />
        <Switch
          label="이벤트 응답 유실"
          hint="같은 이벤트를 한 번 더 보냅니다"
          checked={config.ackLost}
          onChange={(ackLost) => configure({ ackLost })}
        />
        <button
          type="button"
          className={`${buttonStyle} mt-2 w-full`}
          disabled={disabled}
          onClick={() => newUser({ leaveBeforeRender: true })}
        >
          화면을 보기 전에 나간 사용자 만들기
        </button>
      </section>

      <button type="button" className={`${buttonStyle} self-start`} disabled={disabled} onClick={() => resetAll()}>
        실험 초기화
      </button>
    </div>
  );
}
