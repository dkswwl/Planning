import type { DB, PlanItem, Project } from "./types";

// PRD v0.3의 초기 데이터. 첫 실행 때 data/db.json 으로 저장되고, 이후에는 앱에서 고친다.

const projects: Project[] = [
  { id: "nami", name: "NAMI(RA-L)", color: "#2563eb", category: "paper" },
  { id: "moby", name: "MOBY(THRI)", color: "#7c3aed", category: "paper" },
  { id: "botae", name: "BOTAE", color: "#0891b2", category: "other" },
  { id: "resume", name: "이력서·경력기술서", color: "#d97706", category: "career" },
  { id: "portfolio", name: "포트폴리오", color: "#ea580c", category: "career" },
  { id: "apply", name: "지원·면접", color: "#dc2626", category: "career" },
  { id: "ax", name: "AX", color: "#16a34a", category: "ax" },
  { id: "etri", name: "ETRI 마무리", color: "#64748b", category: "etri" },
  { id: "etc", name: "기타", color: "#a3a3a3", category: "other" },
];

function item(p: Partial<PlanItem> & Pick<PlanItem, "id" | "projectId" | "title">, order: number, at: string): PlanItem {
  return {
    parentId: null,
    milestoneId: null,
    level: "month",
    kind: "fixed",
    dueDate: null,
    status: "active",
    source: "me",
    modified: false,
    order,
    createdAt: at,
    autoComplete: true,
    ...p,
  };
}

export function seedDB(at: string): DB {
  const items: PlanItem[] = [
    item({ id: "thri-submit", projectId: "moby", title: "THRI 투고", dueDate: "2026-12-18", milestoneId: "m-thri" }, 1, at),
    item({ id: "nami-collab", projectId: "nami", title: "협업 기관 개발·시스템 파트 수령 확인", dueDate: "2026-12-22", milestoneId: "m-collab" }, 2, at),
    item({ id: "nami-ch4", projectId: "nami", title: "NAMI 4장 완성", dueDate: "2026-12-29", milestoneId: "m-nami-internal" }, 3, at),
    item({ id: "nami-ch5", projectId: "nami", title: "NAMI 5장 완성", dueDate: "2026-12-29", milestoneId: "m-nami-internal" }, 4, at),
    item({ id: "nami-ch6", projectId: "nami", title: "NAMI 6장 완성", dueDate: "2026-12-29", milestoneId: "m-nami-internal" }, 5, at),
    item({ id: "nami-integrate", projectId: "nami", title: "NAMI 통합본 완성 (내부 마감)", dueDate: "2026-12-29", milestoneId: "m-nami-internal" }, 6, at),
    item({ id: "ral-submit", projectId: "nami", title: "RA-L 투고", dueDate: "2026-12-31", milestoneId: "m-ral" }, 7, at),
    item({ id: "resume-master", projectId: "resume", title: "마스터 이력서·경력기술서 완성", dueDate: "2027-01-11", milestoneId: "m-resume" }, 8, at),
    item(
      {
        id: "portfolio-pick",
        projectId: "portfolio",
        kind: "answer",
        title: "포트폴리오에 포함할 프로젝트 정하기",
        question: "포함할 프로젝트와 우선순위는? (예: A, B, C(추후 고려))",
        dueDate: "2027-01-11",
        milestoneId: "m-public",
      },
      9,
      at,
    ),
    item(
      {
        id: "etri-list",
        projectId: "etri",
        kind: "answer",
        title: "ETRI 마무리 목록 정하기",
        question: "추천인, 연락처 정리, 논문 후속 합의를 각각 누구와 무엇을 정해야 하나?",
        dueDate: "2027-02-28",
        milestoneId: "m-etri",
      },
      10,
      at,
    ),
    item({ id: "daily-memo", projectId: "etc", kind: "recurring", level: "day", title: "오늘 성과 메모", doneDates: [] }, 99, at),
  ];

  return {
    version: 1,
    projects,
    contextNotes: [],
    milestones: [
      { id: "m-thri", projectId: "moby", date: "2026-12-18", title: "THRI 투고", tentative: false, done: false },
      { id: "m-collab", projectId: "nami", date: "2026-12-22", title: "협업 기관 개발·시스템 파트 수령", tentative: true, done: false },
      { id: "m-nami-internal", projectId: "nami", date: "2026-12-29", title: "NAMI 내부 마감", tentative: false, done: false },
      { id: "m-ral", projectId: "nami", date: "2026-12-31", title: "RA-L 투고", tentative: false, done: false },
      { id: "m-resume", projectId: "resume", date: "2027-01-11", title: "마스터 이력서·경력기술서 완성, 타겟 기업 10~15곳", tentative: false, done: false },
      { id: "m-public", projectId: "apply", date: "2027-01-25", title: "링크드인·리멤버 공개, 1차 지원, 포트폴리오 v1", tentative: false, done: false },
      { id: "m-etri", projectId: "etri", date: "2027-02-28", title: "ETRI 퇴사", tentative: false, done: false },
      { id: "m-march", projectId: "apply", date: "2027-03-31", dateLabel: "2027-03", title: "이직 마무리, THRI 리비전, RA-L 결과 따라 IROS 투고", tentative: false, done: false },
    ],
    periods: [
      { id: "b1", start: "2026-12-14", end: "2026-12-31", title: "논문 집중", goals: ["THRI 투고", "NAMI 4~6장·통합·투고"], allocation: { paper: 70, career: 20, ax: 0, etri: 10 } },
      { id: "b2", start: "2027-01-01", end: "2027-01-25", title: "이직 준비 몰빵", goals: ["이력서", "타겟 정의", "BOTAE 방향 1~2일", "공개·1차 지원"], allocation: { paper: 10, career: 70, ax: 10, etri: 10 } },
      { id: "b3", start: "2027-01-26", end: "2027-02-28", title: "지원·면접 + AX + ETRI 마무리", goals: ["지원·면접", "AX 미니 프로젝트", "ETRI 마무리(추천인, 연락처, 논문 후속 합의)"], allocation: { paper: 5, career: 50, ax: 25, etri: 20 } },
      { id: "b4", start: "2027-03-01", end: "2027-03-31", title: "면접·협상, 리비전", goals: ["면접·협상", "THRI 리비전", "IROS 투고 판단"], allocation: null },
    ],
    risks: [
      { id: "r1", text: "협업 기관 파트 지연 (12/22 수령은 가정)", projectId: "nami" },
      { id: "r2", text: "RA-L 심사 기간과 IROS 3월 마감 충돌", projectId: "nami" },
    ],
    planItems: items,
    actions: [],
    proposals: [],
    threads: [{ id: "global", scope: "global", messages: [] }],
    logs: {},
    events: [],
    settings: { dayStart: "09:00", dayEnd: "22:00", model: "", mock: false },
    feedback: null,
    meta: { quickKeys: [], calls: [] },
  };
}
