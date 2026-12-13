"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ClientState } from "@/lib/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Payload = Record<string, any>;

interface Store {
  s: ClientState;
  act: (type: string, payload?: Payload) => Promise<void>;
  mgr: (task: string, payload?: Payload) => Promise<ClientState & { test?: { ok: boolean; message: string; ms: number } }>;
  refresh: () => Promise<void>;
  error: string | null;
  chatItemId: string | null;
  openItemChat: (id: string | null) => void;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error("store missing");
  return v;
}

/** 입력 후 몇 초 모아서 한 번에 '간단한 제안' 판단을 요청할 동작들 */
const NUDGE_TYPES = new Set(["addAction", "toggleAction", "moveAction", "acceptDraft"]);
const NUDGE_DELAY = 5000;

export function StoreProvider({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) {
  const [s, setS] = useState<ClientState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chatItemId, openItemChat] = useState<string | null>(null);
  const nudgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/state", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) {
        setError(j.error ?? "상태를 읽지 못했습니다.");
        return;
      }
      setS(j);
      setError(null);
    } catch {
      setError("서버에 연결할 수 없습니다. 터미널에서 앱이 실행 중인지 확인하세요.");
    }
  }, []);

  const post = useCallback(async (url: string, body: Payload) => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) {
      setError(j.error ?? "요청 실패");
      throw new Error(j.error);
    }
    setError(null);
    setS(j);
    return j;
  }, []);

  const mgr = useCallback((task: string, payload: Payload = {}) => post("/api/manager", { task, ...payload }), [post]);

  const act = useCallback(
    async (type: string, payload: Payload = {}) => {
      await post("/api/action", { type, ...payload });
      if (NUDGE_TYPES.has(type)) {
        if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
        nudgeTimer.current = setTimeout(() => void mgr("nudge").catch(() => {}), NUDGE_DELAY);
      }
    },
    [post, mgr],
  );

  // 평소 15초, 매니저가 일하는 중이면 1.5초마다 새로 읽는다
  const busy = (s?.busy.length ?? 0) > 0;
  useEffect(() => {
    const id = setInterval(refresh, busy ? 1500 : 15000);
    return () => clearInterval(id);
  }, [refresh, busy]);

  useEffect(() => {
    // 첫 로드: 외부(서버) 상태를 읽어 온다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  if (!s) return <>{error ? <div className="p-8 text-red-600">{error}</div> : fallback}</>;
  return <Ctx.Provider value={{ s, act, mgr, refresh, error, chatItemId, openItemChat }}>{children}</Ctx.Provider>;
}
