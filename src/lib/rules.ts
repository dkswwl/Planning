import { addDays, diffDays, hmGte, localYmd, md } from "./dates";
import { iso, now, nowHM, today } from "./clock";
import { backup, logEvent, uid } from "./db";
import type { ActionItem, DailyLog, DB, Feedback, PlanItem, Proposal } from "./types";

// AI 없이 규칙으로 처리하는 것들: 하루 시작 처리, 이월, 자동 완료, 단순 확인 한 줄, 제안 반영.

export function ensureLog(db: DB, date: string): DailyLog {
  db.logs[date] ??= { date, memo: "", draft: { status: "none" }, review: { status: "none" } };
  return db.logs[date];
}

export function todayItem(db: DB, date: string): PlanItem | undefined {
  return db.planItems.find((p) => p.kind === "today" && p.date === date);
}

/** 앱을 열거나 상태를 새로 읽을 때마다 호출. 날이 바뀌면 이월 등을 한 번 처리한다. */
export function tick(db: DB): { needDraft: boolean; needReview: boolean } {
  const date = today();
  const log = ensureLog(db, date);

  // 다른 컴퓨터(또는 꺼진 서버)가 만들다 멈춘 초안·회고는 3분 뒤 다시 만들 수 있게 푼다
  for (const k of ["draft", "review"] as const) {
    const st = log[k];
    if (st.status === "generating" && (!st.at || now().getTime() - new Date(st.at).getTime() > 3 * 60_000)) {
      log[k] = { status: "none" };
    }
  }

  if (db.meta.lastTickDate !== date) {
    backup(date);
    // 못 끝낸 일은 내일(오늘)로 자동 이월
    for (const a of db.actions) {
      if (!a.done && a.date < date) {
        const before = a.date;
        a.date = date;
        a.carried += 1;
        logEvent(db, "system", "carry", "action", a.id, before, date);
      }
    }
    // 지난 '오늘 할 일' 중 수용하지 않은 것은 정리
    for (const p of db.planItems) {
      if (p.kind === "today" && p.date && p.date < date && p.status === "active") {
        p.status = "dropped";
        logEvent(db, "system", "expire", "planItem", p.id);
      }
    }
    // 지난 초안 제안도 만료
    for (const pr of db.proposals) {
      if (pr.type === "todayDraft" && pr.status === "pending" && pr.payload?.date < date) pr.status = "rejected";
    }
    db.meta.lastTickDate = date;
    db.feedback = null;
  }

  if (!todayItem(db, date)) {
    const p: PlanItem = {
      id: `today-${date}`,
      projectId: "etc",
      parentId: null,
      milestoneId: null,
      level: "day",
      kind: "today",
      title: `오늘 할 일 (${md(date)})`,
      question: "매니저 초안을 확인하고 수용하세요.",
      dueDate: date,
      date,
      status: "active",
      source: "manager",
      modified: false,
      order: 0,
      createdAt: iso(),
      autoComplete: false,
    };
    db.planItems.push(p);
    logEvent(db, "system", "create", "planItem", p.id);
  }

  const t = nowHM();
  return {
    needDraft: hmGte(t, db.settings.dayStart) && log.draft.status === "none" && todayItem(db, date)?.status === "active",
    needReview: hmGte(t, db.settings.dayEnd) && log.review.status === "none",
  };
}

export function todayActions(db: DB, date = today()): ActionItem[] {
  return db.actions.filter((a) => a.date === date);
}

export function progressLine(db: DB): string {
  const list = todayActions(db);
  const done = list.filter((a) => a.done).length;
  return `오늘 계획 ${done}/${list.length}`;
}

export function sectionName(db: DB, planItemId: string | null): string {
  if (!planItemId) return "기타";
  return db.planItems.find((p) => p.id === planItemId)?.title ?? "기타";
}

/** 세부 항목이 모두 끝나면 상위 항목 자동 완료. 반대로 새 할 일이 생기면 다시 연다. */
export function syncParent(db: DB, planItemId: string | null): string | null {
  if (!planItemId) return null;
  const p = db.planItems.find((x) => x.id === planItemId);
  if (!p || p.kind === "today" || p.kind === "recurring") return null;
  const acts = db.actions.filter((a) => a.planItemId === planItemId);
  const allDone = acts.length > 0 && acts.every((a) => a.done);
  if (allDone && p.status === "active" && p.autoComplete) {
    p.status = "done";
    p.doneAt = iso();
    logEvent(db, "system", "autoComplete", "planItem", p.id);
    return `'${p.title}' 세부 항목 모두 완료 → 자동 완료`;
  }
  if (!allDone && p.status === "done" && acts.some((a) => !a.done)) {
    p.status = "active";
    p.doneAt = undefined;
    logEvent(db, "system", "reopen", "planItem", p.id);
    return `'${p.title}' 다시 진행 중`;
  }
  return null;
}

function resolveProjectId(db: DB, v: unknown): string {
  if (typeof v !== "string" || !v) return "etc";
  const byId = db.projects.find((p) => p.id === v);
  if (byId) return byId.id;
  const lower = v.toLowerCase();
  const byName = db.projects.find((p) => p.name.toLowerCase() === lower || p.name.toLowerCase().startsWith(lower));
  return byName?.id ?? "etc";
}

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** 승인된 매니저 제안을 실제 데이터에 반영 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyProposal(db: DB, pr: Proposal, edited?: any): string {
  const payload = edited ?? pr.payload ?? {};
  const at = iso();
  switch (pr.type) {
    case "addItem": {
      const parent = payload.parentId ? db.planItems.find((p) => p.id === payload.parentId) : undefined;
      const p: PlanItem = {
        id: uid(),
        projectId: resolveProjectId(db, payload.projectId ?? parent?.projectId),
        parentId: parent?.id ?? null,
        milestoneId: db.milestones.find((m) => m.id === payload.milestoneId)?.id ?? parent?.milestoneId ?? null,
        level: "month",
        kind: payload.kind === "answer" ? "answer" : "fixed",
        title: String(payload.title ?? "새 항목"),
        question: payload.kind === "answer" ? String(payload.question ?? "") : undefined,
        dueDate: isDate(payload.dueDate) ? payload.dueDate : null,
        status: "active",
        source: "manager",
        modified: false,
        order: Date.now(),
        createdAt: at,
        autoComplete: true,
      };
      db.planItems.push(p);
      logEvent(db, "manager", "create", "planItem", p.id, null, p);
      return `'${p.title}' 추가됨`;
    }
    case "updateItem": {
      const p = db.planItems.find((x) => x.id === pr.targetId);
      if (!p) return "대상 항목이 없어 반영하지 못함";
      const before = { title: p.title, dueDate: p.dueDate, projectId: p.projectId };
      if (payload.title) p.title = String(payload.title);
      if (payload.dueDate !== undefined) p.dueDate = isDate(payload.dueDate) ? payload.dueDate : p.dueDate;
      if (payload.projectId) p.projectId = resolveProjectId(db, payload.projectId);
      p.modified = true;
      if (pr.threadId) p.threadId = pr.threadId;
      logEvent(db, "manager", "update", "planItem", p.id, before, { title: p.title, dueDate: p.dueDate, projectId: p.projectId });
      return `'${p.title}' 수정됨`;
    }
    case "deleteItem": {
      const p = db.planItems.find((x) => x.id === pr.targetId);
      if (!p) return "대상 항목이 없음";
      p.status = "dropped";
      logEvent(db, "manager", "drop", "planItem", p.id);
      return `'${p.title}' 삭제됨`;
    }
    case "linkAction": {
      const a = db.actions.find((x) => x.id === pr.targetId);
      const p = db.planItems.find((x) => x.id === payload.planItemId);
      if (!a || !p) return "연결 대상이 없음";
      const before = a.planItemId;
      a.planItemId = p.id;
      logEvent(db, "manager", "link", "action", a.id, before, p.id);
      syncParent(db, p.id);
      return `'${a.title}' → '${p.title}' 연결`;
    }
    case "addMilestone": {
      const m = {
        id: uid(),
        projectId: resolveProjectId(db, payload.projectId),
        date: isDate(payload.date) ? payload.date : addDays(today(), 7),
        title: String(payload.title ?? "새 마일스톤"),
        tentative: Boolean(payload.tentative),
        done: false,
      };
      db.milestones.push(m);
      db.milestones.sort((a, b) => a.date.localeCompare(b.date));
      logEvent(db, "manager", "create", "milestone", m.id, null, m);
      return `마일스톤 '${m.title}' 추가됨`;
    }
    case "addProject": {
      const name = String(payload.name ?? "").trim();
      if (!name) return "이름 없는 프로젝트";
      if (db.projects.find((p) => p.name === name)) return `'${name}' 이미 있음`;
      const cat = ["paper", "career", "ax", "etri", "other"].includes(payload.category) ? payload.category : "other";
      const p = { id: uid(), name, color: "#0f766e", category: cat };
      db.projects.splice(db.projects.length - 1, 0, p);
      logEvent(db, "manager", "create", "project", p.id, null, p);
      return `프로젝트 '${name}' 추가됨`;
    }
    case "todayDraft":
      return "";
  }
}

/** 마일스톤 D-7, D-3 경고 */
export function milestoneWarnings(db: DB): string[] {
  const t = today();
  const out: string[] = [];
  for (const m of db.milestones) {
    if (m.done) continue;
    const n = diffDays(t, m.date);
    if (n >= 0 && n <= 7) out.push(`${n <= 3 ? "⚠" : "·"} ${m.title} ${n === 0 ? "D-day" : `D-${n}`}${m.tentative ? " (가정)" : ""}`);
  }
  return out;
}

/** 간단한 제안이 필요한 상황인지 (계획 밖 일, 기한 위험, 멈춤) */
export function quickTriggers(db: DB): { key: string; text: string }[] {
  const t = today();
  const out: { key: string; text: string }[] = [];
  const acts = todayActions(db, t);

  const pendingLinks = new Set(
    db.proposals.filter((p) => p.type === "linkAction" && p.status === "pending").map((p) => p.targetId),
  );
  const loose = acts.filter((a) => !a.planItemId && !pendingLinks.has(a.id));
  if (loose.length) {
    out.push({
      key: `loose:${loose.map((a) => a.id).sort().join(",")}`,
      text: `기타 섹션에 연결 안 된 입력 ${loose.length}개: ${loose.map((a) => `[${a.id}] ${a.title}`).join(", ")}`,
    });
  }
  const offPlan = acts.filter((a) => !a.planItemId).length;
  if (acts.length >= 4 && offPlan / acts.length >= 0.4) {
    out.push({ key: `offplan:${t}:${Math.floor(offPlan / 2)}`, text: `오늘 입력 ${acts.length}개 중 계획 밖 ${offPlan}개` });
  }

  for (const m of db.milestones) {
    if (m.done) continue;
    const n = diffDays(t, m.date);
    if (n < 0 || n > 3) continue;
    const open = db.planItems.filter((p) => p.milestoneId === m.id && p.status === "active");
    if (open.length) {
      out.push({
        key: `deadline:${m.id}:${t}`,
        text: `마일스톤 '${m.title}' D-${n}, 미완료 항목: ${open.map((p) => p.title).join(", ")}`,
      });
    }
  }

  for (const p of db.planItems) {
    if (p.status !== "active" || p.kind !== "fixed") continue;
    const acts2 = db.actions.filter((a) => a.planItemId === p.id);
    if (!acts2.length || acts2.every((a) => a.done)) continue;
    const last = acts2.map((a) => a.doneAt ?? a.createdAt).sort().at(-1)!;
    if (diffDays(localYmd(last), t) >= 3) {
      out.push({ key: `stalled:${p.id}:${t}`, text: `'${p.title}' ${diffDays(localYmd(last), t)}일째 진전 없음` });
    }
  }

  return out.filter((x) => !db.meta.quickKeys.includes(x.key));
}

export function setFeedback(db: DB, text: string, level: Feedback["level"] = "ack", undo?: Feedback["undo"]) {
  db.feedback = { text, at: iso(), level, undo };
}

export { nowHM, today, iso };
