import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { describe, expect, test, vi } from "vitest";
import { ChatPane } from "@/components/ChatPane";
import { SUGGESTIONS } from "@/lib/chat";
import { boot, configure, explore, forceVariant, newUser, useStore } from "@/lib/store";
import { flagServer, observers } from "./setup";

const names = () => {
  const { events, currentId } = useStore.getState();
  return events.filter((e) => e.anonymous_user_id === currentId).map((e) => e.event_name);
};
const appear = () => act(() => observers.forEach((o) => o.show()));
const suggestions = () => screen.queryByRole("group", { name: "추천 메시지" });
const input = () => screen.findByRole("textbox", { name: "메시지" });

async function open(enter: () => unknown) {
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList);
  render(
    <StrictMode>
      <ChatPane />
    </StrictMode>,
  );
  await act(async () => {
    boot();
    await enter();
  });
}

describe("채팅 입력창", () => {
  test("그룹이 정해지기 전에는 A안도 B안도 그리지 않는다", async () => {
    await open(() => {});
    act(() => void explore());
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText("입력창을 준비하고 있습니다")).toBeInTheDocument();
    await input();
  });

  test("A안에는 추천 메시지가 없고 B안에는 있다", async () => {
    await open(() => forceVariant("control"));
    expect(await input()).toBeVisible();
    expect(suggestions()).not.toBeInTheDocument();
    await act(() => forceVariant("treatment"));
    expect(suggestions()).toBeVisible();
  });

  test("Strict Mode에서 effect가 두 번 실행되고 다시 렌더링돼도 이벤트는 한 번씩만 남는다", async () => {
    await open(explore);
    appear();
    appear();
    await act(async () => useStore.setState({ draft: "다시 그리기" }));
    appear();
    for (const name of ["experiment_assigned", "chat_ready", "experiment_exposure"]) {
      expect(names().filter((n) => n === name), name).toHaveLength(1);
    }
  });

  test("입력창이 화면에 보이기 전에는 노출을 기록하지 않는다", async () => {
    await open(explore);
    expect(names()).toContain("experiment_assigned");
    expect(names()).not.toContain("experiment_exposure");
    appear();
    expect(names()).toContain("experiment_exposure");
  });

  test("B안의 노출 대상은 입력창이 아니라 추천 메시지다", async () => {
    await open(() => forceVariant("treatment"));
    expect([...observers].map((o) => o.target)).toEqual([suggestions()]);
  });

  test("추천 메시지는 입력창만 채우고, 고쳐서 직접 보내야 전송된다", async () => {
    const actor = userEvent.setup();
    await open(() => forceVariant("treatment"));
    await actor.click(screen.getByRole("button", { name: SUGGESTIONS[0].text }));
    expect(await input()).toHaveValue(SUGGESTIONS[0].text);
    expect(await input()).toHaveFocus();
    expect(names()).not.toContain("first_message_sent");

    await actor.type(await input(), ".{Enter}");
    await vi.waitFor(() => expect(names()).toContain("first_message_sent"));
    const sent = useStore.getState().events.at(-1)!;
    expect(sent.properties).toMatchObject({ used_suggestion: true, suggestion_edited: true });
    await vi.waitFor(() => expect(suggestions()).not.toBeInTheDocument());
  });

  test("전송에 실패하면 다시 보낼 수 있다", async () => {
    const actor = userEvent.setup();
    await open(() => forceVariant("control"));
    act(() => configure({ sendFails: true }));
    await actor.type(await input(), "안녕{Enter}");
    const retry = await screen.findByRole("button", { name: "다시 보내기" });
    expect(names()).not.toContain("first_message_sent");
    act(() => configure({ sendFails: false }));
    await actor.click(retry);
    await vi.waitFor(() => expect(names()).toContain("first_message_sent"));
  });

  test("서버에서 플래그를 끄면 기본 입력창이 나온다", async () => {
    flagServer.enabled = false;
    await open(newUser);
    expect(await input()).toBeVisible();
    expect(suggestions()).not.toBeInTheDocument();
  });
});
