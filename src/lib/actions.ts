import { logEvent, mutate, replaceAll, uid } from "./db";
import { applyProposal, iso, progressLine, sectionName, setFeedback, syncParent, today, todayItem } from "./rules";
import type { ActionItem, DB, DraftSection, PlanItem, Settings } from "./types";

// 사용자가 직접 하는 조작. 모두 즉시 반영되고, 단순 확인 한 줄을 규칙으로 만든다.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type UserAction = { type: string; [k: string]: any };

function findItem(db: DB, id: string): PlanItem {
  const p = db.planItems.find((x) => x.id === id);
  if (!p) throw new Error("항목을 찾을 수 없습니다.");
  return p;
}
function findAction(db: DB, id: string): ActionItem {
  const a = db.actions.find((x) => x.id === id);
  if (!a) throw new Error("할 일을 찾을 수 없습니다.");
  return a;
}

function newAction(planItemId: string | null, title: string, source: "me" | "manager"): ActionItem {
  return { id: uid(), planItemId, date: today(), title, done: false, createdAt: iso(), carried: 0, source };
}

export function runUserAction(act: UserAction): void {
  if (act.type === "importData") {
    replaceAll(act.data);
    return;
  }
  mutate((db) => {
    const ack = (text: string, extra?: string | null) =>
      setFeedback(db, `${text}${extra ? ` · ${extra}` : ""} · ${progressLine(db)}`);

    switch (act.type) {
      case "addAction": {
        const title = String(act.title ?? "").trim();
        if (!title) return;
        const planItemId = act.planItemId && db.planItems.find((p) => p.id === act.planItemId) ? act.planItemId : null;
        const a = newAction(planItemId, title, "me");
        db.actions.push(a);
        logEvent(db, "me", "create", "action", a.id, null, a);
        const extra = syncParent(db, planItemId);
        ack(`${sectionName(db, planItemId)} 기록됨`, extra);
        return;
      }
      case "toggleAction": {
        const a = findAction(db, act.id);
        a.done = !a.done;
        a.doneAt = a.done ? iso() : undefined;
        logEvent(db, "me", a.done ? "complete" : "uncomplete", "action", a.id);
        const extra = syncParent(db, a.planItemId);
        ack(a.done ? `'${a.title}' 완료` : `'${a.title}' 완료 취소`, extra);
        if (extra?.includes("자동 완료") && a.planItemId) {
          db.feedback!.undo = { label: "아직 안 끝남", action: "keepOpen", id: a.planItemId };
        }
        return;
      }
      case "editAction": {
        const a = findAction(db, act.id);
        const before = a.title;
        a.title = String(act.title ?? a.title).trim() || a.title;
        logEvent(db, "me", "update", "action", a.id, before, a.title);
        return;
      }
      case "deleteAction": {
        const a = findAction(db, act.id);
        db.actions = db.actions.filter((x) => x.id !== a.id);
        logEvent(db, "me", "delete", "action", a.id, a, null);
        syncParent(db, a.planItemId);
        ack(`'${a.title}' 삭제`);
        return;
      }
      case "moveAction": {
        const a = findAction(db, act.id);
        const before = a.planItemId;
        a.planItemId = act.planItemId || null;
        logEvent(db, "me", "link", "action", a.id, before, a.planItemId);
        syncParent(db, before);
        syncParent(db, a.planItemId);
        ack(`'${a.title}' → ${sectionName(db, a.planItemId)}`);
        return;
      }
      case "addPlanItem": {
        const title = String(act.title ?? "").trim();
        if (!title) return;
        const p: PlanItem = {
          id: uid(),
          projectId: db.projects.find((x) => x.id === act.projectId)?.id ?? "etc",
          parentId: act.parentId ?? null,
          milestoneId: act.milestoneId || null,
          level: "month",
          kind: act.kind === "answer" ? "answer" : act.kind === "recurring" ? "recurring" : "fixed",
          title,
          question: act.kind === "answer" ? String(act.question ?? "") : undefined,
          dueDate: act.dueDate || null,
          status: "active",
          source: "me",
          modified: false,
          order: Date.now(),
          createdAt: iso(),
          autoComplete: true,
          doneDates: act.kind === "recurring" ? [] : undefined,
        };
        db.planItems.push(p);
        logEvent(db, "me", "create", "planItem", p.id, null, p);
        ack(`'${title}' 추가`);
        return;
      }
      case "editPlanItem": {
        const p = findItem(db, act.id);
        const before = { title: p.title, dueDate: p.dueDate, projectId: p.projectId, milestoneId: p.milestoneId };
        if (act.title !== undefined) p.title = String(act.title).trim() || p.title;
        if (act.dueDate !== undefined) p.dueDate = act.dueDate || null;
        if (act.projectId !== undefined) p.projectId = act.projectId;
        if (act.milestoneId !== undefined) p.milestoneId = act.milestoneId || null;
        logEvent(db, "me", "update", "planItem", p.id, before, {
          title: p.title,
          dueDate: p.dueDate,
          projectId: p.projectId,
          milestoneId: p.milestoneId,
        });
        ack(`'${p.title}' 수정`);
        return;
      }
      case "deletePlanItem": {
        const p = findItem(db, act.id);
        p.status = "dropped";
        logEvent(db, "me", "drop", "planItem", p.id);
        ack(`'${p.title}' 삭제`);
        return;
      }
      case "togglePlanItem": {
        const p = findItem(db, act.id);
        p.status = p.status === "done" ? "active" : "done";
        p.doneAt = p.status === "done" ? iso() : undefined;
        if (p.status === "active") p.autoComplete = false; // 직접 다시 열었으면 자동 완료 안 함
        logEvent(db, "me", p.status === "done" ? "complete" : "uncomplete", "planItem", p.id);
        ack(p.status === "done" ? `'${p.title}' 완료` : `'${p.title}' 다시 진행`);
        return;
      }
      case "keepOpen": {
        const p = findItem(db, act.id);
        p.status = "active";
        p.doneAt = undefined;
        p.autoComplete = false;
        logEvent(db, "me", "keepOpen", "planItem", p.id);
        ack(`'${p.title}' 진행 중으로 유지 (직접 완료할 때까지)`);
        return;
      }
      case "answerPlanItem": {
        const p = findItem(db, act.id);
        p.answer = String(act.answer ?? "").trim();
        p.status = "done";
        p.doneAt = iso();
        logEvent(db, "me", "answer", "planItem", p.id, null, p.answer);
        ack(`'${p.title}' 답변 완료`);
        return;
      }
      case "toggleRecurring": {
        const p = findItem(db, act.id);
        const t = today();
        p.doneDates ??= [];
        const on = !p.doneDates.includes(t);
        p.doneDates = on ? [...p.doneDates, t] : p.doneDates.filter((d) => d !== t);
        logEvent(db, "me", on ? "complete" : "uncomplete", "recurring", p.id, null, t);
        ack(on ? `'${p.title}' 체크` : `'${p.title}' 체크 취소`);
        return;
      }
      case "acceptProposal": {
        const pr = db.proposals.find((x) => x.id === act.id);
        if (!pr || pr.status !== "pending") return;
        const msg = applyProposal(db, pr, act.edited);
        pr.status = act.edited ? "edited" : "accepted";
        pr.resolvedAt = iso();
        logEvent(db, "me", "accept", "proposal", pr.id);
        ack(`제안 승인: ${msg}`);
        return;
      }
      case "rejectProposal": {
        const pr = db.proposals.find((x) => x.id === act.id);
        if (!pr || pr.status !== "pending") return;
        pr.status = "rejected";
        pr.resolvedAt = iso();
        logEvent(db, "me", "reject", "proposal", pr.id);
        ack("제안 거절");
        return;
      }
      case "acceptDraft": {
        const pr = db.proposals.find((x) => x.id === act.id && x.type === "todayDraft");
        if (!pr || pr.status !== "pending") return;
        const sections: DraftSection[] = act.sections ?? pr.payload.sections;
        const unchanged = JSON.stringify(normalize(sections)) === JSON.stringify(normalize(pr.payload.sections));
        let n = 0;
        for (const s of sections) {
          const pid = s.planItemId && db.planItems.find((p) => p.id === s.planItemId) ? s.planItemId : null;
          for (const title of s.items) {
            if (!title.trim()) continue;
            const a = newAction(pid, title.trim(), "manager");
            db.actions.push(a);
            n++;
            logEvent(db, "me", "create", "action", a.id, null, a);
          }
          syncParent(db, pid);
        }
        pr.status = unchanged ? "accepted" : "edited";
        pr.resolvedAt = iso();
        const ti = todayItem(db, today());
        if (ti) {
          ti.status = "done";
          ti.doneAt = iso();
          ti.answer = unchanged ? "초안 그대로 수용" : "초안 수정 후 수용";
        }
        logEvent(db, "me", unchanged ? "accept" : "acceptEdited", "proposal", pr.id, pr.payload.sections, sections);
        ack(`오늘 할 일 ${n}개 확정${unchanged ? "" : " (수정 후)"}`);
        return;
      }
      case "setMemo": {
        const log = db.logs[act.date ?? today()];
        if (!log) return;
        log.memo = String(act.memo ?? "");
        logEvent(db, "me", "memo", "log", log.date);
        return;
      }
      case "closeItemThread": {
        const th = db.threads.find((t) => t.id === act.threadId);
        if (!th) return;
        const n = th.messages.length;
        if (th.summary && n > (th.notedUpTo ?? 0)) {
          const item = db.planItems.find((p) => p.id === th.planItemId);
          db.contextNotes.push({
            id: uid(),
            projectId: item?.projectId ?? null,
            text: item ? `[${item.title}] ${th.summary}` : th.summary,
            threadId: th.id,
            at: iso(),
          });
          th.notedUpTo = n;
          logEvent(db, "manager", "note", "contextNote", th.id, null, th.summary);
        }
        return;
      }
      case "deleteNote": {
        db.contextNotes = db.contextNotes.filter((n) => n.id !== act.id);
        return;
      }
      case "updateSettings": {
        const s: Partial<Settings> = act.settings ?? {};
        const before = { ...db.settings };
        if (s.dayStart && /^\d{2}:\d{2}$/.test(s.dayStart)) db.settings.dayStart = s.dayStart;
        if (s.dayEnd && /^\d{2}:\d{2}$/.test(s.dayEnd)) db.settings.dayEnd = s.dayEnd;
        if (s.model !== undefined) db.settings.model = String(s.model).trim();
        if (s.mock !== undefined) db.settings.mock = Boolean(s.mock);
        logEvent(db, "me", "update", "settings", undefined, before, db.settings);
        return;
      }
      case "dismissFeedback": {
        db.feedback = null;
        return;
      }
      case "resetDraft": {
        const log = db.logs[today()];
        if (log) log.draft = { status: "none" };
        return;
      }
      default:
        throw new Error(`알 수 없는 동작: ${act.type}`);
    }
  });
}

function normalize(sections: DraftSection[]) {
  return sections
    .map((s) => ({ planItemId: s.planItemId ?? null, items: s.items.map((x) => x.trim()).filter(Boolean) }))
    .filter((s) => s.items.length);
}
