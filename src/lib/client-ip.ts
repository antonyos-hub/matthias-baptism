// Use the address the platform appends or sets. The first X-Forwarded-For hop
// can be supplied by the visitor, so it is never used as the rate-limit key.
export function trustedClientIp(request: Request): string {
  const platform =
    request.headers.get("x-vercel-forwarded-for")?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "";
  if (platform) return platform.split(",")[0]?.trim().slice(0, 80) || "unknown";

  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const hops = forwarded
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const last = hops.at(-1) ?? "";
  return (last || "unknown").slice(0, 80);
}
