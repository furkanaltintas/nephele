import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "nephele_owner";
const YEAR = 60 * 60 * 24 * 365;

const hash = (s: string) => createHash("sha256").update(s).digest("hex");

export const fail = (status: number, message: string, headers?: HeadersInit) =>
  NextResponse.json({ error: message }, { status, headers });

/** No accounts: the hash of a random key given to the browser owns the record. */
export function readOwner(token: string | undefined): string | null {
  return token && /^[0-9a-f]{48}$/.test(token) ? hash(token) : null;
}

export const ownerFrom = (req: NextRequest) => readOwner(req.cookies.get(COOKIE)?.value);
export const OWNER_COOKIE = COOKIE;

export function issueOwner(req: NextRequest) {
  const token = randomBytes(24).toString("hex");
  const secure = (req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol).startsWith("https");
  return {
    owner: hash(token),
    attach: (res: NextResponse) =>
      res.cookies.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: YEAR }),
  };
}

/** Turns away write requests that come from another site. */
export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

/** Sliding window in memory. With several servers it has to move to a shared store. */
const WINDOW = 10 * 60_000;
const LIMIT = 12;
const hits = new Map<string, number[]>();

export function allowWrite(req: NextRequest, now = Date.now()) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "yerel";
  const key = hash(ip);
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] > WINDOW) hits.delete(k);
  return true;
}
