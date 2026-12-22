"use client";

import type { Driver } from "driver.js";
import { useEffect, useRef, useState } from "react";
import { endTour, useStore } from "@/lib/store";
import { TOTAL_STEPS, TOUR_STEPS } from "@/lib/tour-steps";
import { Dialog } from "./Dialog";
import { buttonStyle } from "./ui";

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 화면 전환이나 플래그 응답 뒤에 나타나는 요소를 기다린다. */
async function findVisible(name: string, isCancelled: () => boolean): Promise<Element | null> {
  for (let i = 0; i < 100 && !isCancelled(); i++) {
    const element = document.querySelector(`[data-tour="${name}"]`);
    if (element?.getClientRects().length) return element;
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  return null;
}

/**
 * 강조와 말풍선 위치는 driver.js에 맡기고, 단계 이동과 실제 기능 조작은 여기서 정한다.
 * 마지막 단계(8)는 강조할 요소가 없어 대화 상자로 보여준다.
 */
export function Tour({ repositoryUrl }: { repositoryUrl: string }) {
  const [index, setIndex] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const driverRef = useRef<Driver | null>(null);
  const isFinished = index >= TOUR_STEPS.length;

  useEffect(() => {
    if (isFinished) {
      driverRef.current?.destroy();
      driverRef.current = null;
      return;
    }
    const step = TOUR_STEPS[index];
    let cancelled = false;
    let unsubscribe = () => {};
    let advanceTimer: ReturnType<typeof setTimeout> | undefined;
    const next = () => setIndex(index + 1);

    (async () => {
      const [{ driver }] = await Promise.all([import("driver.js"), step.prepare?.()]);
      if (cancelled) return;
      useStore.setState((s) => ({ view: step.view, tab: step.tab ?? s.tab }));
      const element = await findVisible(step.target, () => cancelled);
      if (cancelled || !element) return;

      if (step.done) {
        const { done } = step;
        unsubscribe = useStore.subscribe((state) => {
          if (!done(state)) return;
          unsubscribe();
          // 결과를 눈으로 확인할 시간을 준 뒤 넘어간다.
          advanceTimer = setTimeout(next, 700);
        });
      }

      driverRef.current ??= driver({
        animate: !prefersReducedMotion(),
        smoothScroll: !prefersReducedMotion(),
        overlayColor: "#0c0e20",
        overlayOpacity: 0.62,
        stagePadding: 6,
        stageRadius: 14,
        popoverClass: "tour-popover",
        overlayClickBehavior: () => {},
        // 방향키가 입력창의 커서 이동과 겹친다. ESC는 아래에서 직접 처리한다.
        allowKeyboardControl: false,
      });
      driverRef.current.highlight({
        element,
        scrollIntoView: { block: step.block ?? "center" },
        // 터치 기기에서 입력창에 포커스를 주면 키보드가 말풍선을 가린다.
        focus: window.matchMedia("(pointer: fine)").matches ? step.focus : undefined,
        popover: {
          title: step.title,
          description: step.body,
          instruction: step.action,
          showProgress: true,
          progressText: `${step.step} / ${TOTAL_STEPS}`,
          showButtons: ["previous", "next", "close"],
          disableButtons: index === 0 ? ["previous"] : [],
          prevBtnText: "이전",
          nextBtnText: step.perform ? "대신 해주기" : "다음",
          closeBtnLabel: "가이드 건너뛰기",
          onPrevClick: () => setIndex(index - 1),
          onNextClick: () => (step.perform ? step.perform() : next()),
          onCloseClick: () => endTour(),
          onPopoverRender: ({ closeButton }) => {
            closeButton.textContent = "건너뛰기";
          },
        },
      });
      setAnnouncement(`${TOTAL_STEPS}단계 중 ${step.step}단계. ${step.title}. ${step.body} ${step.action ?? ""}`);
    })();

    return () => {
      cancelled = true;
      unsubscribe();
      clearTimeout(advanceTimer);
    };
  }, [index, isFinished]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) endTour();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      driverRef.current?.destroy();
      driverRef.current = null;
    };
  }, []);

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {isFinished && (
        <Dialog label="가이드 완료" onClose={() => endTour()}>
          <p className="text-[13px] text-sub tabular-nums">
            {TOTAL_STEPS} / {TOTAL_STEPS}
          </p>
          <h2 className="mt-1 text-2xl leading-snug font-bold">가설부터 판정까지 모두 살펴봤습니다</h2>
          <ul className="mt-4 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed">
            <li>그룹은 사용자 ID로 한 번 정하고 계속 유지합니다.</li>
            <li>배정과 노출을 나눠 기록하고, 판정은 배정된 전체 사용자로 합니다.</li>
            <li>플래그가 늦거나 실패하면 기본 화면을 보여주고 도중에 바꾸지 않습니다.</li>
            <li>표본, 배정 비율, 가드레일을 확인하기 전에는 승자를 정하지 않습니다.</li>
          </ul>
          <p className="mt-3 text-sm text-sub">가이드에서 만든 사용자와 이벤트는 닫을 때 모두 지워집니다.</p>
          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              className="min-h-12 rounded-xl bg-ink px-4 font-medium text-white hover:bg-[#2b3160]"
              onClick={() => endTour()}
            >
              자유롭게 체험하기
            </button>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button type="button" className={`${buttonStyle} min-h-11`} onClick={() => setIndex(0)}>
                다시 가이드 보기
              </button>
              <button
                type="button"
                className={`${buttonStyle} min-h-11`}
                onClick={() => {
                  endTour();
                  useStore.setState({ tab: "decisions", view: "tools" });
                }}
              >
                기술 설계 살펴보기
              </button>
              <a className={`${buttonStyle} min-h-11`} href={repositoryUrl} target="_blank" rel="noreferrer">
                GitHub 코드 보기
              </a>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
