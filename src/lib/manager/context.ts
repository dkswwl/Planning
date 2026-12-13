import { addDays, dday, diffDays, localYmd, mdw } from "../dates";
import { nowHM, today } from "../clock";
import type { DB } from "../types";
import { CATEGORY_LABEL } from "../types";

// 매니저에게 넘기는 맥락. 대화 원문 대신 결정 요약(맥락 노트)을 넣어 짧게 유지한다.

export function buildContext(db: DB, opts: { focusItemId?: string } = {}) {
  const t = today();
  const yest = addDays(t, -1);
  const proj = (id: string) => db.projects.find((p) => p.id === id)?.name ?? id;
  const period = db.periods.find((b) => b.start <= t && t <= b.end) ?? db.periods.find((b) => b.start > t);

  const items = db.planItems
    .filter((p) => p.kind !== "today" && (p.status === "active" || (p.doneAt && diffDays(localYmd(p.doneAt), t) <= 7)))
    .map((p) => {
      const acts = db.actions.filter((a) => a.planItemId === p.id);
      const last = acts.map((a) => a.doneAt ?? a.createdAt).sort().at(-1);
      return {
        id: p.id,
        project: proj(p.projectId),
        title: p.title,
        kind: p.kind,
        status: p.status,
        due: p.dueDate ? `${p.dueDate} (${dday(p.dueDate, t)})` : null,
        parentId: p.parentId ?? undefined,
        milestoneId: p.milestoneId ?? undefined,
        question: p.kind === "answer" ? p.question : undefined,
        answer: p.answer,
        actions: acts.length ? `${acts.filter((a) => a.done).length}/${acts.length} 완료` : "기록 없음",
        lastActivity: last ? localYmd(last) : undefined,
        recurringToday: p.kind === "recurring" ? (p.doneDates ?? []).includes(t) : undefined,
      };
    });

  const actionView = (date: string) =>
    db.actions
      .filter((a) => a.date === date || (a.doneAt && localYmd(a.doneAt) === date && date !== t))
      .map((a) => ({
        id: a.id,
        section: a.planItemId ?? "기타",
        title: a.title,
        done: a.done,
        carried: a.carried || undefined,
      }));

  const yesterdayDone = db.actions
    .filter((a) => a.doneAt && localYmd(a.doneAt) === yest)
    .map((a) => ({ section: a.planItemId ?? "기타", title: a.title }));

  return {
    now: `${mdw(t)} ${nowHM()} (${t})`,
    dayStart: db.settings.dayStart,
    dayEnd: db.settings.dayEnd,
    period: period
      ? {
          title: period.title,
          range: `${period.start} ~ ${period.end}`,
          goals: period.goals,
          allocationTarget: period.allocation
            ? Object.fromEntries(Object.entries(period.allocation).map(([k, v]) => [CATEGORY_LABEL[k as keyof typeof CATEGORY_LABEL], `${v}%`]))
            : "미정",
        }
      : null,
    projects: db.projects.map((p) => ({ id: p.id, name: p.name, group: CATEGORY_LABEL[p.category] })),
    milestones: db.milestones.map((m) => ({
      id: m.id,
      date: m.dateLabel ?? m.date,
      dday: dday(m.date, t),
      title: m.title,
      project: proj(m.projectId),
      tentative: m.tentative || undefined,
      done: m.done || undefined,
    })),
    risks: db.risks.map((r) => r.text),
    items,
    todayActions: actionView(t),
    yesterday: { done: yesterdayDone, memo: db.logs[yest]?.memo || undefined, review: db.logs[yest]?.review.summary },
    contextNotes: db.contextNotes.slice(-30).map((n) => `${localYmd(n.at)} ${n.projectId ? proj(n.projectId) + ": " : ""}${n.text}`),
    pendingProposals: db.proposals
      .filter((p) => p.status === "pending" && p.type !== "todayDraft")
      .map((p) => ({ type: p.type, targetId: p.targetId, payload: p.payload })),
    focusItem: opts.focusItemId,
  };
}
