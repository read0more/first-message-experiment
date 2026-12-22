"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { EVENT_INFO, MODE_LABEL, type TrackedEvent } from "@/lib/events";
import { variantLabel } from "@/lib/experiment";
import { useStore } from "@/lib/store";
import { VariantChip } from "./ui";

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB");

export function EventLog() {
  const [view, setView] = useState<"events" | "debug">("events");
  const events = useStore((s) => s.events);
  const debug = useStore((s) => s.debug);
  // 모바일에서 가려진 동안에는 스크롤할 수 없으므로 화면을 전환할 때도 맨 아래로 내린다.
  const pane = useStore((s) => s.view);
  const listRef = useRef<HTMLDivElement>(null);
  const length = view === "events" ? events.length : debug.length;

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [length, view, pane]);

  return (
    <section data-tour="log" aria-label="기록" className="flex min-h-0 flex-col rounded-xl bg-paper">
      <div role="group" aria-label="기록 종류" className="flex gap-4 border-b border-line px-4">
        {(
          [
            ["events", "이벤트", events.length],
            ["debug", "처리 기록", debug.length],
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => setView(key)}
            className={`-mb-px min-h-12 border-b-2 text-sm ${view === key ? "border-ink font-medium" : "border-transparent text-sub hover:text-ink"}`}
          >
            {label} <span className="tabular-nums">{count}</span>
          </button>
        ))}
      </div>
      <p className="border-b border-line/60 px-4 py-2.5 text-[13px] text-sub">
        {view === "events"
          ? "수집된 이벤트입니다. 누르면 기록된 이유와 전체 내용을 볼 수 있습니다."
          : "중복 차단, 노출 제외, 플래그 대체처럼 이벤트로 남지 않은 처리의 이유입니다."}
      </p>
      <div
        ref={listRef}
        tabIndex={0}
        role="log"
        aria-label={view === "events" ? "이벤트 목록" : "처리 기록 목록"}
        className="max-h-[44dvh] min-h-60 flex-1 overflow-y-auto px-2 py-2 xl:max-h-none xl:min-h-0"
      >
        {length === 0 && <p className="px-2 py-6 text-sm text-sub">아직 기록이 없습니다.</p>}
        {view === "events" ? (
          <ol>
            {events.map((event, i) => (
              <Fragment key={event.event_id}>
                {event.anonymous_user_id !== events[i - 1]?.anonymous_user_id && <UserDivider event={event} />}
                <EventRow event={event} />
              </Fragment>
            ))}
          </ol>
        ) : (
          <ol>
            {debug.map((entry) => (
              <li key={entry.id} className="rise flex gap-3 border-b border-line/60 px-2 py-2 text-[13px]">
                <time className="shrink-0 font-mono text-sub">{time(entry.at)}</time>
                <span className="min-w-0">
                  <b className="mr-1.5 font-medium">{entry.kind}</b>
                  {entry.message}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function UserDivider({ event }: { event: TrackedEvent }) {
  // 이벤트가 기록된 뒤 사용자가 통계에서 빠질 수 있으므로 현재 상태를 보여준다.
  const mode = useStore((s) => s.users[event.anonymous_user_id]?.mode ?? event.data_mode);
  return (
    <li className="mt-2 flex flex-wrap items-center gap-x-2 rounded bg-desk px-2 py-1 text-xs text-sub first:mt-0">
      <code className="font-mono text-ink">{event.anonymous_user_id}</code>
      <span className={mode === "live" ? "text-good" : "text-warn"}>{MODE_LABEL[mode]}</span>
    </li>
  );
}

function EventRow({ event }: { event: TrackedEvent }) {
  const info = EVENT_INFO[event.event_name];
  return (
    <li className="rise border-b border-line/60">
      <details
        onToggle={(e) => e.currentTarget.open && e.currentTarget.scrollIntoView({ block: "nearest" })}
      >
        <summary className="flex min-h-10 list-none items-center gap-3 rounded px-2 py-1.5 text-[13px] hover:bg-desk/70 [&::-webkit-details-marker]:hidden">
          <time className="shrink-0 font-mono text-sub">{time(event.timestamp)}</time>
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
            <code className="font-mono font-medium">{event.event_name}</code>
            <span className="text-sub">{info.label}</span>
          </span>
          {event.rendered_variant && event.variant && event.rendered_variant !== event.variant && (
            <span className="shrink-0 text-xs text-warn">화면 {variantLabel(event.rendered_variant)}</span>
          )}
          {event.variant && <VariantChip variant={event.variant} />}
        </summary>
        <div className="px-2 pb-3">
          <p className="text-[13px] leading-relaxed">{info.why}</p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-desk p-3 font-mono text-xs leading-relaxed">
            {JSON.stringify(event, null, 2)}
          </pre>
        </div>
      </details>
    </li>
  );
}
