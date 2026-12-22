import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { resetStoreForTest } from "@/lib/store";

/** jsdom에는 IntersectionObserver가 없다. 테스트에서 "화면에 보임"을 직접 알리도록 만든다. */
export const observers = new Set<{ target: Element | null; show: () => void }>();

class FakeIntersectionObserver {
  private entry = { target: null as Element | null, show: () => {} };
  constructor(callback: IntersectionObserverCallback) {
    this.entry.show = () =>
      callback([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
  }
  observe(target: Element) {
    this.entry.target = target;
    observers.add(this.entry);
  }
  disconnect() {
    observers.delete(this.entry);
  }
  unobserve() {}
}

vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
Element.prototype.scrollTo = () => {};

export const flagServer = { enabled: true };

beforeEach(() => {
  flagServer.enabled = true;
  observers.clear();
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ "first-message-suggestions-v1": { enabled: flagServer.enabled } }),
    })),
  );
  resetStoreForTest();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
