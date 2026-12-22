"use client";

import { useEffect, useRef } from "react";
import type { Variant } from "@/lib/experiment";
import {
  composerRendered,
  composerVisible,
  sendDraft,
  sentCount,
  setDraft,
  useCurrentUser,
  useStore,
} from "@/lib/store";
import { Suggestions } from "./Suggestions";

/** 두 그룹이 함께 쓰는 입력창. 화면이 갈라지는 곳은 아래 showSuggestions 한 곳뿐이다. */
export function Composer({ rendered }: { rendered: Variant }) {
  const draft = useStore((s) => s.draft);
  const user = useCurrentUser();
  const sending = user?.messages.some((m) => m.status === "sending") ?? false;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  // 첫 문장을 돕는 기능이므로 첫 메시지를 보낸 뒤에는 거둔다.
  const showSuggestions = rendered === "treatment" && sentCount(user) === 0;

  useEffect(() => {
    composerRendered();
    // 노출 대상은 그룹마다 "차이가 보이는 곳"이다. A안은 입력창, B안은 추천 메시지.
    // 이미 첫 메시지를 보내 추천 메시지가 없는 B안 화면은 노출로 알리지 않는다.
    const target = rendered === "treatment" ? suggestionsRef.current : formRef.current;
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        composerVisible();
        observer.disconnect();
      },
      { threshold: 0.5 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [rendered]);

  return (
    <div className="rise">
      {showSuggestions && (
        <Suggestions
          ref={suggestionsRef}
          onSelected={() => {
            // 바로 고칠 수 있게 입력창으로 옮긴다. 터치 기기에서는 키보드가 화면을 가리므로 그대로 둔다.
            if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
          }}
        />
      )}
      <form
        ref={formRef}
        onSubmit={(event) => {
          event.preventDefault();
          sendDraft();
        }}
        className="flex items-end gap-2 rounded-2xl border border-mint-deep/40 bg-white p-1.5 pl-4 focus-within:border-mint-deep has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-mint-deep"
      >
        <textarea
          ref={inputRef}
          value={draft}
          rows={1}
          maxLength={500}
          aria-label="메시지"
          placeholder="메시지를 입력하세요"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            // 한글 조합 중의 Enter는 글자를 확정하는 키이므로 전송하지 않는다.
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            sendDraft();
          }}
          className="field-sizing-content max-h-32 min-h-11 min-w-0 flex-1 resize-none py-2.5 text-base leading-6 outline-none placeholder:text-sub"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          className="h-11 shrink-0 rounded-xl bg-post px-4 text-[15px] font-medium text-white transition-colors hover:bg-post-deep disabled:bg-[#dfe5e1] disabled:text-sub"
        >
          전송
        </button>
      </form>
    </div>
  );
}

/** 그룹이 정해지기 전까지 입력창 자리를 지킨다. A안을 먼저 보여줬다가 바꾸지 않기 위해서다. */
export function ComposerSkeleton() {
  return (
    <div role="status" className="h-[58px] animate-pulse rounded-2xl bg-white/60">
      <span className="sr-only">입력창을 준비하고 있습니다</span>
    </div>
  );
}
