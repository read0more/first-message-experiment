import type { ReactNode } from "react";
import { variantLabel, type Variant } from "@/lib/experiment";

export const buttonStyle =
  "inline-flex min-h-9 items-center justify-center rounded-lg border border-line bg-paper px-3 text-sm font-medium text-ink transition-colors hover:border-ink disabled:opacity-50";

export function VariantChip({ variant }: { variant: Variant | null }) {
  const color = variant === "control" ? "bg-a" : variant === "treatment" ? "bg-b" : "bg-sub";
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-xs font-bold text-white ${color}`}
    >
      {variantLabel(variant)}
    </span>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg text-left"
    >
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-[13px] text-sub">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-ink" : "bg-[#8b9893]"}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white transition-transform ${checked ? "translate-x-5" : ""}`}
        />
      </span>
    </button>
  );
}

/** 라디오 버튼 묶음. 방향키 이동은 브라우저 기본 동작을 그대로 쓴다. */
export function Segmented<T extends string | number>({
  name,
  legend,
  options,
  value,
  onChange,
  className = "flex flex-wrap",
}: {
  name: string;
  legend: ReactNode;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className={`${className} gap-1 rounded-lg bg-desk p-1`}>
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex min-h-9 flex-1 items-center justify-center rounded-md px-2 text-center text-[13px] whitespace-nowrap text-sub transition-colors has-checked:bg-paper has-checked:font-medium has-checked:text-ink has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-ink"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
