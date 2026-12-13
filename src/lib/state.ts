import { conflictCopies, DATA_DIR, HOST, load, mutate } from "./db";
import { milestoneWarnings, nowHM, tick, today } from "./rules";
import { busy, generateDraft, generateReview } from "./manager/tasks";
import { apiKeyPresent } from "./manager/claude";
import type { ClientState } from "./types";

/** 하루 시작·마감 처리를 확인하고 클라이언트용 상태를 만든다 */
export function currentState(): ClientState {
  const flags = mutate((db) => tick(db));
  // 09:00 이후 처음 열 때(또는 열어 둔 상태에서 09:00이 되면) 초안, 22:00에 회고
  if (flags.needDraft) void generateDraft();
  if (flags.needReview) void generateReview();
  return snapshot();
}

export function snapshot(): ClientState {
  const db = load();
  const { events, ...rest } = db;
  const warnings: string[] = [];
  if (apiKeyPresent()) {
    warnings.push("ANTHROPIC_API_KEY(또는 AUTH_TOKEN) 환경변수가 있습니다. 매니저 호출에는 넘기지 않지만, 터미널 설정에서 지워 두세요.");
  }
  const conflicts = conflictCopies();
  if (conflicts.length) {
    warnings.push(`동기화 충돌 사본이 있습니다(${conflicts.join(", ")}). 두 컴퓨터에서 동시에 고친 흔적입니다. 지금 화면이 맞다면 그 파일은 지워도 됩니다.`);
  }
  return {
    ...structuredClone(rest),
    dataDir: DATA_DIR,
    host: HOST,
    eventCount: events.length,
    today: today(),
    now: nowHM(),
    busy: [...busy],
    warnings: [...warnings, ...milestoneWarnings(db)],
  };
}
