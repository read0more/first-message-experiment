import { expect, test, type Page } from "@playwright/test";

const popover = (page: Page) => page.getByRole("dialog");
const button = (page: Page, name: string) => popover(page).getByRole("button", { name, exact: true });
const saved = (page: Page) => page.evaluate(() => localStorage.getItem("first-message-experiment:v1"));

/** 단계 제목이 보이고, 말풍선이 화면 안에 있으며, 강조한 요소가 실제로 보이는지 확인한다. */
async function onStep(page: Page, progress: string, title: string) {
  await expect(popover(page).getByText(title)).toBeVisible();
  await expect(popover(page).getByText(progress)).toBeVisible();
  const { width, height } = page.viewportSize()!;
  await expect
    .poll(async () => {
      const box = await popover(page).boundingBox();
      return Boolean(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height);
    })
    .toBe(true);
  await expect(page.locator(".driver-active-element")).toBeInViewport();
}

test("직접 조작하며 끝까지 진행하면 행동을 마칠 때마다 다음 단계로 넘어간다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "90초 가이드 시작" }).click();

  await onStep(page, "1 / 8", "무엇을 확인하는 실험인가요?");
  await button(page, "다음").click();

  await onStep(page, "2 / 8", "사용자 ID가 그룹을 정합니다");
  const id = await page.getByTestId("user-id").innerText();
  await page.getByRole("button", { name: "신규 사용자" }).click();
  await expect(page.getByTestId("user-id")).not.toHaveText(id);
  await button(page, "다음").click();

  await onStep(page, "3 / 8", "A안: 직접 첫 문장 쓰기");
  await expect(page.getByRole("group", { name: "추천 메시지" })).toHaveCount(0);
  await page.getByRole("textbox", { name: "메시지" }).fill("안녕하세요");
  await page.getByRole("button", { name: "전송", exact: true }).click();

  await onStep(page, "4 / 8", "이제 B안을 볼 차례입니다");
  await page.getByRole("button", { name: "B안 보기" }).click();

  await onStep(page, "4 / 8", "B안: 추천 메시지로 시작하기");
  await page.getByRole("button", { name: "왜 새벽에만 문을 열어요?" }).click();

  await onStep(page, "5 / 8", "아직 전송하지 않았습니다");
  await expect(page.getByRole("textbox", { name: "메시지" })).toHaveValue("왜 새벽에만 문을 열어요?");
  await page.getByRole("button", { name: "전송", exact: true }).click();

  await onStep(page, "5 / 8", "방금 한 행동이 이렇게 기록됐습니다");
  for (const name of ["experiment_assigned", "experiment_exposure", "suggestion_selected", "first_message_sent"]) {
    await expect(page.locator("[data-tour=log] summary").filter({ hasText: name }).last()).toBeVisible();
  }
  await button(page, "다음").click();

  await onStep(page, "6 / 8", "문제가 생기면 플래그로 끕니다");
  await page.getByRole("switch", { name: /추천 메시지 피처 플래그/ }).click();
  await page.getByRole("button", { name: "다시 들어가서 적용" }).click();

  await onStep(page, "6 / 8", "기본 입력창으로 돌아왔습니다");
  await expect(page.getByRole("group", { name: "추천 메시지" })).toHaveCount(0);
  await button(page, "다음").click();

  await onStep(page, "7 / 8", "전환율이 올라도 바로 출시하지 않습니다");
  await expect(page.getByTestId("verdict").first()).toHaveAttribute("data-verdict", "guardrail_fail");
  await button(page, "다음").click();

  await expect(popover(page).getByText("8 / 8")).toBeVisible();
  await expect(popover(page).getByRole("link", { name: "GitHub 코드 보기" })).toHaveAttribute("href", /github\.com/);
  await button(page, "자유롭게 체험하기").click();

  // 투어 기록은 남지 않고, 실제 사용자는 이제 처음 들어온다.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const state = JSON.parse((await saved(page))!);
  expect(Object.values(state.users).map((u) => (u as { mode: string }).mode)).toEqual(["live"]);
  expect(state.events.every((e: { data_mode: string }) => e.data_mode === "live")).toBe(true);
  expect(state.config.flagEnabled).toBe(true);
});

test("아무것도 직접 하지 않아도 버튼만으로 끝까지 갈 수 있고, 이전으로 돌아올 수 있다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "90초 가이드 시작" }).click();
  await onStep(page, "1 / 8", "무엇을 확인하는 실험인가요?");
  await button(page, "다음").click();
  await onStep(page, "2 / 8", "사용자 ID가 그룹을 정합니다");
  await button(page, "다음").click();
  await onStep(page, "3 / 8", "A안: 직접 첫 문장 쓰기");
  await button(page, "이전").click();
  await onStep(page, "2 / 8", "사용자 ID가 그룹을 정합니다");
  await button(page, "다음").click();
  for (const [progress, title] of [
    ["3 / 8", "A안: 직접 첫 문장 쓰기"],
    ["4 / 8", "이제 B안을 볼 차례입니다"],
    ["4 / 8", "B안: 추천 메시지로 시작하기"],
    ["5 / 8", "아직 전송하지 않았습니다"],
  ]) {
    await onStep(page, progress, title);
    await button(page, "대신 해주기").click();
  }
  await onStep(page, "5 / 8", "방금 한 행동이 이렇게 기록됐습니다");
  await expect(page.locator("[data-tour=log] summary").filter({ hasText: "first_message_sent" }).last()).toBeVisible();
  await button(page, "다음").click();
  await onStep(page, "6 / 8", "문제가 생기면 플래그로 끕니다");
  await button(page, "대신 해주기").click();
  await onStep(page, "6 / 8", "기본 입력창으로 돌아왔습니다");
  await button(page, "이전").click();
  await onStep(page, "6 / 8", "문제가 생기면 플래그로 끕니다");
  await expect(page.getByRole("switch", { name: /추천 메시지 피처 플래그/ })).toHaveAttribute("aria-checked", "true");
  await button(page, "대신 해주기").click();
  await onStep(page, "6 / 8", "기본 입력창으로 돌아왔습니다");
  await button(page, "다음").click();
  await onStep(page, "7 / 8", "전환율이 올라도 바로 출시하지 않습니다");
  await button(page, "다음").click();
  await popover(page).getByRole("button", { name: "다시 가이드 보기" }).click();
  await onStep(page, "1 / 8", "무엇을 확인하는 실험인가요?");
});

test("플래그 요청이 실제로 실패해도 가이드는 끝까지 진행된다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/flags.json", (route) => route.fulfill({ status: 429 }));
  await page.goto("/");
  await page.getByRole("button", { name: "90초 가이드 시작" }).click();
  for (const [title, label] of [
    ["무엇을 확인하는 실험인가요?", "다음"],
    ["사용자 ID가 그룹을 정합니다", "다음"],
    ["A안: 직접 첫 문장 쓰기", "대신 해주기"],
    ["이제 B안을 볼 차례입니다", "대신 해주기"],
    ["B안: 추천 메시지로 시작하기", "대신 해주기"],
    ["아직 전송하지 않았습니다", "대신 해주기"],
    ["방금 한 행동이 이렇게 기록됐습니다", "다음"],
    ["문제가 생기면 플래그로 끕니다", "대신 해주기"],
    ["기본 입력창으로 돌아왔습니다", "다음"],
    ["전환율이 올라도 바로 출시하지 않습니다", "다음"],
  ]) {
    await expect(popover(page).getByText(title)).toBeVisible();
    await button(page, label).click();
  }
  await expect(popover(page).getByText("8 / 8")).toBeVisible();
});

test("ESC로 끝내면 투어 전 대화와 설정으로 돌아간다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "직접 둘러보기" }).click();
  await page.getByRole("textbox", { name: "메시지" }).fill("투어 전 메시지");
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(page.getByText("투어 전 메시지")).toBeVisible();
  await page.waitForTimeout(1800); // 답장까지 저장된 상태와 비교한다
  const before = await saved(page);

  await page.getByRole("button", { name: "가이드 보기" }).click();
  await onStep(page, "1 / 8", "무엇을 확인하는 실험인가요?");
  await button(page, "다음").click();
  await onStep(page, "2 / 8", "사용자 ID가 그룹을 정합니다");
  await button(page, "다음").click();
  await onStep(page, "3 / 8", "A안: 직접 첫 문장 쓰기");
  await expect(page.getByText("투어 전 메시지")).toHaveCount(0);
  await page.keyboard.press("Escape");

  await expect(popover(page)).toHaveCount(0);
  await expect(page.getByText("투어 전 메시지")).toBeVisible();
  expect(await saved(page)).toBe(before);
});

test("키보드만으로 진행할 수 있고 포커스가 말풍선과 강조한 영역 안에 머문다", async ({ page, isMobile }) => {
  test.skip(isMobile, "키보드 사용은 데스크톱에서 확인한다");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "90초 가이드 시작" })).toBeFocused();
  await page.keyboard.press("Enter");
  await onStep(page, "1 / 8", "무엇을 확인하는 실험인가요?");
  await button(page, "다음").focus();
  await page.keyboard.press("Enter");
  await onStep(page, "2 / 8", "사용자 ID가 그룹을 정합니다");
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() =>
      Boolean(document.activeElement?.closest(".driver-popover, .driver-active-element")),
    );
    expect(inside).toBe(true);
  }
});
