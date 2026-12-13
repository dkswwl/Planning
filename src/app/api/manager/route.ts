import { chat, expandAnswer, generateDraft, generateReview, itemChat, quickSuggest, testConnection } from "@/lib/manager/tasks";
import { mutate } from "@/lib/db";
import { ensureLog, iso, today } from "@/lib/rules";
import { snapshot } from "@/lib/state";

// 매니저 호출은 수 초~수십 초 걸리므로 기다리지 않고 바로 상태를 돌려준다.
// 화면은 busy 목록을 보고 진행 중 표시를 하고, 끝날 때까지 자주 새로 읽는다.

export async function POST(req: Request) {
  try {
    const body = await req.json();
    switch (body.task) {
      case "draft":
        mutate((d) => {
          ensureLog(d, today()).draft = { status: "none" };
        });
        void generateDraft();
        break;
      case "review":
        mutate((d) => {
          const log = ensureLog(d, today());
          log.closedAt = iso();
          log.review = { status: "none" };
        });
        void generateReview();
        break;
      case "nudge":
        void quickSuggest();
        break;
      case "chat":
        if (String(body.message ?? "").trim()) void chat(String(body.message).trim());
        break;
      case "itemChat":
        if (String(body.message ?? "").trim()) void itemChat(String(body.planItemId), String(body.message).trim());
        break;
      case "answer":
        void expandAnswer(String(body.planItemId));
        break;
      case "test":
        return Response.json({ test: await testConnection(), ...snapshot() });
      default:
        return Response.json({ error: "알 수 없는 작업" }, { status: 400 });
    }
    // busy 표시가 잡히도록 한 틱 양보
    await new Promise((r) => setTimeout(r, 30));
    return Response.json(snapshot());
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
