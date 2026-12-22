"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** 브라우저 기본 dialog. 포커스 가두기, ESC 닫기, 배경 비활성화를 브라우저가 처리한다. */
export function Dialog({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(560px,calc(100vw-32px))] rounded-2xl bg-paper p-6 text-ink sm:p-8"
    >
      {children}
    </dialog>
  );
}
