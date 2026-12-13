import { connection } from "next/server";
import { currentState } from "@/lib/state";

export async function GET() {
  await connection();
  try {
    return Response.json(currentState());
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 503 });
  }
}
