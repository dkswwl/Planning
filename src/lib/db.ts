import fs from "node:fs";
import path from "node:path";
import { seedDB } from "./seed";
import type { Actor, DB } from "./types";
import { nowIso } from "./dates";

// 로컬 JSON 파일 하나에 저장한다. 서버 프로세스 안에서 메모리에 들고, 바뀔 때마다 통째로 쓴다.

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "db.json");

const g = globalThis as unknown as { __db?: DB };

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

export function load(): DB {
  if (g.__db) return g.__db;
  let db: DB;
  if (fs.existsSync(FILE)) {
    db = migrate(JSON.parse(fs.readFileSync(FILE, "utf8")));
  } else {
    db = seedDB(nowIso());
    write(db);
  }
  g.__db = db;
  return db;
}

function write(db: DB) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, FILE);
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
  backup("before-import");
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
