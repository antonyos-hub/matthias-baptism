import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { sql } from "./db";

const COOKIE = "guest_list_session";
const SALT = Buffer.from("cf32e70eefed1215c9bd1bf22420376c", "hex");
const HASH = Buffer.from("7daa83121c40c7e4930b57c9be48151ee2903a7b231a8b89879eb5d95a821083", "hex");
const MAX_AGE_SEC = 60 * 60 * 12;

export function passwordMatches(password: string): boolean {
  if (!password || password.length > 200) return false;
  const digest = scryptSync(password, SALT, 32, { N: 16384, r: 8, p: 1 });
  return digest.length === HASH.length && timingSafeEqual(digest, HASH);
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
  const payload = `ok.${expires}`;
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
  if (parts.length !== 3 || parts[0] !== "ok") return false;
  const expires = Number(parts[1]);
  if (!Number.isFinite(expires) || expires < Math.floor(Date.now() / 1000)) return false;
  const secret = await sessionSecret();
  const expected = sign(secret, `ok.${parts[1]}`);
  const a = Buffer.from(parts[2]);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function sameOriginWrite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";
  const origin = request.headers.get("origin");
  return Boolean(origin);
}
