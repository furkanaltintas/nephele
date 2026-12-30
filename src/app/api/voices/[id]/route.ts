import { NextResponse, type NextRequest } from "next/server";
import { voices } from "@/modules/voices/server/repository";
import { fail, ownerFrom, sameOrigin } from "@/modules/voices/server/request";

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/voices/[id]">) {
  if (!sameOrigin(req)) return fail(403, "This request came from another site.");
  const id = Number((await ctx.params).id);
  const owner = ownerFrom(req);
  // Same answer whether the record is missing or someone else's: its existence is not leaked
  if (!Number.isSafeInteger(id) || !owner || !voices().removeOwned(id, owner))
    return fail(404, "You have no such voice.");
  return new NextResponse(null, { status: 204 });
}
