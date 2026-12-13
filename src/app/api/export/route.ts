import { connection } from "next/server";
import { load } from "@/lib/db";
import { today } from "@/lib/rules";

export async function GET() {
  await connection();
  return new Response(JSON.stringify(load(), null, 1), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="manager-export-${today()}.json"`,
    },
  });
}
