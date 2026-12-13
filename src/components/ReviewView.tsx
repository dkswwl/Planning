"use client";

import { useState } from "react";
import { useStore } from "./store";
import { Badge, Button, Card, projectOf, Spinner, Tag } from "./ui";
import ProposalCard from "./ProposalCard";
import { localYmd, mdw } from "@/lib/dates";

// 일별 로그(체크 결과 자동 + 한 줄 메모) + 오늘 회고

export default function ReviewView() {
  const { s } = useStore();
  const [date, setDate] = useState(s.today);
  if (!s.logs[date]) return <p className="text-sm text-neutral-500">기록이 없습니다.</p>;
  return <DayReview key={date} date={date} setDate={setDate} />;
}

function DayReview({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const { s, act, mgr } = useStore();
  const dates = Object.keys(s.logs).sort().reverse();
  const log = s.logs[date];
  const [memo, setMemo] = useState(log.memo);

  const isToday = date === s.today;
  const doneActs = s.actions.filter((a) => a.done && a.doneAt && localYmd(a.doneAt) === date);
  const planned = s.actions.filter((a) => a.date === date);
  const recurring = s.planItems.filter((p) => p.kind === "recurring" && (p.doneDates ?? []).includes(date));
  const busy = s.busy.includes("review") || log.review.status === "generating";

  const byItem = new Map<string | null, typeof doneActs>();
  for (const a of doneActs) byItem.set(a.planItemId, [...(byItem.get(a.planItemId) ?? []), a]);

  const drafts = s.proposals.filter((p) => p.type === "todayDraft" && p.status !== "pending");
  const unchanged = drafts.filter((p) => p.status === "accepted").length;

  const saveMemo = () => memo !== log.memo && act("setMemo", { date, memo });

  return (
    <div className="mx-auto max-w-5xl space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold">회고</h1>
        <select value={date} onChange={(e) => setDate(e.target.value)} className="rounded border border-neutral-300 px-2 py-1 text-sm">
          {dates.map((d) => (
            <option key={d} value={d}>
              {mdw(d)}
            </option>
          ))}
        </select>
        <span className="text-xs text-neutral-500">
          초안 그대로 수용 {unchanged}/{drafts.length}
          {drafts.length ? ` (${Math.round((unchanged / drafts.length) * 100)}%)` : ""} · 매니저 품질 지표
        </span>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card title={`일별 로그 · ${mdw(date)}`} right={<span className="text-xs text-neutral-500">{isToday ? `오늘 계획 ${planned.filter((a) => a.done).length}/${planned.length}` : ""}</span>}>
          <div className="space-y-3">
            {[...byItem.entries()].map(([pid, list]) => {
              const item = s.planItems.find((p) => p.id === pid);
              return (
                <div key={pid ?? "etc"}>
                  <div className="mb-0.5 flex items-center gap-1.5 text-xs text-neutral-500">
                    <Tag project={projectOf(s, item?.projectId ?? "etc")} /> {item?.title ?? "기타"}
                  </div>
                  <ul className="list-disc pl-5 text-sm">
                    {list.map((a) => (
                      <li key={a.id}>{a.title}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {recurring.map((p) => (
              <div key={p.id} className="text-sm text-neutral-600">
                ✓ {p.title}
              </div>
            ))}
            {doneActs.length === 0 && recurring.length === 0 && <p className="text-sm text-neutral-400">완료한 일이 없습니다.</p>}
            <div>
              <label className="text-xs text-neutral-500">한 줄 메모</label>
              <textarea
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                onBlur={saveMemo}
                rows={2}
                placeholder="오늘 한 줄 (회고 때 매니저가 읽습니다)"
                className="w-full resize-none rounded border border-neutral-300 px-2 py-1 text-sm"
              />
            </div>
          </div>
        </Card>

        <Card
          title="오늘 회고"
          right={
            isToday && (
              <Button
                size="sm"
                variant={log.review.status === "none" ? "primary" : "outline"}
                disabled={busy}
                onClick={async () => {
                  await saveMemo();
                  await mgr("review");
                }}
              >
                {log.review.status === "none" ? `마감하고 회고 받기 (${s.settings.dayEnd} 자동)` : "회고 다시 받기"}
              </Button>
            )
          }
        >
          {busy ? (
            <Spinner label="계획 대비 실제를 정리하는 중" />
          ) : log.review.status === "ready" ? (
            <div className="space-y-3 text-sm">
              <p className="whitespace-pre-wrap">{log.review.summary}</p>
              {!!log.review.carry?.length && (
                <div>
                  <div className="mb-0.5 text-xs text-neutral-500">이월·재배치</div>
                  <ul className="list-disc pl-5">
                    {log.review.carry.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
              {log.review.tomorrow && (
                <div>
                  <div className="mb-0.5 text-xs text-neutral-500">내일 초안 방향</div>
                  <p>{log.review.tomorrow}</p>
                </div>
              )}
              <div className="space-y-1.5">
                {log.review.proposalIds?.map((id) => {
                  const p = s.proposals.find((x) => x.id === id);
                  return p ? <ProposalCard key={id} p={p} /> : null;
                })}
              </div>
              {log.closedAt && <Badge>마감 {new Date(log.closedAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</Badge>}
            </div>
          ) : log.review.status === "error" ? (
            <p className="text-sm text-red-600">회고 생성 실패: {log.review.error}</p>
          ) : (
            <p className="text-sm text-neutral-500">
              {s.settings.dayEnd}에 매니저가 계획 대비 실제 요약, 이월·재배치 제안, 내일 초안 방향을 정리합니다. 마감 버튼으로 앞당길 수 있습니다.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
