"use client";

import { useMemo, useState } from "react";
import { useStore } from "./store";
import { Badge, Button, Card, cx, projectOf, Spinner, Tag } from "./ui";
import ProposalCard from "./ProposalCard";
import { dday, diffDays, hmGte, md, mdw } from "@/lib/dates";
import type { ActionItem, ClientState, DraftSection, PlanItem, Proposal } from "@/lib/types";

export default function TodayView() {
  const { s } = useStore();
  const inbox = s.proposals.filter((p) => p.status === "pending" && p.type !== "todayDraft" && p.origin !== "itemChat");
  return (
    <div className="mx-auto max-w-7xl space-y-3">
      <FeedbackBar />
      {inbox.length > 0 && (
        <Card title={`매니저 제안 ${inbox.length}`} className="border-amber-200">
          <div className="grid gap-2 md:grid-cols-2">
            {inbox.map((p) => (
              <ProposalCard key={p.id} p={p} />
            ))}
          </div>
        </Card>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        <LeftPanel />
        <RightPanel />
      </div>
    </div>
  );
}

// ---------------- 상단: 매니저 피드백 한 줄 + 마일스톤 경고 ----------------

function FeedbackBar() {
  const { s, act } = useStore();
  const f = s.feedback;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-lg font-semibold">{mdw(s.today)}</h1>
        {s.warnings.map((w) => (
          <span key={w} className={cx("rounded px-2 py-0.5 text-xs", w.startsWith("⚠") ? "bg-red-100 text-red-700" : w.includes("환경변수") ? "bg-red-600 text-white" : "bg-amber-100 text-amber-800")}>
            {w}
          </span>
        ))}
      </div>
      <div
        className={cx(
          "flex min-h-9 items-center gap-2 rounded-md px-3 py-1.5 text-sm",
          !f && "bg-white text-neutral-400",
          f?.level === "ack" && "bg-white text-neutral-700",
          f?.level === "suggest" && "bg-blue-50 text-blue-900",
          f?.level === "error" && "bg-red-50 text-red-700",
        )}
      >
        <span className="shrink-0 text-xs font-semibold text-neutral-400">매니저</span>
        <span className="min-w-0 flex-1">{f?.text ?? "입력하면 여기에 한 줄로 반응합니다."}</span>
        {f?.undo && (
          <Button size="sm" onClick={() => act(f.undo!.action, { id: f.undo!.id })}>
            {f.undo.label}
          </Button>
        )}
        {f && (
          <Button size="sm" variant="ghost" onClick={() => act("dismissFeedback")}>
            ×
          </Button>
        )}
      </div>
    </div>
  );
}

// ---------------- 좌측: 매니저 제안 (무엇을 언제까지) ----------------

function sortItems(list: PlanItem[]) {
  return [...list].sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.order - b.order);
}

/** 활성 항목을 부모-자식 순서로. 완료된 부모라도 진행 중인 자식이 있으면 위에 남긴다. */
function buildTree(s: ClientState) {
  const items = s.planItems.filter((p) => p.kind === "fixed" || p.kind === "answer");
  const live = (p: PlanItem): boolean => p.status === "active" || items.some((c) => c.parentId === p.id && live(c));
  const out: { item: PlanItem; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const p of sortItems(items.filter((x) => x.parentId === parentId && x.status !== "dropped"))) {
      if (!live(p)) continue;
      out.push({ item: p, depth });
      walk(p.id, depth + 1);
    }
  };
  walk(null, 0);
  // 부모가 사라진(삭제된) 자식
  for (const p of items) {
    if (p.parentId && p.status === "active" && !out.some((o) => o.item.id === p.id)) out.push({ item: p, depth: 0 });
  }
  const done = items
    .filter((p) => p.status === "done" && !out.some((o) => o.item.id === p.id))
    .sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""));
  return { active: out, done };
}

function LeftPanel() {
  const { s } = useStore();
  const { active, done } = useMemo(() => buildTree(s), [s]);
  const recurring = s.planItems.filter((p) => p.kind === "recurring" && p.status === "active");
  const [showDone, setShowDone] = useState(false);
  const childProposals = (id: string) => s.proposals.filter((p) => p.status === "pending" && p.type === "addItem" && p.payload?.parentId === id);

  return (
    <Card title="매니저 제안 · 무엇을 언제까지" right={<span className="text-xs text-neutral-400">결과물 단위</span>}>
      <div className="space-y-3">
        <TodayDraft />
        {recurring.length > 0 && (
          <div className="space-y-1">
            {recurring.map((p) => (
              <RecurringRow key={p.id} p={p} />
            ))}
          </div>
        )}
        <div className="divide-y divide-neutral-100">
          {active.map(({ item, depth }) => (
            <div key={item.id}>
              <ItemRow p={item} depth={depth} />
              {childProposals(item.id).length > 0 && (
                <div className="space-y-1 pb-2" style={{ paddingLeft: (depth + 1) * 20 }}>
                  {childProposals(item.id).map((pr) => (
                    <ProposalCard key={pr.id} p={pr} compact />
                  ))}
                </div>
              )}
            </div>
          ))}
          {active.length === 0 && <p className="py-3 text-sm text-neutral-500">진행 중인 항목이 없습니다. 아래에서 추가하거나 매니저 채팅에서 등록하세요.</p>}
        </div>
        <AddItemForm />
        {done.length > 0 && (
          <div>
            <button className="text-xs text-neutral-500 hover:underline" onClick={() => setShowDone(!showDone)}>
              완료 {done.length}개 {showDone ? "접기" : "보기"}
            </button>
            {showDone && (
              <div className="mt-1 divide-y divide-neutral-100 opacity-70">
                {done.map((p) => (
                  <ItemRow key={p.id} p={p} depth={0} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

function TodayDraft() {
  const { s, act, mgr } = useStore();
  const log = s.logs[s.today];
  const ti = s.planItems.find((p) => p.kind === "today" && p.date === s.today);
  const pr = log?.draft.proposalId ? s.proposals.find((p) => p.id === log.draft.proposalId) : undefined;
  const busy = s.busy.includes("draft") || log?.draft.status === "generating";
  const elsewhere = log?.draft.status === "generating" && log.draft.by && log.draft.by !== s.host ? ` · ${log.draft.by}에서` : "";

  let body: React.ReactNode;
  if (ti?.status === "done") {
    body = <p className="text-sm text-neutral-600">✓ 확정함 ({ti.answer}). 세부 항목은 우측 섹션으로 옮겨졌습니다.</p>;
  } else if (busy) {
    body = <Spinner label={`어제 한 일과 진행 상황을 보고 초안을 만드는 중${elsewhere} (수십 초 걸릴 수 있음)`} />;
  } else if (log?.draft.status === "error") {
    body = (
      <div className="space-y-1">
        <p className="text-sm text-red-600">초안 생성 실패: {log.draft.error}</p>
        <Button size="sm" onClick={() => mgr("draft")}>
          다시 시도
        </Button>
      </div>
    );
  } else if (pr && pr.status === "pending") {
    body = <DraftEditor pr={pr} />;
  } else {
    const before = !hmGte(s.now, s.settings.dayStart);
    body = (
      <div className="flex items-center gap-2 text-sm text-neutral-600">
        {before ? `${s.settings.dayStart}에 매니저가 초안을 만듭니다.` : "초안이 아직 없습니다."}
        <Button size="sm" onClick={() => mgr("draft")}>
          지금 만들기
        </Button>
      </div>
    );
  }
  return (
    <div className={cx("rounded-md border p-2.5", ti?.status === "done" ? "border-neutral-200" : "border-blue-200 bg-blue-50/40")}>
      <div className="mb-1.5 flex items-center gap-2">
        <input type="checkbox" checked={ti?.status === "done"} readOnly className="pointer-events-none" />
        <span className="text-sm font-semibold">{ti?.title ?? "오늘 할 일"}</span>
        <Badge tone="blue">답변형</Badge>
        {ti?.status === "done" && (
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => act("resetDraft").then(() => mgr("draft"))}>
            새 초안
          </Button>
        )}
      </div>
      {body}
    </div>
  );
}

function DraftEditor({ pr }: { pr: Proposal }) {
  const { s, act } = useStore();
  const original: DraftSection[] = pr.payload.sections ?? [];
  const [texts, setTexts] = useState<string[]>(() => original.map((x) => x.items.join("\n")));
  const edited = texts.some((t, i) => t.trim() !== original[i].items.join("\n").trim());
  const total = texts.reduce((n, t) => n + t.split("\n").filter((x) => x.trim()).length, 0);

  const accept = () =>
    act("acceptDraft", {
      id: pr.id,
      sections: edited ? original.map((sec, i) => ({ planItemId: sec.planItemId, items: texts[i].split("\n") })) : undefined,
    });

  return (
    <div className="space-y-2">
      {pr.payload.note && <p className="text-sm text-neutral-700">{pr.payload.note}</p>}
      {original.map((sec, i) => {
        const item = s.planItems.find((p) => p.id === sec.planItemId);
        return (
          <div key={i}>
            <div className="mb-0.5 flex items-center gap-1.5 text-xs text-neutral-500">
              <Tag project={projectOf(s, item?.projectId ?? "etc")} />
              {item?.title ?? "기타"}
            </div>
            <textarea
              value={texts[i]}
              onChange={(e) => setTexts(texts.map((t, j) => (j === i ? e.target.value : t)))}
              rows={Math.max(1, texts[i].split("\n").length)}
              className="w-full resize-none rounded border border-neutral-200 bg-white px-2 py-1 text-sm leading-6"
            />
          </div>
        );
      })}
      {original.length === 0 && <p className="text-sm text-neutral-500">제안할 할 일이 없습니다.</p>}
      <div className="flex items-center gap-2">
        <Button variant="primary" size="sm" onClick={accept}>
          {edited ? "수정해서 수용" : "그대로 수용"} ({total}개)
        </Button>
        <span className="text-xs text-neutral-400">한 줄이 할 일 하나. 고치거나 지운 뒤 수용할 수 있습니다.</span>
      </div>
    </div>
  );
}

function RecurringRow({ p }: { p: PlanItem }) {
  const { s, act } = useStore();
  const on = (p.doneDates ?? []).includes(s.today);
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-neutral-50">
      <input type="checkbox" checked={on} onChange={() => act("toggleRecurring", { id: p.id })} />
      <span className={cx(on && "text-neutral-400 line-through")}>{p.title}</span>
      <Badge>매일</Badge>
    </label>
  );
}

function DueBadge({ due, today, done }: { due: string | null; today: string; done?: boolean }) {
  if (!due) return null;
  const n = diffDays(today, due);
  const tone = done ? "neutral" : n < 0 ? "red" : n <= 3 ? "red" : n <= 7 ? "amber" : "neutral";
  return (
    <Badge tone={tone}>
      ~{md(due)} {dday(due, today)}
    </Badge>
  );
}

function ItemRow({ p, depth }: { p: PlanItem; depth: number }) {
  const { s, act, mgr, openItemChat } = useStore();
  const [editing, setEditing] = useState(false);
  const [answer, setAnswer] = useState("");
  const acts = s.actions.filter((a) => a.planItemId === p.id);
  const doneActs = acts.filter((a) => a.done).length;
  const isDone = p.status === "done";
  const answerBusy = s.busy.includes(`answer:${p.id}`);
  const thread = s.threads.find((t) => t.scope === "item" && t.planItemId === p.id);

  const submitAnswer = async () => {
    if (!answer.trim()) return;
    await act("answerPlanItem", { id: p.id, answer });
    await mgr("answer", { planItemId: p.id });
  };

  return (
    <div className="py-1.5" style={{ paddingLeft: depth * 20 }}>
      <div className="flex items-start gap-2">
        {p.kind === "fixed" ? (
          <input type="checkbox" className="mt-1" checked={isDone} onChange={() => act("togglePlanItem", { id: p.id })} title="완료 체크" />
        ) : (
          <input type="checkbox" className="pointer-events-none mt-1" checked={isDone} readOnly title="답하면 완료" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag project={projectOf(s, p.projectId)} />
            <span className={cx("text-sm", isDone && "text-neutral-400 line-through")}>{p.title}</span>
            <DueBadge due={p.dueDate} today={s.today} done={isDone} />
            {p.kind === "answer" && <Badge tone="blue">답변형</Badge>}
            {p.source === "manager" && <Badge>매니저</Badge>}
            {p.modified && (
              <button onClick={() => openItemChat(p.id)} className="rounded bg-violet-100 px-1.5 py-px text-[11px] text-violet-700 hover:bg-violet-200" title="대화 기록 보기">
                수정됨
              </button>
            )}
            {acts.length > 0 && <span className="text-[11px] text-neutral-400">실행 {doneActs}/{acts.length}</span>}
            {!p.autoComplete && !isDone && acts.length > 0 && <span className="text-[11px] text-neutral-400">· 직접 완료</span>}
          </div>
          {p.kind === "answer" && (
            <div className="mt-1 text-xs">
              {p.answer ? (
                <span className="text-neutral-500">
                  답: {p.answer} {answerBusy && <Spinner label="답변에 따른 일정 만드는 중" />}
                </span>
              ) : (
                <div className="flex gap-1">
                  <input
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && submitAnswer()}
                    placeholder={p.question || "답변"}
                    className="min-w-0 flex-1 rounded border border-neutral-300 px-2 py-1"
                  />
                  <Button size="sm" onClick={submitAnswer} disabled={!answer.trim()}>
                    답하기
                  </Button>
                </div>
              )}
            </div>
          )}
          {editing && <ItemEditor p={p} onDone={() => setEditing(false)} />}
        </div>
        <div className="flex shrink-0 gap-0.5">
          <Button size="sm" variant="ghost" onClick={() => openItemChat(p.id)} title="매니저와 대화">
            💬{thread?.messages.length ? <span className="text-[10px]">{thread.messages.length}</span> : null}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(!editing)} title="직접 수정">
            ✎
          </Button>
        </div>
      </div>
    </div>
  );
}

function ItemEditor({ p, onDone }: { p: PlanItem; onDone: () => void }) {
  const { s, act } = useStore();
  const [title, setTitle] = useState(p.title);
  const [due, setDue] = useState(p.dueDate ?? "");
  const [proj, setProj] = useState(p.projectId);
  const [ms, setMs] = useState(p.milestoneId ?? "");
  return (
    <div className="mt-1.5 space-y-1.5 rounded border border-neutral-200 bg-neutral-50 p-2">
      <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded border border-neutral-300 px-2 py-1 text-sm" />
      <div className="flex flex-wrap gap-1.5">
        <select value={proj} onChange={(e) => setProj(e.target.value)} className="rounded border border-neutral-300 px-1 py-1 text-xs">
          {s.projects.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="rounded border border-neutral-300 px-1 py-0.5 text-xs" />
        <select value={ms} onChange={(e) => setMs(e.target.value)} className="max-w-48 rounded border border-neutral-300 px-1 py-1 text-xs">
          <option value="">마일스톤 없음</option>
          {s.milestones.map((m) => (
            <option key={m.id} value={m.id}>
              {md(m.date)} {m.title}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="primary"
          onClick={() => act("editPlanItem", { id: p.id, title, dueDate: due, projectId: proj, milestoneId: ms }).then(onDone)}
        >
          저장
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          취소
        </Button>
        <Button
          size="sm"
          variant="danger"
          className="ml-auto"
          onClick={() => confirm(`'${p.title}' 항목을 삭제할까요?`) && act("deletePlanItem", { id: p.id })}
        >
          삭제
        </Button>
      </div>
    </div>
  );
}

function AddItemForm() {
  const { s, act } = useStore();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [proj, setProj] = useState("etc");
  const [kind, setKind] = useState("fixed");
  const [due, setDue] = useState("");
  const [question, setQuestion] = useState("");
  if (!open)
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        + 항목 직접 추가
      </Button>
    );
  const submit = async () => {
    if (!title.trim()) return;
    await act("addPlanItem", { title, projectId: proj, kind, dueDate: due, question });
    setTitle("");
    setQuestion("");
    setOpen(false);
  };
  return (
    <div className="space-y-1.5 rounded border border-neutral-200 p-2">
      <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="결과물 단위 제목 (예: NAMI 4장 완성)" className="w-full rounded border border-neutral-300 px-2 py-1 text-sm" />
      <div className="flex flex-wrap gap-1.5">
        <select value={proj} onChange={(e) => setProj(e.target.value)} className="rounded border border-neutral-300 px-1 py-1 text-xs">
          {s.projects.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <select value={kind} onChange={(e) => setKind(e.target.value)} className="rounded border border-neutral-300 px-1 py-1 text-xs">
          <option value="fixed">확정형</option>
          <option value="answer">답변형</option>
          <option value="recurring">반복형 (매일)</option>
        </select>
        {kind !== "recurring" && <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="rounded border border-neutral-300 px-1 py-0.5 text-xs" />}
      </div>
      {kind === "answer" && <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="답할 질문" className="w-full rounded border border-neutral-300 px-2 py-1 text-sm" />}
      <div className="flex gap-1">
        <Button size="sm" variant="primary" onClick={submit}>
          추가
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          취소
        </Button>
      </div>
    </div>
  );
}

// ---------------- 우측: 내 실제 행동 (어떻게) ----------------

function RightPanel() {
  const { s } = useStore();
  const [opened, setOpened] = useState<string[]>([]);
  const todays = s.actions.filter((a) => a.date === s.today);
  const activeItems = sortItems(s.planItems.filter((p) => (p.kind === "fixed" || p.kind === "answer") && p.status !== "dropped"));

  // 오늘 기록이 있는 항목 + 직접 연 섹션. 좌측 순서를 따른다.
  const sectionIds = activeItems
    .filter((p) => todays.some((a) => a.planItemId === p.id) || opened.includes(p.id))
    .map((p) => p.id);
  const candidates = activeItems.filter((p) => p.status === "active" && !sectionIds.includes(p.id));
  const doneN = todays.filter((a) => a.done).length;

  return (
    <Card title="내 실제 행동 · 어떻게" right={<span className="text-xs text-neutral-500">오늘 {doneN}/{todays.length}</span>}>
      <div className="space-y-3">
        {sectionIds.map((id) => (
          <Section key={id} planItemId={id} actions={todays.filter((a) => a.planItemId === id)} />
        ))}
        <Section planItemId={null} actions={todays.filter((a) => !a.planItemId)} />
        {candidates.length > 0 && (
          <select
            value=""
            onChange={(e) => e.target.value && setOpened([...opened, e.target.value])}
            className="w-full rounded border border-dashed border-neutral-300 bg-white px-2 py-1.5 text-sm text-neutral-500"
          >
            <option value="">+ 섹션 열기 (좌측 항목 아래에 기록)</option>
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>
                [{projectOf(s, p.projectId)?.name}] {p.title}
              </option>
            ))}
          </select>
        )}
      </div>
    </Card>
  );
}

function Section({ planItemId, actions }: { planItemId: string | null; actions: ActionItem[] }) {
  const { s, act } = useStore();
  const [text, setText] = useState("");
  const item = s.planItems.find((p) => p.id === planItemId);
  const ordered = [...actions].sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt));
  const add = async () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    await act("addAction", { planItemId, title: t });
  };
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 border-b border-neutral-100 pb-1 text-xs font-medium text-neutral-600">
        <Tag project={projectOf(s, item?.projectId ?? "etc")} />
        <span className={cx("truncate", item?.status === "done" && "line-through")}>{item?.title ?? "기타 (계획 밖)"}</span>
      </div>
      <div className="space-y-0.5">
        {ordered.map((a) => (
          <ActionRow key={a.id} a={a} />
        ))}
      </div>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && add()}
        placeholder={planItemId ? "+ 할 일 추가 (Enter)" : "+ 계획에 없던 일 기록 (Enter)"}
        className="mt-1 w-full rounded border border-transparent px-2 py-1 text-sm placeholder:text-neutral-400 hover:border-neutral-200 focus:border-neutral-300 focus:outline-none"
      />
    </div>
  );
}

function ActionRow({ a }: { a: ActionItem }) {
  const { s, act } = useStore();
  const [edit, setEdit] = useState(false);
  const [title, setTitle] = useState(a.title);
  const targets = s.planItems.filter((p) => (p.kind === "fixed" || p.kind === "answer") && p.status === "active");
  const pendingLink = s.proposals.find((p) => p.type === "linkAction" && p.status === "pending" && p.targetId === a.id);

  return (
    <div className="group flex items-center gap-2 rounded px-1 py-0.5 hover:bg-neutral-50">
      <input type="checkbox" checked={a.done} onChange={() => act("toggleAction", { id: a.id })} />
      {edit ? (
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => {
            setEdit(false);
            if (title.trim() && title !== a.title) void act("editAction", { id: a.id, title });
          }}
          onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && (e.target as HTMLInputElement).blur()}
          className="min-w-0 flex-1 rounded border border-neutral-300 px-1 text-sm"
        />
      ) : (
        <span
          onDoubleClick={() => {
            setTitle(a.title);
            setEdit(true);
          }} className={cx("min-w-0 flex-1 text-sm", a.done && "text-neutral-400 line-through")}>
          {a.title}
        </span>
      )}
      {a.carried > 0 && <Badge tone="amber">이월 {a.carried}</Badge>}
      {pendingLink && <Badge tone="blue">연결 제안 있음</Badge>}
      <span
        className={cx("relative shrink-0 rounded px-1 text-xs text-neutral-400 hover:bg-neutral-200", a.planItemId && "opacity-0 group-hover:opacity-100")}
        title="다른 섹션으로 옮기기"
      >
        ↪
        <select
          value={a.planItemId ?? ""}
          onChange={(e) => act("moveAction", { id: a.id, planItemId: e.target.value || null })}
          className="absolute inset-0 cursor-pointer opacity-0"
        >
          <option value="">기타</option>
          {targets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </span>
      <button className="shrink-0 text-xs text-neutral-300 opacity-0 group-hover:opacity-100 hover:text-red-500" onClick={() => act("deleteAction", { id: a.id })} title="삭제">
        ✕
      </button>
    </div>
  );
}
