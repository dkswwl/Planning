"use client";

import { useEffect, useState } from "react";
import { StoreProvider, useStore } from "./store";
import { cx, Spinner } from "./ui";
import TodayView from "./TodayView";
import ChatView from "./ChatView";
import RoadmapView from "./RoadmapView";
import ReviewView from "./ReviewView";
import SettingsView from "./SettingsView";
import ItemChat from "./ItemChat";
import { mdw } from "@/lib/dates";

const VIEWS = [
  { id: "today", label: "오늘" },
  { id: "chat", label: "매니저 채팅" },
  { id: "roadmap", label: "로드맵" },
  { id: "review", label: "회고" },
  { id: "settings", label: "설정" },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

export default function App() {
  return (
    <StoreProvider fallback={<div className="p-8 text-neutral-500">불러오는 중…</div>}>
      <Shell />
    </StoreProvider>
  );
}

const BUSY_LABEL: Record<string, string> = {
  draft: "오늘 할 일 초안 작성 중",
  review: "오늘 회고 작성 중",
  quick: "입력 확인 중",
  chat: "채팅 답변 중",
};

function Shell() {
  const { s, error, chatItemId } = useStore();
  const [view, setView] = useState<ViewId>("today");

  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1) as ViewId;
      if (VIEWS.some((v) => v.id === h)) setView(h);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const go = (v: ViewId) => {
    history.replaceState(null, "", `#${v}`);
    setView(v);
  };
  const pending = s.proposals.filter((p) => p.status === "pending").length;
  const busyText = s.busy.map((b) => BUSY_LABEL[b] ?? "매니저 작업 중").filter((v, i, a) => a.indexOf(v) === i);

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-neutral-200 bg-white px-2 py-2 md:w-44 md:flex-col md:border-r md:border-b-0 md:px-3 md:py-4">
        <div className="hidden px-2 pb-4 md:block">
          <div className="text-sm font-bold">이겨내기 매니저</div>
          <div className="text-xs text-neutral-500">{mdw(s.today)} {s.now}</div>
        </div>
        {VIEWS.map((v) => (
          <button
            key={v.id}
            onClick={() => go(v.id)}
            className={cx(
              "flex items-center justify-between rounded-md px-2 py-1.5 text-left text-sm whitespace-nowrap",
              view === v.id ? "bg-neutral-900 text-white" : "text-neutral-700 hover:bg-neutral-100",
            )}
          >
            {v.label}
            {v.id === "today" && pending > 0 && (
              <span className={cx("ml-2 rounded-full px-1.5 text-[11px]", view === v.id ? "bg-white text-neutral-900" : "bg-amber-200 text-amber-900")}>{pending}</span>
            )}
          </button>
        ))}
        <div className="hidden flex-1 md:block" />
        <div className="hidden space-y-1 px-2 md:block">
          {busyText.map((t) => (
            <Spinner key={t} label={t} />
          ))}
          {s.settings.mock && <div className="text-[11px] text-amber-700">연습용 매니저 모드</div>}
        </div>
      </nav>

      <main className="min-w-0 flex-1 p-3 md:p-5">
        {error && <div className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        {busyText.length > 0 && (
          <div className="mb-2 md:hidden">
            <Spinner label={busyText.join(", ")} />
          </div>
        )}
        {view === "today" && <TodayView />}
        {view === "chat" && <ChatView />}
        {view === "roadmap" && <RoadmapView />}
        {view === "review" && <ReviewView />}
        {view === "settings" && <SettingsView />}
      </main>

      {chatItemId && <ItemChat key={chatItemId} planItemId={chatItemId} />}
    </div>
  );
}
