"use client";

import { MODE_LABEL } from "@/lib/events";
import { BUCKET_COUNT, EXPERIMENT, type Decision } from "@/lib/experiment";
import { newUser, reloadAndCheck, useCurrentUser, useStore, type Assignment } from "@/lib/store";
import { buttonStyle, VariantChip } from "./ui";

const REASON: Record<Decision["reason"], string> = {
  assigned: "켜짐",
  off: "꺼짐",
  timeout: "응답 시간 초과",
  error: "응답 실패",
  not_eligible: "켜짐, 신규 사용자 아님",
};

/** 현재 사용자가 어느 그룹에 배정됐고, 실제로 무엇을 보고 있는지 */
export function UserCard() {
  const user = useCurrentUser();
  const room = useStore((s) => s.room);
  const inTour = useStore((s) => s.tour !== null);
  const reloadCheck = useStore((s) => s.reloadCheck);
  const treatmentPercent = useStore((s) => s.config.treatmentPercent);
  const assignment = user?.assignment ?? null;
  const kept =
    reloadCheck && reloadCheck.userId === user?.id && reloadCheck.before === (assignment?.variant ?? null);

  return (
    <section data-tour="user" aria-label="현재 사용자" className="rounded-xl bg-paper p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-sm font-medium">현재 사용자</h2>
        <code className="font-mono text-sm" data-testid="user-id">
          {user?.id ?? "아직 없음"}
        </code>
        {user && (
          <span
            data-testid="user-mode"
            className={`rounded px-1.5 py-0.5 text-xs ${user.mode === "live" ? "bg-good/10 text-good" : "bg-warn/10 text-warn"}`}
          >
            {MODE_LABEL[user.mode]}
          </span>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" className={buttonStyle} disabled={!user} onClick={() => newUser()}>
            신규 사용자
          </button>
          <button
            type="button"
            className={buttonStyle}
            disabled={!assignment || inTour}
            title={inTour ? "가이드가 끝난 뒤 사용할 수 있습니다" : undefined}
            onClick={reloadAndCheck}
          >
            새로고침해서 확인
          </button>
        </div>
      </div>

      <BucketBar assignment={assignment} treatmentPercent={assignment?.treatmentPercent ?? treatmentPercent} />

      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <Fact label="배정된 그룹">
          <span data-testid="assigned">
            <VariantChip variant={assignment?.variant ?? null} />
          </span>
          {assignment?.source === "override" && <span className="text-[13px] text-sub">직접 선택</span>}
        </Fact>
        <Fact label="플래그">
          <span data-testid="flag-status" className="text-[13px] font-medium">
            {room.decision ? REASON[room.decision.reason] : room.status === "deciding" ? "확인 중" : "진입 전"}
          </span>
        </Fact>
        <Fact label="실제 화면">
          <span data-testid="rendered">
            <VariantChip variant={room.decision?.rendered ?? null} />
          </span>
          {assignment && room.decision && assignment.variant !== room.decision.rendered && (
            <span className="text-[13px] text-warn">배정과 다름</span>
          )}
        </Fact>
      </dl>

      {reloadCheck && room.status === "ready" && (
        <p role="status" data-testid="reload-check" className={`mt-3 text-sm ${kept ? "text-good" : "text-bad"}`}>
          {kept
            ? "새로고침 전후의 사용자 ID와 그룹이 같습니다. 배정과 노출도 다시 기록하지 않았습니다."
            : "새로고침 전과 그룹이 다릅니다."}
        </p>
      )}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-desk px-3 py-2">
      <dt className="text-xs text-sub">{label}</dt>
      <dd className="mt-1 flex min-h-5 flex-wrap items-center gap-x-1.5">{children}</dd>
    </div>
  );
}

/** 0~9999 사이의 자리를 비율대로 나누고, 이 사용자가 놓인 자리를 표시한다. */
function BucketBar({ assignment, treatmentPercent }: { assignment: Assignment | null; treatmentPercent: number }) {
  const controlPercent = 100 - treatmentPercent;
  const position = assignment ? (assignment.bucket / BUCKET_COUNT) * 100 : null;

  return (
    <div className="mt-3">
      <p className="text-[13px] text-sub">
        {!assignment && "채팅방에 처음 들어올 때 자리가 정해집니다."}
        {assignment?.source === "hash" && (
          <>
            <code className="font-mono">hash(실험 ID + 사용자 ID)</code> 계산 결과{" "}
            <b className="font-medium text-ink tabular-nums">{assignment.bucket.toLocaleString()}</b>번 자리
          </>
        )}
        {assignment?.source === "override" && "직접 고른 그룹이라 해시 결과를 쓰지 않았습니다."}
      </p>
      <div className="relative mt-3" title={EXPERIMENT.id}>
        <div className="flex h-5 gap-0.5 overflow-hidden rounded">
          {controlPercent > 0 && <span className="bg-a" style={{ width: `${controlPercent}%` }} />}
          {treatmentPercent > 0 && <span className="bg-b" style={{ width: `${treatmentPercent}%` }} />}
        </div>
        <p className="mt-1.5 flex justify-between text-xs text-sub tabular-nums">
          <span>A {controlPercent}%</span>
          <span>B {treatmentPercent}%</span>
        </p>
        {assignment?.source === "hash" && position !== null && (
          <span
            aria-hidden
            className="absolute -top-1.5 h-8 w-1 -translate-x-1/2 rounded-full bg-ink ring-2 ring-paper transition-[left] duration-300"
            style={{ left: `${position}%` }}
          />
        )}
      </div>
    </div>
  );
}
