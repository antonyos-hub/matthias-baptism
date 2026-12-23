// Only platform-set headers. x-forwarded-for can be supplied by the visitor,
// so it is never used as a rate-limit key.
export function trustedClientIp(request: Request): string {
  const platform =
    request.headers.get("x-vercel-forwarded-for")?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "";
  const ip = platform.split(",")[0]?.trim() ?? "";
  return (ip || "unknown").slice(0, 80);
}
