import { sql } from "@/src/lib/db";
import { MAX_REPLIES, rsvpClosed, validateRsvp } from "@/src/lib/rsvp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const recent = new Map<string, number[]>();

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  return ip.slice(0, 80);
}

function tooMany(key: string): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const stamps = (recent.get(key) ?? []).filter((t) => now - t < windowMs);
  if (stamps.length >= 8) {
    recent.set(key, stamps);
    return true;
  }
  stamps.push(now);
  recent.set(key, stamps);
  return false;
}

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 8000) {
    return Response.json({ error: "That reply is too long." }, { status: 413 });
  }

  if (rsvpClosed()) {
    return Response.json({ error: "RSVPs closed on February 28, 2027. Please contact the family directly." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Please fill in the RSVP form." }, { status: 400 });
  }

  const parsed = validateRsvp(body);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  if (tooMany(clientKey(request))) {
    return Response.json({ error: "Please wait a few minutes and try again." }, { status: 429 });
  }

  const countRows = await sql<{ n: string | number }>("select count(*)::int as n from rsvps");
  const count = Number(countRows[0]?.n ?? 0);
  if (count >= MAX_REPLIES) {
    return Response.json({ error: "RSVPs are closed. Please contact the family directly." }, { status: 403 });
  }

  await sql(
    "insert into rsvps (full_name, attend, adults, kids, message) values ($1, $2, $3, $4, $5)",
    [parsed.value.fullName, parsed.value.attend, parsed.value.adults, parsed.value.kids, parsed.value.message],
  );

  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
