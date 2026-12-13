"use client";

import { useStore } from "./store";
import { Badge, Card, cx, projectOf, Tag } from "./ui";
import { dday, diffDays, md } from "@/lib/dates";
import { CATEGORY_LABEL, type Category } from "@/lib/types";

// 기간 블록과 마일스톤 타임라인(12월~3월), 진행률, 리스크. 보기 위주.

const START = "2026-12-01";
const END = "2027-03-31";
const BLOCK_COLORS = ["#dbeafe", "#fde68a", "#bbf7d0", "#e9d5ff"];

export default function RoadmapView() {
  const { s } = useStore();
  const span = diffDays(START, END);
  const pos = (d: string) => `${Math.min(100, Math.max(0, (diffDays(START, d) / span) * 100))}%`;
  const months = ["2026-12-01", "2027-01-01", "2027-02-01", "2027-03-01"];
  const next = s.milestones.find((m) => !m.done && m.date >= s.today);

  const progress = (mid: string) => {
    const items = s.planItems.filter((p) => p.milestoneId === mid && p.status !== "dropped" && p.kind !== "today");
    const done = items.filter((p) => p.status === "done").length;
    return { done, total: items.length };
  };

  return (
    <div className="mx-auto max-w-6xl space-y-3">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-lg font-semibold">로드맵</h1>
        {next && (
          <span className="text-sm text-neutral-600">
            다음 마일스톤: <b>{next.title}</b> {dday(next.date, s.today)}
          </span>
        )}
      </div>

      <Card title="타임라인 (12월~3월)">
        <div className="overflow-x-auto">
          <div className="relative min-w-[720px]">
            <div className="relative h-6 text-xs text-neutral-500">
              {months.map((m) => (
                <span key={m} className="absolute border-l border-neutral-200 pl-1" style={{ left: pos(m) }}>
                  {Number(m.slice(5, 7))}월
                </span>
              ))}
            </div>
            <div className="relative h-10">
              {s.periods.map((b, i) => (
                <div
                  key={b.id}
                  className="absolute top-0 flex h-9 items-center overflow-hidden rounded px-1.5 text-xs"
                  style={{ left: pos(b.start), width: `calc(${pos(b.end)} - ${pos(b.start)})`, background: BLOCK_COLORS[i % 4] }}
                  title={b.goals.join(", ")}
                >
                  <span className="truncate">{b.title}</span>
                </div>
              ))}
            </div>
            <div className="relative h-4">
              <div className="absolute top-0 h-full w-0.5 bg-red-500" style={{ left: pos(s.today) }} title="오늘" />
            </div>
            <div className="relative" style={{ height: s.milestones.length * 22 + 8 }}>
              <div className="absolute top-0 h-full w-0.5 bg-red-500/30" style={{ left: pos(s.today) }} />
              {s.milestones.map((m, i) => (
                <div key={m.id} className="absolute flex items-center gap-1 text-xs whitespace-nowrap" style={{ left: pos(m.date), top: i * 22 }}>
                  <span className={cx("h-2.5 w-2.5 rotate-45", m.done ? "bg-neutral-400" : "")} style={{ background: m.done ? undefined : projectOf(s, m.projectId)?.color }} />
                  <span className={cx(m.done && "text-neutral-400 line-through")}>
                    {md(m.date)} {m.title}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="마일스톤 진행률">
          <ul className="space-y-2">
            {s.milestones.map((m) => {
              const p = progress(m.id);
              const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
              const n = diffDays(s.today, m.date);
              return (
                <li key={m.id}>
                  <div className="flex flex-wrap items-center gap-1.5 text-sm">
                    <Tag project={projectOf(s, m.projectId)} />
                    <span className="min-w-0 flex-1">{m.title}</span>
                    {m.tentative && <Badge tone="amber">가정·확정 필요</Badge>}
                    <Badge tone={n < 0 ? "neutral" : n <= 3 ? "red" : n <= 7 ? "amber" : "neutral"}>
                      {m.dateLabel ?? md(m.date)} {dday(m.date, s.today)}
                    </Badge>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded bg-neutral-100">
                      <div className="h-1.5 rounded bg-neutral-800" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-16 text-right text-xs text-neutral-500">{p.total ? `${p.done}/${p.total}` : "항목 없음"}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="space-y-3">
          <Card title="기간 블록 · 주간 시간 배분 목표">
            <table className="w-full text-xs">
              <thead className="text-neutral-500">
                <tr>
                  <th className="py-1 text-left font-normal">기간</th>
                  {(["paper", "career", "ax", "etri"] as Category[]).map((c) => (
                    <th key={c} className="py-1 text-right font-normal">
                      {CATEGORY_LABEL[c]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.periods.map((b) => (
                  <tr key={b.id} className={cx("border-t border-neutral-100", b.start <= s.today && s.today <= b.end && "bg-blue-50")}>
                    <td className="py-1.5">
                      <div>
                        {md(b.start)}–{md(b.end)} {b.title}
                      </div>
                      <div className="text-neutral-400">{b.goals.join(" · ")}</div>
                    </td>
                    {(["paper", "career", "ax", "etri"] as Category[]).map((c) => (
                      <td key={c} className="py-1.5 text-right">
                        {b.allocation ? `${b.allocation[c] ?? 0}%` : "-"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card title="리스크 (매니저가 계속 감시)">
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {s.risks.map((r) => (
                <li key={r.id}>{r.text}</li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
