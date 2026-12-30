import { NextResponse, type NextRequest } from "next/server";
import { listVoicesSchema, newVoiceSchema } from "@/modules/voices/schema";
import { voices } from "@/modules/voices/server/repository";
import { allowWrite, fail, issueOwner, ownerFrom, sameOrigin } from "@/modules/voices/server/request";
import { addVoice, listVoices } from "@/modules/voices/server/service";

const MAX_BODY = 4096;

export async function GET(req: NextRequest) {
  const query = listVoicesSchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!query.success) return fail(400, "Bu süzgeç geçerli değil.");
  return NextResponse.json(listVoices(voices(), query.data, ownerFrom(req)), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail(403, "Bu istek başka bir siteden geldi.");
  const text = await req.text();
  if (text.length > MAX_BODY) return fail(413, "Gönderilen veri çok büyük.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, "Gönderilen veri okunamadı.");
  }
  const input = newVoiceSchema.safeParse(body);
  if (!input.success) return fail(422, input.error.issues[0]?.message ?? "Ses kaydı eksik.");
  if (!allowWrite(req)) return fail(429, "Kısa sürede çok ses bıraktın. On dakika sonra yeniden dene.");

  const known = ownerFrom(req);
  const fresh = known ? null : issueOwner(req);
  const res = NextResponse.json(addVoice(voices(), input.data, known ?? fresh!.owner), { status: 201 });
  fresh?.attach(res);
  return res;
}
