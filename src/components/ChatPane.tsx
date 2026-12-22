"use client";

import { useEffect, useRef } from "react";
import { CHARACTER } from "@/lib/chat";
import { enterRoom, leaveRoom, retryMessage, useCurrentUser, useStore, type Message } from "@/lib/store";
import { Composer, ComposerSkeleton } from "./Composer";
import { Portrait } from "./Portrait";

const GREETING: Message[] = CHARACTER.greeting.map((text, i) => ({
  id: `greeting-${i}`,
  from: "character",
  text,
  status: "sent",
}));

/** 사용자가 보는 채팅 서비스. 실험 정보는 이 화면에 드러내지 않는다. */
export function ChatPane() {
  const room = useStore((s) => s.room);
  const inLobby = useStore((s) => s.booted && !s.introOpen && s.room.status === "lobby");

  return (
    <div className="wall flex h-full min-h-0 flex-col">
      {inLobby ? (
        <Lobby />
      ) : (
        <>
          <RoomHeader canLeave={room.status !== "lobby"} />
          <Messages />
          <div data-tour="composer" className="px-4 pt-3 pb-4">
            {room.decision ? (
              <Composer key={room.entryId} rendered={room.decision.rendered} />
            ) : (
              <ComposerSkeleton />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function RoomHeader({ canLeave }: { canLeave: boolean }) {
  return (
    <header className="flex items-center gap-3 border-b border-mint-deep/25 bg-wall px-4 py-3">
      <Portrait className="h-14 w-12" />
      <div className="min-w-0 flex-1">
        <h2 className="font-letter text-xl leading-tight">{CHARACTER.name}</h2>
        <p className="text-[13px] text-sub">{CHARACTER.role}</p>
      </div>
      <button
        type="button"
        onClick={leaveRoom}
        disabled={!canLeave}
        className="min-h-10 rounded-lg px-3 text-sm text-sub hover:bg-mint/50 hover:text-ink"
      >
        나가기
      </button>
    </header>
  );
}

function Messages() {
  const user = useCurrentUser();
  const typing = useStore((s) => s.typingFor !== null && s.typingFor === s.currentId);
  const pane = useStore((s) => s.view);
  const messages = user?.messages ?? GREETING;
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length, typing, pane]);

  return (
    <div
      ref={listRef}
      role="log"
      aria-label="대화 내용"
      tabIndex={0}
      className="min-h-0 flex-1 overflow-y-auto px-4 py-5"
    >
      <ol className="flex flex-col gap-2">
        {messages.map((message) => (
          <Bubble key={message.id} message={message} />
        ))}
      </ol>
      {typing && (
        <p className="mt-2 w-fit rounded-2xl rounded-bl-md bg-white px-4 py-2.5 text-sm text-sub">
          답장을 쓰고 있어요
        </p>
      )}
    </div>
  );
}

function Bubble({ message }: { message: Message }) {
  if (message.from === "character") {
    return (
      <li className="rise max-w-[82%] self-start rounded-2xl rounded-bl-md bg-white px-4 py-2.5 text-[15px] leading-relaxed shadow-[0_1px_0_rgb(47_107_90/0.18)]">
        {message.text}
      </li>
    );
  }
  return (
    <li className="rise flex max-w-[82%] flex-col items-end gap-1 self-end">
      <p
        className={`rounded-2xl rounded-br-md bg-mint-deep px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-white transition-opacity ${message.status === "sending" ? "opacity-60" : ""}`}
      >
        {message.text}
      </p>
      {message.status === "sending" && <span className="text-xs text-sub">보내는 중</span>}
      {message.status === "failed" && (
        <span role="alert" className="flex items-center gap-1 text-[13px] text-bad">
          전송하지 못했어요
          <button
            type="button"
            onClick={() => retryMessage(message.id)}
            className="min-h-8 rounded px-1.5 font-medium underline underline-offset-2"
          >
            다시 보내기
          </button>
        </span>
      )}
    </li>
  );
}

function Lobby() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
      <Portrait className="h-44 w-[152px] -rotate-2" />
      <div>
        <h2 className="font-letter text-3xl">{CHARACTER.name}</h2>
        <p className="mt-1 text-[15px] text-sub">{CHARACTER.role}</p>
      </div>
      <button
        type="button"
        onClick={() => enterRoom()}
        className="min-h-12 rounded-xl bg-post px-6 font-medium text-white transition-colors hover:bg-post-deep"
      >
        채팅방 들어가기
      </button>
    </div>
  );
}
