import { connection } from "next/server";
import { currentState } from "@/lib/state";

export async function GET() {
  await connection();
  return Response.json(currentState());
}
