import type { Variant } from "./experiment";

export type EventName =
  | "chat_room_entered"
  | "experiment_assigned"
  | "chat_ready"
  | "experiment_exposure"
  | "flag_fallback"
  | "suggestion_selected"
  | "first_message_sent"
  | "second_message_sent"
  | "message_send_failed"
  | "chat_room_left";

/**
 * live만 실험 통계에 들어간다.
 * sandbox: 설정을 바꾼 상태에서 체험한 사용자, forced: A/B를 직접 고른 사용자, tour: 가이드 전용 사용자
 */
export type DataMode = "live" | "sandbox" | "forced" | "tour";

export interface TrackedEvent {
  event_id: string;
  event_name: EventName;
  experiment_id: string;
  /** 배정된 그룹. 배정 전에 생긴 이벤트는 null이며, 분석할 때 사용자 ID로 배정 이벤트와 합친다. */
  variant: Variant | null;
  /** 실제로 그린 화면. 아직 그리지 않았으면 null. */
  rendered_variant: Variant | null;
  anonymous_user_id: string;
  session_id: string;
  timestamp: string;
  data_mode: DataMode;
  properties: Record<string, string | number | boolean | null>;
}

export const MODE_LABEL: Record<DataMode, string> = {
  live: "실험 통계 포함",
  sandbox: "설정 변경 · 통계 제외",
  forced: "강제 체험 · 통계 제외",
  tour: "가이드 · 통계 제외",
};

/** 이벤트 로그에서 "왜 기록됐는지"를 보여줄 때 쓰는 설명. */
export const EVENT_INFO: Record<EventName, { label: string; why: string }> = {
  chat_room_entered: {
    label: "채팅방 진입",
    why: "채팅방에 들어올 때마다 남깁니다. 첫 진입 시각은 10분 전환 기준의 시작점입니다. 첫 진입에서는 아직 배정 전이라 variant가 비어 있습니다.",
  },
  experiment_assigned: {
    label: "그룹 배정",
    why: "실험 대상이 된 사용자에게 한 번만 남깁니다. 핵심 지표의 분모이며, 화면을 봤는지는 아직 알 수 없습니다.",
  },
  chat_ready: {
    label: "입력창 표시",
    why: "진입할 때마다 입력창이 그려진 시점에 남깁니다. 로딩 시간 가드레일 지표와 실제로 그린 화면을 확인하는 데 씁니다.",
  },
  experiment_exposure: {
    label: "실험 화면 노출",
    why: "배정된 화면이 뷰포트에 절반 이상 들어왔을 때 사용자당 한 번만 남깁니다. 플래그 문제로 기본 화면을 보여준 경우에는 남기지 않습니다.",
  },
  flag_fallback: {
    label: "기본 화면으로 대체",
    why: "플래그 응답이 늦거나 실패해 기본 입력창을 보여줬습니다. 배정과 화면이 어긋난 규모를 확인하는 데 씁니다.",
  },
  suggestion_selected: {
    label: "추천 메시지 선택",
    why: "추천 메시지를 눌러 입력창에 문구를 채웠습니다. 아직 전송하지 않았으므로 전환이 아닙니다. 문구 대신 추천 메시지 ID만 남깁니다.",
  },
  first_message_sent: {
    label: "첫 메시지 전송 성공",
    why: "서버가 전송 성공을 알린 뒤 사용자당 한 번만 남깁니다. 첫 진입 후 10분 이내면 전환으로 셉니다. 메시지 내용은 수집하지 않습니다.",
  },
  second_message_sent: {
    label: "두 번째 메시지 전송 성공",
    why: "첫 메시지에서 끝나지 않고 대화가 이어졌는지 보는 보조 지표입니다. 사용자당 한 번만 남깁니다.",
  },
  message_send_failed: {
    label: "메시지 전송 실패",
    why: "전송 요청이 실패했습니다. 전환으로 세지 않고 오류율 가드레일 지표에 씁니다.",
  },
  chat_room_left: {
    label: "채팅방 이탈",
    why: "채팅방을 나가거나 페이지를 닫았습니다. 메시지 없이 10초 안에 나간 사용자를 초기 이탈로 봅니다.",
  },
};
