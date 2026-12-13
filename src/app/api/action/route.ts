import { runUserAction } from "@/lib/actions";
import { snapshot } from "@/lib/state";

export async function POST(req: Request) {
  try {
    const act = await req.json();
    runUserAction(act);
    return Response.json(snapshot());
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
