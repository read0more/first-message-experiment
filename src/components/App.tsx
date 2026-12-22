"use client";

import { useEffect, useRef } from "react";
import { EXPERIMENT } from "@/lib/experiment";
import { boot, explore, handlePageHide, startTour, useStore, type ToolTab } from "@/lib/store";
import { ChatPane } from "./ChatPane";
import { Controls } from "./Controls";
import { Decisions } from "./Decisions";
import { Dialog } from "./Dialog";
import { EventLog } from "./EventLog";
import { Results } from "./Results";
import { Tour } from "./Tour";
import { VariantChip } from "./ui";
import { UserCard } from "./UserCard";

const REPOSITORY_URL = "https://github.com/read0more/first-message-experiment";

export function App() {
  const view = useStore((s) => s.view);
  const introOpen = useStore((s) => s.introOpen);
  const touring = useStore((s) => s.tour !== null);

  useEffect(() => {
    boot();
    window.addEventListener("pagehide", handlePageHide);
    return () => window.removeEventListener("pagehide", handlePageHide);
  }, []);

  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <nav aria-label="화면 전환" className="grid grid-cols-2 bg-ink px-3 pb-2 lg:hidden">
        {(
          [
            ["chat", "채팅 화면"],
            ["tools", "실험 도구"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => useStore.setState({ view: key })}
            className={`min-h-11 rounded-lg text-sm font-medium focus-visible:outline-white ${view === key ? "bg-paper text-ink" : "text-white/80"}`}
          >
            {label}
          </button>
        ))}
      </nav>

      <main className="grid min-h-0 flex-1 lg:grid-cols-[minmax(360px,420px)_1fr]">
        <section
          aria-label="채팅 서비스"
          className={`min-h-0 flex-col border-line lg:flex lg:border-r ${view === "chat" ? "flex" : "hidden"}`}
        >
          <Caption title="서비스 화면" description="사용자가 보는 그대로입니다" />
          <div className="min-h-0 flex-1">
            <ChatPane />
          </div>
        </section>
        <section
          aria-label="실험 관찰 도구"
          className={`min-h-0 min-w-0 flex-col lg:flex ${view === "tools" ? "flex" : "hidden"}`}
        >
          <Caption title="관찰 도구" description="면접관에게만 보이는 화면입니다" />
          <Tools />
        </section>
      </main>

      {introOpen && <Intro />}
      {touring && <Tour repositoryUrl={REPOSITORY_URL} />}
    </div>
  );
}

function Header() {
  const ready = useStore((s) => s.booted);
  return (
    <header className="flex min-h-14 items-center gap-3 bg-ink px-4 text-white">
      <h1 className="text-base font-bold whitespace-nowrap">첫 문장 실험실</h1>
      <p className="hidden text-[13px] text-white/75 sm:block">
        A/B 테스트와 피처 플래그를 공부하며 만든 개인 프로젝트
      </p>
      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          disabled={!ready}
          onClick={() => startTour()}
          className="min-h-9 rounded-lg bg-white px-3 text-sm font-medium text-ink hover:bg-mint focus-visible:outline-white"
        >
          가이드 보기
        </button>
        <a
          href={REPOSITORY_URL}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-9 items-center rounded-lg px-3 text-sm text-white/85 hover:text-white focus-visible:outline-white"
        >
          GitHub
        </a>
      </div>
    </header>
  );
}

function Caption({ title, description }: { title: string; description: string }) {
  return (
    <p className="hidden min-h-9 items-center gap-2 border-b border-line bg-paper px-4 text-[13px] lg:flex">
      <b className="font-medium">{title}</b>
      <span className="text-sub">{description}</span>
    </p>
  );
}

const TABS: { id: ToolTab; label: string }[] = [
  { id: "lab", label: "조작과 기록" },
  { id: "results", label: "결과 분석" },
  { id: "decisions", label: "기술 설계" },
];

function Tools() {
  const tab = useStore((s) => s.tab);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [tab]);

  return (
    <>
      <nav aria-label="관찰 도구 메뉴" className="flex gap-5 border-b border-line bg-paper px-4">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? "page" : undefined}
            onClick={() => useStore.setState({ tab: id })}
            className={`-mb-px min-h-12 border-b-2 text-[15px] ${tab === id ? "border-ink font-bold" : "border-transparent text-sub hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </nav>
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-3 lg:p-4">
        {tab === "lab" && (
          <div className="grid gap-3 xl:h-full xl:grid-rows-[auto_auto_minmax(280px,1fr)]">
            <Hypothesis />
            <UserCard />
            <div className="grid min-h-0 gap-3 xl:grid-cols-[minmax(300px,360px)_1fr]">
              <div className="min-h-0 xl:overflow-y-auto">
                <Controls />
              </div>
              <EventLog />
            </div>
          </div>
        )}
        {tab === "results" && <Results />}
        {tab === "decisions" && <Decisions />}
      </div>
    </>
  );
}

function Hypothesis() {
  return (
    <section
      data-tour="hypothesis"
      aria-label="실험 가설"
      className="grid gap-x-6 gap-y-2 rounded-xl bg-paper p-4 text-sm md:grid-cols-[1.25fr_1fr]"
    >
      <div>
        <h2 className="text-base leading-snug font-bold">
          첫 문장을 고르는 부담이 줄면 첫 메시지를 보내는 사람이 늘어난다
        </h2>
        <p className="mt-1 text-[13px] text-sub">
          핵심 지표: 배정된 사용자 중 첫 진입 후 {EXPERIMENT.conversionWindowMs / 60_000}분 안에 첫 메시지 전송에
          성공한 비율
        </p>
      </div>
      <ul className="flex flex-col justify-center gap-1.5">
        <li className="flex items-center gap-2">
          <VariantChip variant="control" /> 입력창에 직접 첫 문장 쓰기
        </li>
        <li className="flex items-center gap-2">
          <VariantChip variant="treatment" /> 같은 입력창에 추천 메시지 추가
        </li>
      </ul>
    </section>
  );
}

function Intro() {
  return (
    <Dialog label="첫 방문 안내" onClose={() => explore()}>
      <h2 className="font-letter text-[27px] leading-snug sm:text-[32px]">
        추천 메시지가 첫 대화를 시작하는 데 도움이 될까요?
      </h2>
      <p className="mt-3 text-[15px] leading-relaxed">
        직접 두 화면을 비교하고, 사용자의 행동이 실험 데이터로 기록되는 과정을 확인해 보세요.
      </p>
      <div aria-hidden className="mt-5 grid grid-cols-2 gap-3 text-xs">
        <Preview label="A안" />
        <Preview label="B안" chips />
      </div>
      <div className="mt-6 grid gap-2 sm:grid-cols-[1.4fr_1fr]">
        <button
          type="button"
          onClick={() => startTour()}
          className="min-h-12 rounded-xl bg-post px-4 font-medium text-white transition-colors hover:bg-post-deep"
        >
          90초 가이드 시작
        </button>
        <button
          type="button"
          onClick={() => explore()}
          className="min-h-12 rounded-xl border border-line px-4 font-medium transition-colors hover:border-ink"
        >
          직접 둘러보기
        </button>
      </div>
      <p className="mt-4 text-[13px] text-sub">
        공부하며 만든 개인 프로젝트입니다. 새벽우체국은 가상의 서비스이고, 기록은 이 브라우저에만 저장됩니다.
      </p>
    </Dialog>
  );
}

function Preview({ label, chips = false }: { label: string; chips?: boolean }) {
  return (
    <div className="flex h-32 flex-col justify-end rounded-xl bg-mint p-3">
      <span className="mb-auto font-medium text-ink">{label}</span>
      {chips && (
        <span className="mb-1.5 flex gap-1">
          <span className="rounded-full border border-mint-deep/40 bg-wall px-2 py-0.5 text-ink">왜 새벽에만?</span>
          <span className="hidden rounded-full border border-mint-deep/40 bg-wall px-2 py-0.5 text-ink sm:inline">
            편지가 있어요
          </span>
        </span>
      )}
      <span className="flex items-center justify-between rounded-lg bg-white py-1 pr-1 pl-2.5 text-sub">
        메시지
        <span className="rounded bg-post px-2 py-1 text-white">전송</span>
      </span>
    </div>
  );
}
