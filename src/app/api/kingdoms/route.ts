import { connection, NextResponse } from "next/server";
import { voices } from "@/modules/voices/server/repository";

export async function GET() {
  await connection();
  return NextResponse.json({ totals: voices().totals() }, { headers: { "Cache-Control": "no-store" } });
}
