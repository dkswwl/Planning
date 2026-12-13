import { hm, ymd } from "./dates";

// 테스트용으로 APP_NOW="2026-12-14T09:05:00" 처럼 시각을 고정할 수 있다 (그 시각부터 흐른다).
const offset = process.env.APP_NOW ? new Date(process.env.APP_NOW).getTime() - Date.now() : 0;

export function now(): Date {
  return new Date(Date.now() + offset);
}
export function today(): string {
  return ymd(now());
}
export function nowHM(): string {
  return hm(now());
}
export function iso(): string {
  return now().toISOString();
}
