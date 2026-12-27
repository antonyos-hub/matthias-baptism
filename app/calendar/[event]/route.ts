export const dynamic = "force-dynamic";

const EVENTS = {
  ceremony: {
    filename: "matthias-baptism-ceremony.ics",
    title: "Matthias's Baptism — Ceremony",
    start: "20270314T130000",
    end: "20270314T143000",
    location: "Mar Abraham Chaldean Catholic Church, 6816 E Cactus Rd, Scottsdale, AZ 85254",
    description: "Holy Baptism of Matthias Milano Korkes",
  },
  reception: {
    filename: "matthias-baptism-reception.ics",
    title: "Matthias's Baptism — Reception",
    start: "20270314T150000",
    end: "20270314T180000",
    location: "Maggiano's Little Italy, Milano Room, 16405 N Scottsdale Rd, Scottsdale, AZ 85254",
    description: "Reception following the baptism of Matthias Milano Korkes",
  },
} as const;

function icsEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export async function GET(_request: Request, context: { params: Promise<{ event: string }> }) {
  const { event } = await context.params;
  const key = event.replace(/\.ics$/i, "") as keyof typeof EVENTS;
  const item = EVENTS[key];
  if (!item) return new Response("Not found", { status: 404 });

  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Matthias Baptism//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VTIMEZONE",
    "TZID:America/Phoenix",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:-0700",
    "TZOFFSETTO:-0700",
    "TZNAME:MST",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:${key}-20270314@baptism-invitation`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=America/Phoenix:${item.start}`,
    `DTEND;TZID=America/Phoenix:${item.end}`,
    `SUMMARY:${icsEscape(item.title)}`,
    `LOCATION:${icsEscape(item.location)}`,
    `DESCRIPTION:${icsEscape(item.description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");

  return new Response(body, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="${item.filename}"`,
      "cache-control": "no-store",
    },
  });
}
