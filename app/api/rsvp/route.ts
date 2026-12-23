import { trustedClientIp } from "@/src/lib/client-ip";
import { sql } from "@/src/lib/db";
import { tooMany } from "@/src/lib/rate-limit";
import { MAX_REPLIES, rsvpClosed, validateRsvp } from "@/src/lib/rsvp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BODY = 4000;
const DAILY_CEILING = 200;
const PER_VISITOR_DAILY = 6;
const PER_NAME_DAILY = 3;

async function readBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > MAX_BODY) return null;

  const reader = request.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function dayStartSql(): string {
  return "created_at >= date_trunc('day', now() at time zone 'America/Phoenix') at time zone 'America/Phoenix'";
}

export async function POST(request: Request) {
  const raw = await readBody(request);
  if (raw === null) {
    return Response.json({ error: "That reply is too long." }, { status: 413 });
  }

  if (rsvpClosed()) {
    return Response.json({ error: "RSVPs closed on February 28, 2027. Please contact the family directly." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Please fill in the RSVP form." }, { status: 400 });
  }

  if (body && typeof body === "object" && "website" in body) {
    const trap = (body as { website?: unknown }).website;
    if (typeof trap === "string" && trap.trim() !== "") {
      return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
    }
  }

  const parsed = validateRsvp(body);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const ip = trustedClientIp(request);
  if (await tooMany("rsvp", ip, 8, 10 * 60 * 1000)) {
    return Response.json({ error: "Please wait a few minutes and try again." }, { status: 429 });
  }

  const countRows = await sql<{ n: string | number }>("select count(*)::int as n from rsvps");
  if (Number(countRows[0]?.n ?? 0) >= MAX_REPLIES) {
    return Response.json({ error: "RSVPs are closed. Please contact the family directly." }, { status: 403 });
  }

  const dayRows = await sql<{ n: string | number }>(`select count(*)::int as n from rsvps where ${dayStartSql()}`);
  if (Number(dayRows[0]?.n ?? 0) >= DAILY_CEILING) {
    return Response.json({ error: "Please try again tomorrow, or contact the family directly." }, { status: 429 });
  }

  const visitorRows = await sql<{ n: string | number }>(
    `select count(*)::int as n from rsvps where client_key = $1 and ${dayStartSql()}`,
    [ip],
  );
  if (Number(visitorRows[0]?.n ?? 0) >= PER_VISITOR_DAILY) {
    return Response.json({ error: "Please wait and try again later." }, { status: 429 });
  }

  const nameRows = await sql<{ n: string | number }>(
    `select count(*)::int as n from rsvps where lower(full_name) = lower($1) and ${dayStartSql()}`,
    [parsed.value.fullName],
  );
  if (Number(nameRows[0]?.n ?? 0) >= PER_NAME_DAILY) {
    return Response.json({ error: "Please wait and try again later." }, { status: 429 });
  }

  const duplicate = await sql<{ id: string | number }>(
    `select id from rsvps
     where full_name = $1 and attend = $2 and adults = $3 and kids = $4 and message = $5
       and created_at >= now() - interval '24 hours'
     limit 1`,
    [parsed.value.fullName, parsed.value.attend, parsed.value.adults, parsed.value.kids, parsed.value.message],
  );
  if (duplicate[0]) {
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  }

  await sql(
    "insert into rsvps (full_name, attend, adults, kids, message, client_key) values ($1, $2, $3, $4, $5, $6)",
    [parsed.value.fullName, parsed.value.attend, parsed.value.adults, parsed.value.kids, parsed.value.message, ip],
  );

  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
