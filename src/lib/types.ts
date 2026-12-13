// 데이터 구조. 이 구조 그대로 나중에 DB 테이블로 옮긴다 (엔티티 = 테이블).

export type Actor = "me" | "manager" | "system";

/** 시간 배분 계산에 쓰는 묶음 */
export type Category = "paper" | "career" | "ax" | "etri" | "other";

export const CATEGORY_LABEL: Record<Category, string> = {
  paper: "논문",
  career: "이력서·포트폴리오·지원",
  ax: "AX",
  etri: "ETRI 마무리",
  other: "기타",
};

export interface Project {
  id: string;
  name: string;
  color: string;
  category: Category;
}

/** 대화가 끝날 때 남기는 결정 요약 한 줄. 큰 계획을 짤 때 대화 원문 대신 읽는다. */
export interface ContextNote {
  id: string;
  projectId: string | null;
  text: string;
  threadId?: string;
  at: string;
}

export interface Milestone {
  id: string;
  projectId: string;
  date: string; // YYYY-MM-DD
  dateLabel?: string; // "2027-03" 처럼 날짜가 정확하지 않을 때 표시용
  title: string;
  tentative: boolean; // 가정(확정 필요)
  done: boolean;
  doneAt?: string;
}

export interface PeriodBlock {
  id: string;
  start: string;
  end: string;
  title: string;
  goals: string[];
  /** 주간 시간 배분 목표 % (없으면 미정) */
  allocation: Partial<Record<Category, number>> | null;
}

export interface Risk {
  id: string;
  text: string;
  projectId?: string;
}

export type Level = "roadmap" | "month" | "week" | "day";

/**
 * fixed: 확정형 (완료 체크)
 * answer: 답변형 (답하면 완료, 답에 따라 하위 항목 생성)
 * recurring: 반복형 (매일 체크)
 * today: 오늘 할 일 (매일 생기는 답변형)
 */
export type Kind = "fixed" | "answer" | "recurring" | "today";

export type ItemStatus = "active" | "done" | "dropped";

/** 좌측: 매니저 제안 / 결과물 단위 항목 */
export interface PlanItem {
  id: string;
  projectId: string;
  parentId: string | null;
  milestoneId: string | null;
  level: Level;
  kind: Kind;
  title: string;
  dueDate: string | null;
  status: ItemStatus;
  question?: string;
  answer?: string;
  /** kind=today 일 때 그날 날짜 */
  date?: string;
  source: Actor;
  /** 매니저와의 대화로 바뀐 적 있음 */
  modified: boolean;
  /** 이 항목의 팝업 대화 */
  threadId?: string;
  order: number;
  createdAt: string;
  doneAt?: string;
  /** 반복형: 체크한 날짜들 */
  doneDates?: string[];
  /** 우측 세부 항목이 모두 끝나면 자동 완료할지 ("아직 안 끝남"을 누르면 false) */
  autoComplete: boolean;
}

/** 우측: 내 실제 행동 */
export interface ActionItem {
  id: string;
  planItemId: string | null; // null = 기타
  date: string; // 이 항목이 놓인 날 (이월되면 바뀜)
  title: string;
  done: boolean;
  doneAt?: string;
  createdAt: string;
  carried: number; // 이월 횟수
  source: Actor; // 직접 입력 / 매니저 초안에서 옮겨옴
}

export type ProposalType =
  | "addItem"
  | "updateItem"
  | "deleteItem"
  | "linkAction"
  | "addMilestone"
  | "addProject"
  | "todayDraft";

export type ProposalOrigin = "draft" | "quick" | "review" | "chat" | "itemChat" | "answer";

export interface DraftSection {
  planItemId: string | null;
  items: string[];
}

export interface Proposal {
  id: string;
  type: ProposalType;
  origin: ProposalOrigin;
  targetId?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload: any;
  reason: string;
  status: "pending" | "accepted" | "edited" | "rejected";
  createdAt: string;
  resolvedAt?: string;
  threadId?: string;
}

export interface Message {
  role: "me" | "manager";
  text: string;
  at: string;
  proposalIds?: string[];
}

export interface Thread {
  id: string;
  scope: "global" | "item";
  planItemId?: string;
  messages: Message[];
  /** 가장 최근 매니저가 정리한 결정 요약 */
  summary?: string;
  /** 이 메시지 수까지는 맥락 노트에 반영됨 */
  notedUpTo?: number;
}

export interface DailyLog {
  date: string;
  memo: string;
  /** generating: 어느 컴퓨터(by)가 만드는 중. 두 컴퓨터가 동시에 만들지 않게 파일에 남긴다 */
  draft: { status: "none" | "generating" | "ready" | "error"; proposalId?: string; error?: string; at?: string; by?: string };
  review: {
    status: "none" | "generating" | "ready" | "error";
    by?: string;
    at?: string;
    error?: string;
    summary?: string;
    carry?: string[];
    tomorrow?: string;
    proposalIds?: string[];
  };
  closedAt?: string;
}

export interface AppEvent {
  id: string;
  at: string;
  actor: Actor;
  type: string;
  entity: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
}

export interface Settings {
  dayStart: string; // "09:00"
  dayEnd: string; // "22:00"
  /** claude -p --model 값. 비우면 Claude Code 기본값 */
  model: string;
  /** 연습용 매니저(AI 호출 없이 정해진 답) */
  mock: boolean;
}

export interface Feedback {
  text: string;
  at: string;
  level: "ack" | "suggest" | "error";
  /** 자동 완료 되돌리기 같은 버튼 */
  undo?: { label: string; action: string; id: string };
}

export interface ManagerCall {
  at: string;
  task: string;
  ms: number;
  ok: boolean;
  mock: boolean;
  error?: string;
}

export interface DB {
  version: 1;
  projects: Project[];
  contextNotes: ContextNote[];
  milestones: Milestone[];
  periods: PeriodBlock[];
  risks: Risk[];
  planItems: PlanItem[];
  actions: ActionItem[];
  proposals: Proposal[];
  threads: Thread[];
  logs: Record<string, DailyLog>;
  events: AppEvent[];
  settings: Settings;
  feedback: Feedback | null;
  meta: {
    lastTickDate?: string;
    /** 간단한 제안: 이미 판단한 트리거 키 */
    quickKeys: string[];
    lastQuickAt?: string;
    calls: ManagerCall[];
    /** 마지막으로 파일을 쓴 컴퓨터 */
    lastWrite?: { host: string; at: string };
  };
}

/** 클라이언트로 보내는 상태 (events는 개수만) */
export interface ClientState extends Omit<DB, "events"> {
  eventCount: number;
  today: string;
  now: string; // HH:MM
  busy: string[];
  warnings: string[];
  dataDir: string;
  host: string;
}
