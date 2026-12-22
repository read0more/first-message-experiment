import type { Ref } from "react";
import { SUGGESTIONS } from "@/lib/chat";
import { selectSuggestion } from "@/lib/store";

/** 실험군(B안)에만 있는 화면. 실험이 A안으로 끝나면 이 파일을 지운다. */
export function Suggestions({ ref, onSelected }: { ref: Ref<HTMLDivElement>; onSelected: () => void }) {
  return (
    <div ref={ref} role="group" aria-label="추천 메시지" className="mb-3">
      <p className="mb-2 text-[13px] text-ink/75">이렇게 시작해 보세요</p>
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion.id}
            type="button"
            onClick={() => {
              selectSuggestion(suggestion.id);
              onSelected();
            }}
            className="min-h-10 rounded-full border border-mint-deep/40 bg-wall px-3.5 text-left text-sm transition-colors hover:border-mint-deep hover:bg-white"
          >
            {suggestion.text}
          </button>
        ))}
      </div>
    </div>
  );
}
