import { EXPERIMENT, type FlagStatus } from "./experiment";

export type FlagResponse = "normal" | "slow" | "late" | "error";

/** 제어 패널에서 고르는 응답 상황. slow는 제한 시간 안, late는 제한 시간 밖이다. */
export const FLAG_DELAY_MS: Record<FlagResponse, number> = {
  normal: 0,
  slow: 600,
  late: 2500,
  error: 200,
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function requestFlag(response: FlagResponse): Promise<boolean> {
  if (FLAG_DELAY_MS[response]) await sleep(FLAG_DELAY_MS[response]);
  if (response === "error") throw new Error("flag request failed (simulated)");
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/flags.json`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`flag request failed: ${res.status}`);
  const flags = await res.json();
  return flags[EXPERIMENT.id]?.enabled === true;
}

/**
 * 플래그를 제한 시간 안에서만 기다린다. 어떤 경우에도 예외를 던지지 않는다.
 * 제한 시간 뒤에 도착한 응답은 화면에 쓰지 않고 onLate로 알리기만 한다.
 */
export async function loadFlag(options: {
  /** 제어 패널의 ON/OFF. 서버 설정을 바꾸는 동작을 대신한다. */
  enabled: boolean;
  response: FlagResponse;
  timeoutMs?: number;
  onLate?: (status: "on" | "off") => void;
}): Promise<FlagStatus> {
  const request = requestFlag(options.response).then((on): FlagStatus =>
    on && options.enabled ? "on" : "off",
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<FlagStatus>((resolve) => {
    timer = setTimeout(() => resolve("timeout"), options.timeoutMs ?? EXPERIMENT.flagTimeoutMs);
  });

  const status = await Promise.race([request.catch((): FlagStatus => "error"), timeout]);
  clearTimeout(timer);

  if (status === "timeout") {
    request.then(
      (late) => options.onLate?.(late as "on" | "off"),
      () => {},
    );
  }
  return status;
}
