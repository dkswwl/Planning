"use client";

import { useState } from "react";
import { useStore } from "./store";
import { Button, Card, Spinner } from "./ui";
import { localYmd } from "@/lib/dates";

export default function SettingsView() {
  const { s, act, mgr } = useStore();
  const [start, setStart] = useState(s.settings.dayStart);
  const [end, setEnd] = useState(s.settings.dayEnd);
  const [model, setModel] = useState(s.settings.model);
  const [test, setTest] = useState<{ ok: boolean; message: string; ms: number } | null>(null);
  const [testing, setTesting] = useState(false);
  const [importMsg, setImportMsg] = useState("");

  const todayCalls = s.meta.calls.filter((c) => localYmd(c.at) === s.today && !c.mock);
  const byTask = todayCalls.reduce<Record<string, number>>((m, c) => ({ ...m, [c.task]: (m[c.task] ?? 0) + 1 }), {});

  const runTest = async () => {
    setTesting(true);
    setTest(null);
    try {
      const r = await mgr("test");
      setTest(r.test ?? null);
    } finally {
      setTesting(false);
    }
  };

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    if (!confirm("가져온 파일로 지금 데이터를 모두 바꿉니다. 지금 데이터는 data/backups 에 백업됩니다. 계속할까요?")) return;
    try {
      const data = JSON.parse(await file.text());
      await act("importData", { data });
      setImportMsg("가져오기 완료");
    } catch (e) {
      setImportMsg(`실패: ${e instanceof Error ? e.message : e}`);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-lg font-semibold">설정</h1>

      <Card title="하루 시작·마감 시각">
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="space-y-1">
            <div className="text-xs text-neutral-500">시작 (오늘 할 일 초안)</div>
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="rounded border border-neutral-300 px-2 py-1" />
          </label>
          <label className="space-y-1">
            <div className="text-xs text-neutral-500">마감 (오늘 회고)</div>
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="rounded border border-neutral-300 px-2 py-1" />
          </label>
          <Button variant="primary" onClick={() => act("updateSettings", { settings: { dayStart: start, dayEnd: end } })}>
            저장
          </Button>
        </div>
        <p className="mt-2 text-xs text-neutral-500">앱이 열려 있을 때(또는 그 시각 이후 처음 열 때) 실행됩니다.</p>
      </Card>

      <Card title="매니저 연결 (Claude Code)">
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={runTest} disabled={testing}>
              매니저 연결 확인
            </Button>
            {testing && <Spinner label="claude -p 호출 중" />}
            {test && <span className={test.ok ? "text-green-700" : "text-red-600"}>{test.message} ({(test.ms / 1000).toFixed(1)}초)</span>}
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={s.settings.mock} onChange={(e) => act("updateSettings", { settings: { mock: e.target.checked } })} />
            연습용 매니저 (AI 호출 없이 정해진 답. 화면 흐름 확인용)
          </label>
          <div className="flex flex-wrap items-end gap-2">
            <label className="space-y-1">
              <div className="text-xs text-neutral-500">모델 (비우면 Claude Code 기본값. 예: sonnet, opus, haiku)</div>
              <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="기본값" className="rounded border border-neutral-300 px-2 py-1" />
            </label>
            <Button onClick={() => act("updateSettings", { settings: { model } })}>저장</Button>
          </div>
          <div className="rounded bg-neutral-50 p-2 text-xs text-neutral-600">
            <div className="font-medium">오늘 매니저 호출 {todayCalls.length}회 (구독 한도 소모 확인용)</div>
            <div>{Object.entries(byTask).map(([k, v]) => `${k} ${v}`).join(" · ") || "없음"}</div>
            {todayCalls.some((c) => !c.ok) && <div className="text-red-600">실패 {todayCalls.filter((c) => !c.ok).length}회. 최근: {todayCalls.filter((c) => !c.ok).at(-1)?.error}</div>}
          </div>
        </div>
      </Card>

      <Card title="데이터 내보내기·가져오기">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <a href="/api/export" className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 hover:bg-neutral-100">
            전체 JSON 내보내기
          </a>
          <label className="cursor-pointer rounded-md border border-neutral-300 bg-white px-3 py-1.5 hover:bg-neutral-100">
            JSON 가져오기
            <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => onImport(e.target.files?.[0])} />
          </label>
          {importMsg && <span className="text-xs">{importMsg}</span>}
        </div>
        <p className="mt-2 text-xs text-neutral-500">
          하루에 한 번 backups 폴더에 백업됩니다. 변경 이벤트 {s.eventCount}개 기록됨.
        </p>
        <div className="mt-2 space-y-0.5 rounded bg-neutral-50 p-2 text-xs text-neutral-600">
          <div>
            데이터 폴더: <code className="break-all">{s.dataDir}</code>
          </div>
          <div>
            이 컴퓨터: {s.host}
            {s.meta.lastWrite && ` · 마지막 저장: ${s.meta.lastWrite.host} ${new Date(s.meta.lastWrite.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}`}
          </div>
          <div className="text-neutral-400">두 컴퓨터를 동기화하려면 README의 &quot;맥북과 데스크톱 동기화&quot;를 따라 데이터 폴더를 iCloud Drive로 옮기세요.</div>
        </div>
      </Card>
    </div>
  );
}
