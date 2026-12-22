export const ATTEND_YES = "Joyfully accepts";
export const ATTEND_NO = "Regretfully declines";

export type RsvpInput = {
  fullName: string;
  attend: typeof ATTEND_YES | typeof ATTEND_NO;
  guests: number;
  message: string;
};

export type RsvpRow = {
  id: string | number;
  full_name: string;
  attend: string;
  guests: number;
  message: string;
  created_at: string | Date;
};

const MAX_NAME = 120;
const MAX_MESSAGE = 1000;
const MAX_REPLIES = 400;

export function validateRsvp(body: unknown): { ok: true; value: RsvpInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Please fill in the RSVP form." };
  }
  const data = body as Record<string, unknown>;
  const fullName = typeof data.name === "string" ? data.name.trim().replace(/\s+/g, " ") : "";
  const attend = typeof data.attend === "string" ? data.attend.trim() : "";
  const message = typeof data.message === "string" ? data.message.trim() : "";
  const guestsRaw = data.guests;
  const guests = typeof guestsRaw === "number" ? guestsRaw : Number(guestsRaw);

  if (!fullName) return { ok: false, error: "Please let us know your name." };
  if (fullName.length > MAX_NAME) return { ok: false, error: "Please use a shorter name." };
  if (attend !== ATTEND_YES && attend !== ATTEND_NO) {
    return { ok: false, error: "Please choose whether you will attend." };
  }
  if (!Number.isInteger(guests) || guests < 1 || guests > 6) {
    return { ok: false, error: "Please choose how many guests." };
  }
  if (message.length > MAX_MESSAGE) {
    return { ok: false, error: "Please shorten your message." };
  }
  return { ok: true, value: { fullName, attend, guests, message } };
}

export { MAX_REPLIES };

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
