import { NextResponse, type NextRequest } from "next/server";
import { voices } from "@/modules/voices/server/repository";
import { fail, ownerFrom, sameOrigin } from "@/modules/voices/server/request";

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/voices/[id]">) {
  if (!sameOrigin(req)) return fail(403, "Bu istek başka bir siteden geldi.");
  const id = Number((await ctx.params).id);
  const owner = ownerFrom(req);
  // Kayıt yoksa da başkasınınsa da aynı yanıt: varlığı sızdırılmaz
  if (!Number.isSafeInteger(id) || !owner || !voices().removeOwned(id, owner))
    return fail(404, "Sana ait böyle bir ses yok.");
  return new NextResponse(null, { status: 204 });
}
