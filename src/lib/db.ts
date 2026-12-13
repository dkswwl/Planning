import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { seedDB } from "./seed";
import type { Actor, DB } from "./types";
import { nowIso } from "./dates";

// JSON 파일 하나에 저장한다. 서버 프로세스 안에서 메모리에 들고, 바뀔 때마다 통째로 쓴다.
// DATA_DIR 을 iCloud Drive 같은 동기화 폴더로 두면 여러 컴퓨터가 같은 파일을 쓴다.
// 그래서 읽고 쓰기 전마다 파일이 바깥에서 바뀌었는지(mtime) 확인하고, 바뀌었으면 다시 읽는다.

const DEFAULT_DIR = path.join(process.cwd(), "data");
export const DATA_DIR = process.env.DATA_DIR || DEFAULT_DIR;
const FILE = path.join(DATA_DIR, "db.json");
export const HOST = os.hostname().replace(/\.local$/, "");

const g = globalThis as unknown as { __db?: DB; __mtime?: number };

export function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function migrate(db: DB): DB {
  // 이후 필드가 늘면 여기서 채운다
  db.meta ??= { quickKeys: [], calls: [] };
  db.meta.quickKeys ??= [];
  db.meta.calls ??= [];
  db.contextNotes ??= [];
  db.risks ??= [];
  db.threads ??= [{ id: "global", scope: "global", messages: [] }];
  if (!db.threads.find((t) => t.id === "global")) db.threads.unshift({ id: "global", scope: "global", messages: [] });
  return db;
}

function mtime(): number | null {
  try {
    return fs.statSync(FILE).mtimeMs;
  } catch {
    return null;
  }
}

/** 파일이 없을 때: 처음 쓰는 것인지, 동기화가 덜 된 것인지 구분한다. 덜 된 것이면 절대 새로 만들지 않는다. */
function firstRun(): DB {
  const placeholder = path.join(DATA_DIR, ".db.json.icloud");
  if (fs.existsSync(placeholder)) {
    try {
      spawnSync("brctl", ["download", FILE], { timeout: 5000 });
    } catch {
      /* 무시 */
    }
    throw new Error("iCloud에서 데이터 파일을 내려받는 중입니다. 잠시 후 새로고침하세요.");
  }
  const backups = path.join(DATA_DIR, "backups");
  if (fs.existsSync(backups) && fs.readdirSync(backups).some((f) => f.endsWith(".json"))) {
    throw new Error(`${FILE} 파일이 없습니다. 동기화가 끝나길 기다리거나, ${backups} 의 최신 백업을 db.json 으로 복사하세요.`);
  }
  // 동기화 폴더로 옮기는 경우: 프로젝트 안 data/db.json 이 있으면 그것을 가져온다
  const legacy = path.join(DEFAULT_DIR, "db.json");
  if (DATA_DIR !== DEFAULT_DIR && fs.existsSync(legacy)) {
    return migrate(JSON.parse(fs.readFileSync(legacy, "utf8")));
  }
  return seedDB(nowIso());
}

export function load(): DB {
  const m = mtime();
  if (g.__db && m !== null && m === g.__mtime) return g.__db;
  if (m === null) {
    const db = firstRun();
    write(db);
    g.__db = db;
    return db;
  }
  let db: DB;
  try {
    db = migrate(JSON.parse(fs.readFileSync(FILE, "utf8")));
  } catch {
    // 다른 컴퓨터가 쓰는 도중이면 잠깐 깨져 보일 수 있다. 덮어쓰지 않고 오류로 돌려보낸다.
    throw new Error("데이터 파일을 읽지 못했습니다(동기화 중일 수 있음). 잠시 후 새로고침하세요.");
  }
  g.__db = db;
  g.__mtime = m;
  return db;
}

function write(db: DB) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  db.meta.lastWrite = { host: HOST, at: nowIso() };
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, FILE);
  g.__mtime = mtime() ?? undefined;
}

/** iCloud·Google Drive 가 동시 수정 때 만드는 충돌 사본 (예: "db 2.json") */
export function conflictCopies(): string[] {
  try {
    return fs.readdirSync(DATA_DIR).filter((f) => f !== "db.json" && /^db[ (].*\.json$/i.test(f));
  } catch {
    return [];
  }
}

/** db를 고치고 바로 저장한다. fn 안에서는 await 하지 않는다. */
export function mutate<T>(fn: (db: DB) => T): T {
  const db = load();
  const r = fn(db);
  write(db);
  return r;
}

export function replaceAll(next: DB) {
  if (!next || !Array.isArray(next.planItems) || !Array.isArray(next.actions)) {
    throw new Error("형식이 맞지 않는 파일입니다.");
  }
  backup(`before-import-${Date.now()}`);
  g.__db = migrate(next);
  write(g.__db);
}

export function backup(tag: string) {
  if (!fs.existsSync(FILE)) return;
  const dir = path.join(DATA_DIR, "backups");
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `db-${tag}.json`);
  if (tag.startsWith("before-") || !fs.existsSync(target)) fs.copyFileSync(FILE, target);
}

export function logEvent(
  db: DB,
  actor: Actor,
  type: string,
  entity: string,
  entityId?: string,
  before?: unknown,
  after?: unknown,
) {
  db.events.push({ id: uid(), at: nowIso(), actor, type, entity, entityId, before, after });
}
