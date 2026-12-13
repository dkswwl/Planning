// 날짜는 모두 로컬 시간 기준 "YYYY-MM-DD" 문자열로 다룬다. (서버·클라이언트 공용)

const pad = (n: number) => String(n).padStart(2, "0");

export function ymd(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function hm(d: Date = new Date()): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

/** b - a (일) */
export function diffDays(a: string, b: string): number {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function dday(target: string, from: string): string {
  const n = diffDays(from, target);
  if (n === 0) return "D-day";
  return n > 0 ? `D-${n}` : `D+${-n}`;
}

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

export function weekday(s: string): string {
  return WEEK[parseYmd(s).getDay()];
}

export function md(s: string): string {
  const [, m, d] = s.split("-").map(Number);
  return `${m}/${d}`;
}

export function mdw(s: string): string {
  return `${md(s)}(${weekday(s)})`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** "HH:MM" 비교 */
export function hmGte(a: string, b: string): boolean {
  return a.localeCompare(b) >= 0;
}

/** ISO 타임스탬프 → 로컬 날짜 YYYY-MM-DD */
export function localYmd(isoStr: string): string {
  return ymd(new Date(isoStr));
}
