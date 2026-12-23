import {
  clearSessionCookie,
  hasGuestSession,
  makeSessionCookie,
  passwordMatches,
  sameOriginWrite,
} from "@/src/lib/guest-auth";
import { sql } from "@/src/lib/db";
import { ATTEND_NO, ATTEND_YES, escapeHtml, type RsvpRow } from "@/src/lib/rsvp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const attempts = new Map<string, number[]>();

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  return ip.slice(0, 80);
}

function tooMany(key: string): boolean {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const stamps = (attempts.get(key) ?? []).filter((t) => now - t < windowMs);
  if (stamps.length >= 8) {
    attempts.set(key, stamps);
    return true;
  }
  stamps.push(now);
  attempts.set(key, stamps);
  return false;
}

function page(body: string, status = 200, extra: HeadersInit = {}): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
      ...extra,
    },
  });
}

function shell(title: string, inner: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${escapeHtml(title)}</title>
  <link rel="icon" href="/favicon.ico">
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
    label { display:block; font-family:Cinzel, serif; font-size:11px; letter-spacing:.16em; text-transform:uppercase; margin-bottom:8px; }
    input[type=password] { width:100%; font:inherit; font-size:20px; padding:12px 14px; border:1px solid var(--line); border-radius:10px; }
    button { font-family:Cinzel, serif; font-size:11px; letter-spacing:.14em; text-transform:uppercase; background:var(--dusty); color:#fff; border:0; border-radius:999px; padding:12px 16px; margin-top:14px; }
    .reply button { background:transparent; color:var(--soft); border:1px solid var(--line); padding:8px 12px; margin-top:0; }
    .err { color:#8A6A3F; font-style:italic; }
  </style>
</head>
<body>
  <main>${inner}</main>
</body>
</html>`;
}

function loginPage(error = ""): string {
  return shell(
    "Guest list",
    `<h1>Guest list</h1>
    <p class="lead">This page is for the family. Enter the password to see replies.</p>
    ${error ? `<p class="err">${escapeHtml(error)}</p>` : ""}
    <form method="post" action="/guest-list">
      <input type="hidden" name="action" value="login">
      <label for="password">Password</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required>
      <button type="submit">Open guest list</button>
    </form>`,
  );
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
    "select id, full_name, attend, adults, kids, message, created_at from rsvps order by created_at desc, id desc",
  );
}

function renderList(rows: RsvpRow[]): string {
  const attending = rows.filter((r) => r.attend === ATTEND_YES);
  const adults = attending.reduce((sum, r) => sum + Number(r.adults || 0), 0);
  const kids = attending.reduce((sum, r) => sum + Number(r.kids || 0), 0);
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
            <p class="meta">${escapeHtml(String(row.adults))} ${Number(row.adults) === 1 ? "adult" : "adults"} · ${escapeHtml(String(row.kids))} ${Number(row.kids) === 1 ? "kid" : "kids"} · ${escapeHtml(formatWhen(row.created_at))}</p>
            ${message}
            <form method="post" action="/guest-list">
              <input type="hidden" name="action" value="delete">
              <input type="hidden" name="id" value="${escapeHtml(String(row.id))}">
              <button type="submit">Remove reply</button>
            </form>
          </article>`;
        })
        .join("")
    : `<p class="empty">No replies yet.</p>`;

  return shell(
    "Guest list",
    `<h1>Guest list</h1>
    <p class="lead">Private replies for Matthias's baptism. Running headcount is for guests who are attending.</p>
    <section class="totals" aria-label="Headcount">
      <div><strong>${adults}</strong><span>Adults</span></div>
      <div><strong>${kids}</strong><span>Kids</span></div>
      <div><strong>${adults + kids}</strong><span>Total</span></div>
    </section>
    ${items}
    <form method="post" action="/guest-list">
      <input type="hidden" name="action" value="logout">
      <button type="submit">Sign out</button>
    </form>`,
  );
}

export async function GET(request: Request) {
  if (!(await hasGuestSession(request))) return page(loginPage());
  return page(renderList(await loadReplies()));
}

export async function POST(request: Request) {
  if (!sameOriginWrite(request)) {
    return page(loginPage("Please open this page directly and try again."), 403);
  }
  const form = await request.formData();
  const action = String(form.get("action") ?? "");

  if (action === "login") {
    if (tooMany(clientKey(request))) {
      return page(loginPage("Please wait a few minutes and try again."), 429);
    }
    const password = String(form.get("password") ?? "");
    if (!passwordMatches(password)) {
      return page(loginPage("That password did not match."), 401);
    }
    return new Response(null, {
      status: 303,
      headers: {
        location: "/guest-list",
        "set-cookie": await makeSessionCookie(),
        "cache-control": "no-store",
      },
    });
  }

  if (!(await hasGuestSession(request))) return page(loginPage(), 401);

  if (action === "logout") {
    return new Response(null, {
      status: 303,
      headers: { location: "/guest-list", "set-cookie": clearSessionCookie(), "cache-control": "no-store" },
    });
  }

  if (action === "delete") {
    const id = String(form.get("id") ?? "");
    if (!/^\d+$/.test(id)) return new Response("Bad request", { status: 400 });
    await sql("delete from rsvps where id = $1", [id]);
    return new Response(null, {
      status: 303,
      headers: { location: "/guest-list", "cache-control": "no-store" },
    });
  }

  return new Response("Bad request", { status: 400 });
}
