import { sql } from "./db";

export async function tooMany(bucket: string, clientKey: string, limit: number, windowMs: number): Promise<boolean> {
  const since = new Date(Date.now() - windowMs).toISOString();
  const rows = await sql<{ n: string | number }>(
    "select count(*)::int as n from rate_limits where bucket = $1 and client_key = $2 and created_at >= $3",
    [bucket, clientKey, since],
  );
  const count = Number(rows[0]?.n ?? 0);
  if (count >= limit) return true;
  await sql("insert into rate_limits (bucket, client_key) values ($1, $2)", [bucket, clientKey]);
  await sql("delete from rate_limits where created_at < now() - interval '2 days'");
  return false;
}
