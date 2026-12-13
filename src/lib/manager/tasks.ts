import { HOST, load, logEvent, mutate, uid } from "../db";
import { iso, quickTriggers, setFeedback, today, todayItem, ensureLog } from "../rules";
import { addDays } from "../dates";
import type { DB, DraftSection, Proposal, ProposalOrigin, ProposalType } from "../types";
import { callClaude, extractJson } from "./claude";
import { buildContext } from "./context";
import { answerPrompt, chatPrompt, draftPrompt, itemChatPrompt, quickPrompt, reviewPrompt, SYSTEM } from "./prompts";

// 매니저 작업들. 매니저가 쓰는 것은 모두 Proposal(제안)로만 저장되고, 승인해야 반영된다.

const g = globalThis as unknown as { __busy?: Set<string> };
export const busy: Set<string> = (g.__busy ??= new Set());

const MOCK_ENV = process.env.MANAGER_MOCK === "1";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

async function ask(task: string, prompt: string, mock: () => Json): Promise<Json> {
  const db = load();
  const useMock = MOCK_ENV || db.settings.mock;
  const start = Date.now();
  try {
    let out: Json;
    if (useMock) {
      await new Promise((r) => setTimeout(r, 400));
      out = mock();
    } else {
      out = extractJson(await callClaude(SYSTEM, prompt, db.settings.model));
    }
    mutate((d) => {
      d.meta.calls.push({ at: iso(), task, ms: Date.now() - start, ok: true, mock: useMock });
      d.meta.calls = d.meta.calls.slice(-500);
    });
    return out;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    mutate((d) => {
      d.meta.calls.push({ at: iso(), task, ms: Date.now() - start, ok: false, mock: useMock, error: msg.slice(0, 300) });
      setFeedback(d, `매니저 호출 실패(${task}): ${msg.slice(0, 160)}`, "error");
    });
    throw e;
  }
}

async function withBusy<T>(key: string, fn: () => Promise<T>): Promise<T | undefined> {
  if (busy.has(key)) return undefined;
  busy.add(key);
  try {
    return await fn();
  } finally {
    busy.delete(key);
  }
}

const TYPES: ProposalType[] = ["addItem", "updateItem", "deleteItem", "linkAction", "addMilestone", "addProject"];

/** 모델이 준 제안을 검증해서 pending 으로 저장 */
function storeProposals(db: DB, raw: Json, origin: ProposalOrigin, extra: Partial<Proposal> = {}): string[] {
  if (!Array.isArray(raw)) return [];
  const ids: string[] = [];
  for (const r of raw.slice(0, 5)) {
    if (!r || !TYPES.includes(r.type)) continue;
    if (["updateItem", "deleteItem"].includes(r.type) && !db.planItems.find((p) => p.id === r.targetId)) continue;
    if (r.type === "linkAction" && (!db.actions.find((a) => a.id === r.targetId) || !db.planItems.find((p) => p.id === r.payload?.planItemId)))
      continue;
    const p: Proposal = {
      id: uid(),
      type: r.type,
      origin,
      targetId: r.targetId,
      payload: r.payload ?? {},
      reason: String(r.reason ?? ""),
      status: "pending",
      createdAt: iso(),
      ...extra,
    };
    db.proposals.push(p);
    logEvent(db, "manager", "propose", "proposal", p.id, null, p);
    ids.push(p.id);
  }
  return ids;
}

// ---------- 09:00 오늘 할 일 초안 ----------

export function generateDraft() {
  return withBusy("draft", async () => {
    const date = today();
    // 다른 컴퓨터가 이미 만들고 있으면 넘긴다 (동기화 폴더를 같이 쓸 때)
    const started = mutate((d) => {
      const log = ensureLog(d, date);
      if (log.draft.status === "generating" || log.draft.status === "ready") return false;
      log.draft = { status: "generating", by: HOST, at: iso() };
      return true;
    });
    if (!started) return;
    const db = load();
    const c = buildContext(db);
    try {
      const out = await ask("draft", draftPrompt(c), () => mockDraft(db));
      mutate((d) => {
        const valid = (id: unknown) => typeof id === "string" && d.planItems.some((p) => p.id === id && p.status === "active" && p.kind !== "today");
        const sections: DraftSection[] = (Array.isArray(out.sections) ? out.sections : [])
          .map((s: Json) => ({
            planItemId: valid(s?.planItemId) ? s.planItemId : null,
            items: (Array.isArray(s?.items) ? s.items : []).map(String).filter(Boolean),
          }))
          .filter((s: DraftSection) => s.items.length);
        const pr: Proposal = {
          id: uid(),
          type: "todayDraft",
          origin: "draft",
          targetId: todayItem(d, date)?.id,
          payload: { date, note: String(out.note ?? ""), sections },
          reason: String(out.note ?? ""),
          status: "pending",
          createdAt: iso(),
        };
        d.proposals.push(pr);
        logEvent(d, "manager", "propose", "proposal", pr.id, null, pr);
        ensureLog(d, date).draft = { status: "ready", proposalId: pr.id, at: iso() };
        setFeedback(d, "오늘 할 일 초안이 준비됨. 좌측 상단에서 확인", "suggest");
      });
    } catch (e) {
      mutate((d) => {
        ensureLog(d, date).draft = { status: "error", error: e instanceof Error ? e.message : String(e) };
      });
    }
  });
}

// ---------- 22:00 오늘 회고 ----------

export function generateReview(date = today()) {
  return withBusy("review", async () => {
    const started = mutate((d) => {
      const log = ensureLog(d, date);
      if (log.review.status === "generating") return false;
      log.review = { status: "generating", by: HOST, at: iso() };
      return true;
    });
    if (!started) return;
    const db = load();
    const memo = db.logs[date]?.memo ?? "";
    try {
      const out = await ask("review", reviewPrompt(buildContext(db), memo), () => mockReview(db));
      mutate((d) => {
        const log = ensureLog(d, date);
        const ids = storeProposals(d, out.proposals, "review");
        log.review = {
          status: "ready",
          at: iso(),
          summary: String(out.summary ?? ""),
          carry: Array.isArray(out.carry) ? out.carry.map(String) : [],
          tomorrow: String(out.tomorrow ?? ""),
          proposalIds: ids,
        };
        log.closedAt ??= iso();
        setFeedback(d, "오늘 회고가 준비됨. 회고 화면에서 확인", "suggest");
      });
    } catch (e) {
      mutate((d) => {
        ensureLog(d, date).review = { status: "error", error: e instanceof Error ? e.message : String(e) };
      });
    }
  });
}

// ---------- 입력이 계획과 어긋날 때 간단한 제안 ----------

const QUICK_MIN_GAP_MS = 60_000;

export function quickSuggest() {
  return withBusy("quick", async () => {
    const db = load();
    const triggers = quickTriggers(db);
    if (!triggers.length) return;
    if (db.meta.lastQuickAt && Date.now() - new Date(db.meta.lastQuickAt).getTime() < QUICK_MIN_GAP_MS) return;
    mutate((d) => {
      d.meta.quickKeys.push(...triggers.map((t) => t.key));
      d.meta.quickKeys = d.meta.quickKeys.slice(-300);
      d.meta.lastQuickAt = iso();
    });
    try {
      const out = await ask("quick", quickPrompt(buildContext(db), triggers.map((t) => t.text)), () => mockQuick(db));
      mutate((d) => {
        const ids = storeProposals(d, out.proposals, "quick");
        const line = String(out.line ?? "").trim();
        if (line || ids.length) setFeedback(d, line || `제안 ${ids.length}개`, "suggest");
      });
    } catch {
      /* 피드백 줄에 이미 표시됨 */
    }
  });
}

// ---------- 매니저 채팅 ----------

export function chat(message: string) {
  return withBusy("chat", async () => {
    const db = load();
    const th = db.threads.find((t) => t.id === "global")!;
    const history = th.messages.slice(-20);
    mutate((d) => {
      d.threads.find((t) => t.id === "global")!.messages.push({ role: "me", text: message, at: iso() });
    });
    try {
      const out = await ask("chat", chatPrompt(buildContext(db), history, message), () => mockChat(message));
      mutate((d) => {
        const ids = storeProposals(d, out.proposals, "chat", { threadId: "global" });
        for (const n of Array.isArray(out.notes) ? out.notes : []) {
          if (!n?.text) continue;
          d.contextNotes.push({
            id: uid(),
            projectId: d.projects.find((p) => p.id === n.projectId)?.id ?? null,
            text: String(n.text),
            threadId: "global",
            at: iso(),
          });
        }
        d.threads.find((t) => t.id === "global")!.messages.push({ role: "manager", text: String(out.reply ?? ""), at: iso(), proposalIds: ids });
      });
    } catch (e) {
      mutate((d) => {
        d.threads.find((t) => t.id === "global")!.messages.push({
          role: "manager",
          text: `(호출 실패: ${e instanceof Error ? e.message.slice(0, 200) : e})`,
          at: iso(),
        });
      });
    }
  });
}

// ---------- 항목별 팝업 대화 ----------

export function itemChat(planItemId: string, message: string) {
  return withBusy(`item:${planItemId}`, async () => {
    let threadId = "";
    mutate((d) => {
      const item = d.planItems.find((p) => p.id === planItemId);
      if (!item) throw new Error("항목이 없습니다.");
      let th = d.threads.find((t) => t.scope === "item" && t.planItemId === planItemId);
      if (!th) {
        th = { id: uid(), scope: "item", planItemId, messages: [] };
        d.threads.push(th);
      }
      threadId = th.id;
      th.messages.push({ role: "me", text: message, at: iso() });
    });
    const db = load();
    const th = db.threads.find((t) => t.id === threadId)!;
    const item = db.planItems.find((p) => p.id === planItemId)!;
    const itemView = { id: item.id, title: item.title, project: item.projectId, kind: item.kind, dueDate: item.dueDate, question: item.question, answer: item.answer };
    try {
      const out = await ask("itemChat", itemChatPrompt(buildContext(db, { focusItemId: planItemId }), itemView, th.messages.slice(-13, -1), message), () =>
        mockItemChat(item.dueDate, message),
      );
      mutate((d) => {
        const t = d.threads.find((x) => x.id === threadId)!;
        let ids: string[] = [];
        const ch = out.change;
        if (ch && typeof ch === "object" && (ch.title || ch.dueDate || ch.projectId)) {
          ids = storeProposals(d, [{ type: "updateItem", targetId: planItemId, reason: "대화에서 정함", payload: ch }], "itemChat", { threadId });
        }
        if (out.summary) t.summary = String(out.summary);
        t.messages.push({ role: "manager", text: String(out.reply ?? ""), at: iso(), proposalIds: ids });
      });
    } catch (e) {
      mutate((d) => {
        d.threads.find((x) => x.id === threadId)!.messages.push({
          role: "manager",
          text: `(호출 실패: ${e instanceof Error ? e.message.slice(0, 200) : e})`,
          at: iso(),
        });
      });
    }
  });
}

// ---------- 답변형 항목: 답에 따라 하위 일정 제안 ----------

export function expandAnswer(planItemId: string) {
  return withBusy(`answer:${planItemId}`, async () => {
    const db = load();
    const item = db.planItems.find((p) => p.id === planItemId);
    if (!item?.answer) return;
    const itemView = { id: item.id, title: item.title, projectId: item.projectId, milestoneId: item.milestoneId, dueDate: item.dueDate, question: item.question };
    try {
      const out = await ask("answer", answerPrompt(buildContext(db), itemView, item.answer), () => mockAnswer(item.id, item.projectId, item.answer!, item.dueDate));
      mutate((d) => {
        const props = (Array.isArray(out.proposals) ? out.proposals : []).map((p: Json) =>
          p?.type === "addItem" ? { ...p, payload: { ...p.payload, parentId: planItemId } } : p,
        );
        const ids = storeProposals(d, props, "answer");
        setFeedback(d, String(out.line || `'${item.title}' 답변에 따른 일정 제안 ${ids.length}개`), "suggest");
      });
    } catch {
      /* 피드백 줄에 표시됨 */
    }
  });
}

// ---------- 연결 확인 ----------

export async function testConnection(): Promise<{ ok: boolean; message: string; ms: number }> {
  const start = Date.now();
  const db = load();
  try {
    const text = await callClaude("JSON만 출력한다.", '{"ok":true,"hello":"<한국어로 다섯 글자 인사>"} 형식으로만 답하라.', db.settings.model);
    const j = extractJson(text) as Json;
    return { ok: Boolean(j?.ok), message: `연결됨: ${j?.hello ?? text.slice(0, 40)}`, ms: Date.now() - start };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e), ms: Date.now() - start };
  }
}

// ---------- 연습용 매니저 (AI 호출 없이 정해진 답) ----------

function activeFixed(db: DB) {
  return db.planItems
    .filter((p) => p.status === "active" && p.kind === "fixed")
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
}

function mockDraft(db: DB) {
  const top = activeFixed(db).slice(0, 2);
  const career = db.planItems.find((p) => p.status === "active" && ["resume", "portfolio"].includes(p.projectId));
  const sections = top.map((p, i) => ({
    planItemId: p.id,
    items: i === 0 ? [`${p.title}: 남은 작업 목록 정리`, `${p.title}: 가장 큰 덩어리 1개 끝내기`] : [`${p.title}: 초안 30% 진행`],
  }));
  if (career) sections.push({ planItemId: career.id, items: [`${career.title}: 30분 메모`] });
  return { note: "(연습용 매니저) 마감이 가까운 항목 우선, 이력서 30분 유지.", sections };
}

function mockReview(db: DB) {
  const acts = db.actions.filter((a) => a.date === today());
  const done = acts.filter((a) => a.done).length;
  const first = activeFixed(db)[0];
  return {
    summary: `(연습용 매니저) 오늘 계획 ${acts.length}개 중 ${done}개 완료.`,
    carry: acts.filter((a) => !a.done).map((a) => `'${a.title}' 내일로 이월`),
    tomorrow: "이월 항목 먼저 끝내고 새 항목은 줄인다.",
    proposals: first?.dueDate ? [{ type: "updateItem", targetId: first.id, reason: "(연습) 기한 하루 연장 예시", payload: { dueDate: addDays(first.dueDate, 1) } }] : [],
  };
}

function mockQuick(db: DB) {
  const loose = db.actions.filter((a) => a.date === today() && !a.planItemId);
  const target = activeFixed(db)[0];
  return {
    line: loose.length ? `(연습용 매니저) 기타 ${loose.length}개. 연결할 항목을 제안함.` : "(연습용 매니저) 계획과 어긋남 감지.",
    proposals: loose.slice(0, 2).map((a) => ({ type: "linkAction", targetId: a.id, reason: "(연습) 가장 가까운 마감 항목", payload: { planItemId: target?.id } })),
  };
}

function mockChat(message: string) {
  return {
    reply: `(연습용 매니저) "${message.slice(0, 40)}" 받음. 실제 매니저는 Mac에서 연결됩니다. 맥락, 구성, 기한을 알려 주세요.`,
    proposals: /등록|추가/.test(message) ? [{ type: "addItem", reason: "(연습) 대화 내용으로 만든 예시", payload: { title: message.slice(0, 30), projectId: "etc", kind: "fixed", dueDate: addDays(today(), 7) } }] : [],
    notes: [],
  };
}

function mockItemChat(due: string | null, message: string) {
  const m = message.match(/(\d{1,2})\/(\d{1,2})/);
  const year = today().slice(0, 4);
  const dueDate = m ? `${Number(m[1]) < Number(today().slice(5, 7)) ? Number(year) + 1 : year}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : null;
  return {
    reply: dueDate ? `(연습용 매니저) 기한을 ${dueDate}로 바꾸는 안. 승인하면 반영.` : `(연습용 매니저) 현재 기한 ${due ?? "없음"}. 날짜(예: 12/20)를 말하면 변경안을 만듭니다.`,
    change: dueDate ? { dueDate } : null,
    summary: dueDate ? `기한 ${dueDate}로 변경 합의` : "",
  };
}

function mockAnswer(id: string, projectId: string, answer: string, due: string | null) {
  const parts = answer.split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 4);
  return {
    line: `(연습용 매니저) 답변 기준 ${parts.length}개 제안`,
    proposals: parts.map((p) => {
      const later = /추후|나중|고려/.test(p);
      const name = p.replace(/\(.*?\)/g, "").trim();
      return { type: "addItem", reason: "(연습) 답변에서 생성", payload: { title: later ? `${name} 고려하기` : `${name} 마무리`, projectId, kind: "fixed", dueDate: due, parentId: id } };
    }),
  };
}
