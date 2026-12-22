import { sql } from "@/src/lib/db";
import { isResultsSlug, RESULTS_SLUG } from "@/src/lib/results";
import { ATTEND_NO, ATTEND_YES, escapeHtml, type RsvpRow } from "@/src/lib/rsvp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function notFound() {
  return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

function formatWhen(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    timeZone: "America/Phoenix",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

async function loadReplies(): Promise<RsvpRow[]> {
  return sql<RsvpRow>(
    "select id, full_name, attend, guests, message, created_at from rsvps order by created_at desc, id desc",
  );
}

function renderPage(rows: RsvpRow[]): string {
  const attending = rows.filter((r) => r.attend === ATTEND_YES);
  const declines = rows.filter((r) => r.attend === ATTEND_NO);
  const guestsAttending = attending.reduce((sum, r) => sum + Number(r.guests || 0), 0);

  const items = rows.length
    ? rows
        .map((row) => {
          const yes = row.attend === ATTEND_YES;
          const message = row.message?.trim()
            ? `<p class="msg">${escapeHtml(row.message)}</p>`
            : `<p class="msg muted">No message</p>`;
          return `<article class="reply">
            <div class="reply-top">
              <h2>${escapeHtml(row.full_name)}</h2>
              <span class="pill ${yes ? "yes" : "no"}">${yes ? "Attending" : "Declined"}</span>
            </div>
            <p class="meta">${escapeHtml(String(row.guests))} ${Number(row.guests) === 1 ? "guest" : "guests"} · ${escapeHtml(formatWhen(row.created_at))}</p>
            ${message}
            <form method="post" action="/${RESULTS_SLUG}">
              <input type="hidden" name="action" value="delete">
              <input type="hidden" name="id" value="${escapeHtml(String(row.id))}">
              <button type="submit">Remove reply</button>
            </form>
          </article>`;
        })
        .join("")
    : `<p class="empty">No replies yet.</p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>RSVP replies</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500&family=Cormorant+Garamond:wght@500;600&display=swap" rel="stylesheet">
  <style>
    :root { --navy:#1F2F4A; --soft:#3B4E6B; --dusty:#7E99B3; --pale:#E6EEF5; --line:#C0C6CC; }
    * { box-sizing: border-box; }
    body { margin:0; font-family:'Cormorant Garamond', Georgia, serif; color:var(--navy); background:#F7FAFC; }
    main { max-width:430px; margin:0 auto; padding:28px 18px 48px; }
    h1 { font-family:Cinzel, serif; font-size:22px; letter-spacing:.18em; text-transform:uppercase; font-weight:500; margin:0 0 8px; }
    .lead { margin:0 0 22px; color:var(--soft); font-size:18px; }
    .totals { display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; margin-bottom:22px; }
    .totals div { background:#fff; border:1px solid var(--line); border-radius:12px; padding:12px 8px; text-align:center; }
    .totals strong { display:block; font-size:28px; line-height:1; }
    .totals span { display:block; margin-top:6px; font-family:Cinzel, serif; font-size:10px; letter-spacing:.12em; text-transform:uppercase; color:var(--dusty); }
    .reply { background:#fff; border:1px solid var(--line); border-radius:14px; padding:16px; margin-bottom:12px; }
    .reply-top { display:flex; justify-content:space-between; gap:10px; align-items:flex-start; }
    h2 { font-size:24px; margin:0; font-weight:600; }
    .pill { font-family:Cinzel, serif; font-size:10px; letter-spacing:.12em; text-transform:uppercase; border-radius:999px; padding:6px 8px; white-space:nowrap; }
    .pill.yes { background:var(--pale); color:var(--navy); }
    .pill.no { background:#F4EFE8; color:#8A6A3F; }
    .meta { margin:8px 0; color:var(--soft); font-size:16px; }
    .msg { margin:0 0 12px; font-size:18px; }
    .muted { color:var(--soft); font-style:italic; }
    .empty { text-align:center; color:var(--soft); font-size:20px; }
    button { font-family:Cinzel, serif; font-size:11px; letter-spacing:.14em; text-transform:uppercase; background:transparent; color:var(--soft); border:1px solid var(--line); border-radius:999px; padding:8px 12px; }
  </style>
</head>
<body>
  <main>
    <h1>RSVP replies</h1>
    <p class="lead">Private list for Matthias's baptism. Keep this link to yourselves.</p>
    <section class="totals" aria-label="Totals">
      <div><strong>${attending.length}</strong><span>Attending</span></div>
      <div><strong>${guestsAttending}</strong><span>Guests</span></div>
      <div><strong>${declines.length}</strong><span>Declines</span></div>
    </section>
    ${items}
  </main>
</body>
</html>`;
}

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (!isResultsSlug(slug)) return notFound();
  const rows = await loadReplies();
  return new Response(renderPage(rows), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (!isResultsSlug(slug)) return notFound();

  const form = await request.formData();
  const action = String(form.get("action") ?? "");
  const id = String(form.get("id") ?? "");
  if (action !== "delete" || !/^\d+$/.test(id)) {
    return new Response("Bad request", { status: 400 });
  }

  await sql("delete from rsvps where id = $1", [id]);
  return new Response(null, {
    status: 303,
    headers: { location: `/${RESULTS_SLUG}`, "cache-control": "no-store" },
  });
}
