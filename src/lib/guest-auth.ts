import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { sql } from "./db";

const COOKIE = "guest_list_session";
const MAX_AGE_SEC = 60 * 60 * 2;
const LOCAL_PASSWORD_FILE = "/cursor/stores/self/rsvp-password.txt";

async function expectedPassword(): Promise<string> {
  const fromEnv = process.env.BAPTISM_GUEST_LIST?.trim() ?? "";
  if (fromEnv) return fromEnv;
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  if (published) return "";
  try {
    return (await readFile(LOCAL_PASSWORD_FILE, "utf8")).trim();
  } catch {
    return "";
  }
}

export async function passwordMatches(password: string): Promise<boolean> {
  if (!password || password.length > 200) return false;
  const expected = await expectedPassword();
  if (!expected) return false;
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    timingSafeEqual(Buffer.alloc(32), Buffer.alloc(32));
    return false;
  }
  return timingSafeEqual(a, b);
}

async function sessionSecret(): Promise<string> {
  const existing = await sql<{ value: string }>("select value from app_secrets where name = $1", ["guest_session"]);
  if (existing[0]?.value) return existing[0].value;
  const value = randomBytes(32).toString("hex");
  await sql("insert into app_secrets (name, value) values ($1, $2) on conflict (name) do nothing", [
    "guest_session",
    value,
  ]);
  const again = await sql<{ value: string }>("select value from app_secrets where name = $1", ["guest_session"]);
  return again[0]?.value ?? value;
}

function sign(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export async function makeSessionCookie(): Promise<string> {
  const secret = await sessionSecret();
  const expires = Math.floor(Date.now() / 1000) + MAX_AGE_SEC;
  const nonce = randomBytes(16).toString("hex");
  const payload = `ok.${expires}.${nonce}`;
  const token = `${payload}.${sign(secret, payload)}`;
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE_SEC}${secure}`;
}

export function clearSessionCookie(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function readCookie(request: Request): string {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE) return rest.join("=");
  }
  return "";
}

export async function hasGuestSession(request: Request): Promise<boolean> {
  const token = readCookie(request);
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "ok") return false;
  const expires = Number(parts[1]);
  if (!Number.isFinite(expires) || expires < Math.floor(Date.now() / 1000)) return false;
  const secret = await sessionSecret();
  const expected = sign(secret, `ok.${parts[1]}.${parts[2]}`);
  const a = Buffer.from(parts[3]);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const ALLOWED_ORIGINS = new Set([
  "https://baptism-invitation.apps.grok.bot",
  "http://127.0.0.1:3000",
  "http://localhost:3000",
]);

function originOf(value: string | null): string {
  if (!value) return "";
  try {
    return new URL(value).origin;
  } catch {
    return "";
  }
}

export function guestListWriteAllowed(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;

  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  if (!origin && !referer) return false;

  if (origin) return ALLOWED_ORIGINS.has(origin);
  return ALLOWED_ORIGINS.has(originOf(referer));
}
