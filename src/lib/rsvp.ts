export const ATTEND_YES = "Joyfully accepts";
export const ATTEND_NO = "Regretfully declines";
export const RSVP_DEADLINE = new Date("2027-03-01T07:00:00.000Z"); // end of Feb 28, 2027 in America/Phoenix

export type RsvpInput = {
  fullName: string;
  attend: typeof ATTEND_YES | typeof ATTEND_NO;
  adults: number;
  kids: number;
  message: string;
};

export type RsvpRow = {
  id: string | number;
  full_name: string;
  attend: string;
  adults: number;
  kids: number;
  message: string;
  created_at: string | Date;
};

const MAX_NAME = 120;
const MAX_MESSAGE = 1000;
export const MAX_REPLIES = 400;

function asCount(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

export function validateRsvp(body: unknown): { ok: true; value: RsvpInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Please fill in the RSVP form." };
  }
  const data = body as Record<string, unknown>;
  const fullName = typeof data.name === "string" ? data.name.trim().replace(/\s+/g, " ") : "";
  const attend = typeof data.attend === "string" ? data.attend.trim() : "";
  const message = typeof data.message === "string" ? data.message.trim() : "";
  const adults = asCount(data.adults);
  const kids = asCount(data.kids);

  if (!fullName) return { ok: false, error: "Please let us know your name." };
  if (fullName.length > MAX_NAME) return { ok: false, error: "Please use a shorter name." };
  if (attend !== ATTEND_YES && attend !== ATTEND_NO) {
    return { ok: false, error: "Please choose whether you will attend." };
  }
  if (!Number.isInteger(adults) || adults < 0 || adults > 8) {
    return { ok: false, error: "Please choose how many adults." };
  }
  if (!Number.isInteger(kids) || kids < 0 || kids > 8) {
    return { ok: false, error: "Please choose how many kids." };
  }
  if (attend === ATTEND_YES && adults + kids < 1) {
    return { ok: false, error: "Please include at least one guest." };
  }
  if (message.length > MAX_MESSAGE) {
    return { ok: false, error: "Please shorten your message." };
  }
  return { ok: true, value: { fullName, attend, adults, kids, message } };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function rsvpClosed(now = new Date()): boolean {
  return now.getTime() > RSVP_DEADLINE.getTime();
}
