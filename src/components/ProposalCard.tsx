"use client";

import { useStore } from "./store";
import { Badge, Button, cx } from "./ui";
import type { ClientState, Proposal } from "@/lib/types";
import { md } from "@/lib/dates";

const ORIGIN: Record<string, string> = {
  quick: "입력 확인",
  review: "회고",
  chat: "채팅",
  itemChat: "항목 대화",
  answer: "답변",
  draft: "초안",
};

export function describeProposal(s: ClientState, p: Proposal): string {
  const item = (id?: string) => s.planItems.find((x) => x.id === id)?.title ?? "(없는 항목)";
  const proj = (id?: string) => s.projects.find((x) => x.id === id || x.name === id)?.name ?? id ?? "기타";
  const pl = p.payload ?? {};
  switch (p.type) {
    case "addItem":
      return `추가: [${proj(pl.projectId)}] ${pl.title}${pl.dueDate ? ` (~${md(pl.dueDate)})` : ""}${pl.kind === "answer" ? " · 답변형" : ""}${pl.parentId ? ` · '${item(pl.parentId)}' 아래` : ""}`;
    case "updateItem": {
      const cur = s.planItems.find((x) => x.id === p.targetId);
      const parts: string[] = [];
      if (pl.title) parts.push(`제목 → ${pl.title}`);
      if (pl.dueDate) parts.push(`기한 ${cur?.dueDate ? md(cur.dueDate) : "없음"} → ${md(pl.dueDate)}`);
      if (pl.projectId) parts.push(`태그 → ${proj(pl.projectId)}`);
      return `변경: ${item(p.targetId)} · ${parts.join(", ") || "내용 없음"}`;
    }
    case "deleteItem":
      return `삭제: ${item(p.targetId)}`;
    case "linkAction": {
      const a = s.actions.find((x) => x.id === p.targetId);
      return `연결: '${a?.title ?? "?"}' → ${item(pl.planItemId)}`;
    }
    case "addMilestone":
      return `마일스톤 추가: ${pl.title} (${pl.date})`;
    case "addProject":
      return `프로젝트 추가: ${pl.name}`;
    default:
      return p.type;
  }
}

export default function ProposalCard({ p, compact }: { p: Proposal; compact?: boolean }) {
  const { s, act } = useStore();
  const done = p.status !== "pending";
  return (
    <div className={cx("rounded-md border px-2.5 py-2", done ? "border-neutral-100 bg-neutral-50 text-neutral-500" : "border-amber-200 bg-amber-50")}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm">{describeProposal(s, p)}</div>
          {p.reason && !compact && <div className="mt-0.5 text-xs text-neutral-500">{p.reason}</div>}
        </div>
        {!compact && <Badge>{ORIGIN[p.origin] ?? p.origin}</Badge>}
      </div>
      <div className="mt-1.5 flex gap-1">
        {done ? (
          <span className="text-xs">{p.status === "rejected" ? "거절함" : "반영함"}</span>
        ) : (
          <>
            <Button size="sm" variant="primary" onClick={() => act("acceptProposal", { id: p.id })}>
              승인
            </Button>
            <Button size="sm" variant="ghost" onClick={() => act("rejectProposal", { id: p.id })}>
              거절
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
