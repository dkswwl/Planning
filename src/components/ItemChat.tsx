"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "./store";
import { Button, Modal, Spinner, Tag, projectOf } from "./ui";
import ProposalCard from "./ProposalCard";
import { md } from "@/lib/dates";

// 항목 옆에서 매니저와 짧게 대화하는 팝업. 닫을 때 결정 요약 한 줄이 맥락 노트에 남는다.
export default function ItemChat({ planItemId }: { planItemId: string }) {
  const { s, mgr, act, openItemChat } = useStore();
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const item = s.planItems.find((p) => p.id === planItemId);
  const thread = s.threads.find((t) => t.scope === "item" && t.planItemId === planItemId);
  const busy = s.busy.includes(`item:${planItemId}`);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [thread?.messages.length, busy]);

  if (!item) return null;

  const close = () => {
    if (thread) void act("closeItemThread", { threadId: thread.id });
    openItemChat(null);
  };
  const send = async () => {
    const m = text.trim();
    if (!m || busy) return;
    setText("");
    await mgr("itemChat", { planItemId, message: m });
  };

  return (
    <Modal
      onClose={close}
      title={
        <span className="flex items-center gap-2">
          <Tag project={projectOf(s, item.projectId)} />
          <span className="truncate">{item.title}</span>
          {item.dueDate && <span className="text-xs font-normal text-neutral-500">~{md(item.dueDate)}</span>}
        </span>
      }
    >
      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {!thread?.messages.length && <p className="text-sm text-neutral-500">이 항목의 기한이나 구성을 매니저와 짧게 정합니다. 예: &quot;12/20까지로 미루자&quot;</p>}
        {thread?.messages.map((m, i) => (
          <div key={i} className={m.role === "me" ? "flex justify-end" : ""}>
            <div className={m.role === "me" ? "max-w-[85%] rounded-lg bg-neutral-900 px-3 py-1.5 text-sm text-white" : "max-w-[90%] space-y-1.5"}>
              {m.role === "manager" ? <div className="rounded-lg bg-neutral-100 px-3 py-1.5 text-sm whitespace-pre-wrap">{m.text}</div> : m.text}
              {m.proposalIds?.map((id) => {
                const p = s.proposals.find((x) => x.id === id);
                return p ? <ProposalCard key={id} p={p} compact /> : null;
              })}
            </div>
          </div>
        ))}
        {busy && <Spinner label="매니저 답변 중" />}
        {thread?.summary && <div className="border-t border-dashed border-neutral-200 pt-2 text-xs text-neutral-500">결정 요약: {thread.summary}</div>}
        <div ref={endRef} />
      </div>
      <div className="flex gap-2 border-t border-neutral-100 p-3">
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && send()}
          placeholder="매니저에게 말하기"
          className="min-w-0 flex-1 rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
        />
        <Button variant="primary" onClick={send} disabled={busy || !text.trim()}>
          보내기
        </Button>
      </div>
    </Modal>
  );
}
