"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "./store";
import { Button, Card, Spinner } from "./ui";
import ProposalCard from "./ProposalCard";

const EXAMPLES = [
  "BOTAE 프로젝트를 로드맵에 등록하고 싶어",
  "이번 주 시간 배분이 목표대로 가고 있어?",
  "협업 파트가 12/22보다 늦어지면 NAMI 일정은 어떻게 바꾸지?",
];

export default function ChatView() {
  const { s, mgr } = useStore();
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const thread = s.threads.find((t) => t.id === "global");
  const busy = s.busy.includes("chat");
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [thread?.messages.length, busy]);

  const send = async (m = text) => {
    if (!m.trim() || busy) return;
    setText("");
    await mgr("chat", { message: m.trim() });
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-3 lg:grid-cols-[1fr_300px]">
      <Card title="매니저 채팅" right={<span className="text-xs text-neutral-400">로드맵·프로젝트 등록, 상세 질문, 자유 대화</span>}>
        <div className="flex h-[calc(100vh-170px)] min-h-80 flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {!thread?.messages.length && (
              <div className="space-y-2 text-sm text-neutral-500">
                <p>프로젝트나 그 상위 범위를 등록하면 매니저가 맥락, 구성, 기한을 묻고 결과물 단위 일정을 제안합니다. 제안은 승인해야 반영됩니다.</p>
                <div className="flex flex-wrap gap-1">
                  {EXAMPLES.map((e) => (
                    <Button key={e} size="sm" onClick={() => send(e)}>
                      {e}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {thread?.messages.map((m, i) => (
              <div key={i} className={m.role === "me" ? "flex justify-end" : ""}>
                {m.role === "me" ? (
                  <div className="max-w-[80%] rounded-lg bg-neutral-900 px-3 py-2 text-sm whitespace-pre-wrap text-white">{m.text}</div>
                ) : (
                  <div className="max-w-[90%] space-y-1.5">
                    <div className="rounded-lg bg-neutral-100 px-3 py-2 text-sm whitespace-pre-wrap">{m.text}</div>
                    {m.proposalIds?.map((id) => {
                      const p = s.proposals.find((x) => x.id === id);
                      return p ? <ProposalCard key={id} p={p} /> : null;
                    })}
                  </div>
                )}
              </div>
            ))}
            {busy && <Spinner label="매니저 답변 중 (수 초~수십 초)" />}
            <div ref={endRef} />
          </div>
          <div className="mt-2 flex gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={2}
              placeholder="메시지 (Enter 보내기, Shift+Enter 줄바꿈)"
              className="min-w-0 flex-1 resize-none rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
            />
            <Button variant="primary" onClick={() => send()} disabled={busy || !text.trim()}>
              보내기
            </Button>
          </div>
        </div>
      </Card>
      <ContextNotes />
    </div>
  );
}

function ContextNotes() {
  const { s, act } = useStore();
  const notes = [...s.contextNotes].reverse();
  return (
    <Card title="맥락 노트" right={<span className="text-xs text-neutral-400">{notes.length}</span>}>
      <p className="mb-2 text-xs text-neutral-500">대화가 끝날 때마다 남는 결정 요약입니다. 큰 계획을 짤 때 매니저는 대화 원문 대신 이것을 읽습니다.</p>
      <ul className="max-h-[60vh] space-y-1.5 overflow-y-auto">
        {notes.map((n) => (
          <li key={n.id} className="group rounded bg-neutral-50 px-2 py-1 text-xs">
            <div className="flex justify-between gap-1 text-neutral-400">
              <span>
                {n.at.slice(5, 10)} {s.projects.find((p) => p.id === n.projectId)?.name ?? ""}
              </span>
              <button className="opacity-0 group-hover:opacity-100 hover:text-red-500" onClick={() => act("deleteNote", { id: n.id })}>
                ✕
              </button>
            </div>
            {n.text}
          </li>
        ))}
        {notes.length === 0 && <li className="text-xs text-neutral-400">아직 없음</li>}
      </ul>
    </Card>
  );
}
