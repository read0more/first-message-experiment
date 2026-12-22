import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const chip = (page: Page, id: string) => page.getByTestId(id).innerText();
const eventNames = (page: Page) =>
  page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("first-message-experiment:v1")!);
    return saved.events
      .filter((e: { anonymous_user_id: string }) => e.anonymous_user_id === saved.currentId)
      .map((e: { event_name: string }) => e.event_name) as string[];
  });

/** 모바일에서는 채팅과 도구가 탭으로 나뉜다. */
async function show(page: Page, pane: "채팅 화면" | "실험 도구") {
  const tab = page.getByRole("button", { name: pane });
  if (await tab.isVisible()) await tab.click();
}
async function explore(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "직접 둘러보기" }).click();
  await expect(page.getByRole("textbox", { name: "메시지" })).toBeVisible();
}
async function sendMessage(page: Page, text: string) {
  await page.getByRole("textbox", { name: "메시지" }).fill(text);
  await page.getByRole("button", { name: "전송", exact: true }).click();
}

test("처음 들어오면 안내가 나오고, 직접 둘러보면 바로 채팅할 수 있다", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await explore(page);
  await sendMessage(page, "안녕하세요");
  await expect(page.getByText("난로 옆자리가 비어 있어요")).toBeVisible();
  expect(await eventNames(page)).toEqual([
    "chat_room_entered",
    "experiment_assigned",
    "chat_ready",
    "experiment_exposure",
    "first_message_sent",
  ]);
  expect(errors).toEqual([]);
});

test("새로고침해도 같은 사용자와 그룹이고 배정과 노출을 다시 기록하지 않는다", async ({ page }) => {
  await explore(page);
  await show(page, "실험 도구");
  const before = [await page.getByTestId("user-id").innerText(), await chip(page, "assigned")];
  await page.getByRole("button", { name: "새로고침해서 확인" }).click();
  await show(page, "실험 도구");
  await expect(page.getByTestId("reload-check")).toContainText("사용자 ID와 그룹이 같습니다");
  expect([await page.getByTestId("user-id").innerText(), await chip(page, "assigned")]).toEqual(before);
  await show(page, "채팅 화면");
  await expect(page.getByRole("textbox", { name: "메시지" })).toBeVisible();
  const names = await eventNames(page);
  expect(names.filter((n) => n === "experiment_assigned")).toHaveLength(1);
  expect(names.filter((n) => n === "experiment_exposure")).toHaveLength(1);
  await expect(page.getByTestId("user-mode")).toHaveText("실험 통계 포함", { useInnerText: false });
});

test("플래그가 늦으면 기본 화면으로 확정하고, 늦은 응답이 와도 바꾸지 않는다", async ({ page }) => {
  await explore(page);
  await show(page, "실험 도구");
  await page.getByRole("slider").fill("100");
  await page.getByText("2.5초").click();
  await page.getByRole("button", { name: "신규 사용자" }).click();
  await expect(page.getByTestId("flag-status")).toHaveText("응답 시간 초과");
  expect(await chip(page, "assigned")).toBe("B");
  expect(await chip(page, "rendered")).toBe("A");
  await show(page, "채팅 화면");
  await page.getByRole("textbox", { name: "메시지" }).fill("쓰는 중");
  await page.waitForTimeout(2000);
  await expect(page.getByRole("group", { name: "추천 메시지" })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "메시지" })).toHaveValue("쓰는 중");
  expect(await eventNames(page)).not.toContain("experiment_exposure");
  await show(page, "실험 도구");
  await page.getByRole("button", { name: /처리 기록/ }).click();
  await expect(page.getByText("이번 화면에 적용하지 않았습니다")).toBeVisible();
});

test("그룹이 정해지기 전에 A안이 먼저 보이지 않는다", async ({ page }) => {
  // 화면에 그려지는 입력창 상태를 모두 모은다. 추천 메시지 없는 입력창이 끼면 깜빡인 것이다.
  await page.addInitScript(() => {
    const frames: string[] = [];
    Object.assign(window, { frames_: frames });
    const record = () => {
      const composer = document.querySelector("[data-tour=composer]");
      if (composer) {
        const state = !composer.querySelector("textarea") ? "자리" : composer.querySelector("[role=group]") ? "B" : "A";
        if (frames.at(-1) !== state) frames.push(state);
      }
      requestAnimationFrame(record);
    };
    requestAnimationFrame(record);
  });
  await explore(page);
  await show(page, "실험 도구");
  await page.getByRole("button", { name: "B안 보기" }).click();
  await expect(page.getByTestId("rendered")).toHaveText("B");
  await page.reload();
  await expect(page.getByRole("group", { name: "추천 메시지" })).toBeAttached();
  await page.waitForTimeout(300);
  const frames = await page.evaluate(() => (window as never as { frames_: string[] }).frames_);
  expect(frames).not.toContain("A");
  expect(frames.at(-1)).toBe("B");
});

test("모바일에서 채팅 화면이 가려져 있으면 노출로 기록하지 않는다", async ({ page, isMobile }) => {
  test.skip(!isMobile, "데스크톱은 두 화면이 함께 보인다");
  await explore(page);
  await show(page, "실험 도구");
  await page.getByRole("button", { name: "신규 사용자" }).click();
  await expect(page.getByTestId("flag-status")).toHaveText("켜짐");
  await page.waitForTimeout(300);
  expect(await eventNames(page)).not.toContain("experiment_exposure");
  await show(page, "채팅 화면");
  await expect.poll(() => eventNames(page)).toContain("experiment_exposure");
});

test("조작한 사용자는 통계에서 빠지고 정상 배정 사용자만 센다", async ({ page }) => {
  await explore(page);
  await show(page, "실험 도구");
  const live = async () => {
    await page.getByRole("button", { name: "결과 분석" }).click();
    const count = async (id: string) => Number(await page.getByTestId(id).innerText());
    const result = { live: (await count("live-a")) + (await count("live-b")), excluded: await count("live-excluded") };
    await page.getByRole("button", { name: "조작과 기록" }).click();
    return result;
  };
  expect(await live()).toEqual({ live: 1, excluded: 0 });
  await page.getByRole("button", { name: "B안 보기" }).click();
  await page.getByRole("button", { name: "화면을 보기 전에 나간 사용자 만들기" }).click();
  await expect(page.getByTestId("user-mode")).toHaveText(/통계 제외/);
  expect(await live()).toEqual({ live: 1, excluded: 2 });
  await page.getByRole("button", { name: "신규 사용자" }).click();
  await expect(page.getByTestId("flag-status")).toHaveText("켜짐");
  expect(await live()).toEqual({ live: 2, excluded: 2 });
  await page.getByRole("button", { name: "실험 초기화" }).click();
  await expect(page.getByTestId("flag-status")).toHaveText("켜짐");
  expect(await live()).toEqual({ live: 1, excluded: 0 });
});

test("시나리오마다 맞는 판정이 나오고, 표본이 적으면 승자를 정하지 않는다", async ({ page }) => {
  await explore(page);
  await show(page, "실험 도구");
  await page.getByRole("button", { name: "결과 분석" }).click();
  const verdict = page.getByTestId("verdict").first();
  for (const [label, expected] of [
    ["B안 개선", "ship"],
    ["차이 불분명", "unclear"],
    ["전환 개선, 로딩 악화", "guardrail_fail"],
    ["배정 비율 이상", "srm"],
  ]) {
    await page.getByText(label, { exact: true }).click();
    await expect(verdict).toHaveAttribute("data-verdict", expected);
  }
  await page.getByText("B안 개선", { exact: true }).click();
  await page.getByText("100명", { exact: true }).click();
  await expect(verdict).toHaveAttribute("data-verdict", "underpowered");
});

test("화면 밖으로 넘치지 않고 접근성 검사에 걸리지 않는다", async ({ page }) => {
  await explore(page);
  const check = async () => {
    await page.waitForTimeout(300); // 나타나는 애니메이션이 끝난 뒤 명암비를 잰다
    // 앱 틀은 화면 높이에 고정이라 문서 자체가 스크롤되면 상단 바가 잘린다.
    const overflow = await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return [scrollWidth - innerWidth, scrollHeight - innerHeight];
    });
    expect(overflow.map((px) => Math.max(px, 0))).toEqual([0, 0]);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)).toEqual([]);
  };
  await check();
  await show(page, "실험 도구");
  await check();
  for (const name of ["결과 분석", "기술 설계"]) {
    await page.getByRole("button", { name }).click();
    await check();
  }
});

test("첫 화면에서 쓰지 않는 글꼴 조각까지 받지 않는다", async ({ page }) => {
  let fonts = 0;
  page.on("request", (request) => {
    if (request.resourceType() === "font") fonts++;
  });
  await page.goto("/", { waitUntil: "networkidle" });
  // 미리 받기가 켜지면 200개를 넘는다.
  expect(fonts).toBeGreaterThan(0);
  expect(fonts).toBeLessThan(60);
});
