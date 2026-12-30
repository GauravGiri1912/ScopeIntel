/**
 * WhatsApp's official "click to chat" links. They open a chat with a message already typed.
 * The person always presses send themselves, so nothing here can know whether a message was sent.
 */
export type NumberCheck = { ok: true; digits: string } | { ok: false; why: string };

/** Takes a number as people write it and returns the form wa.me needs: country code first, digits only. */
export function checkNumber(raw: string): NumberCheck {
  const s = raw.replace(/[\u200e\u200f\u202a-\u202e]/g, "").trim();
  if (!/^\+?[\d\s().\-\u2010-\u2015]+$/.test(s)) return { ok: false, why: "Use digits only, for example +91 98765 43210." };
  // A country is never guessed. The wrong one would open a stranger's chat.
  if (!s.startsWith("+")) return { ok: false, why: "Start with + and the country code, for example +91 for India." };
  const digits = s.replace(/\(0\)/, "").replace(/\D/g, "");
  if (digits.startsWith("0")) return { ok: false, why: "A country code never starts with 0. Use +91, not +0091." };
  if (digits.startsWith("91") && !/^91[6-9]\d{9}$/.test(digits)) return { ok: false, why: "An Indian mobile number has 10 digits after +91 and starts with 6, 7, 8 or 9." };
  if (digits.length < 8 || digits.length > 15) return { ok: false, why: "This number is too short or too long. Check the country code and the digits." };
  return { ok: true, digits };
}

/** Without a number, WhatsApp lets the person pick a contact. */
export function chatUrl(text: string, digits = ""): string {
  if (digits && !/^[1-9]\d{7,14}$/.test(digits)) throw new Error("Not a checked number");
  // Half of an emoji cannot be encoded, for example after a cut.
  return `https://wa.me/${digits}?text=${encodeURIComponent(text.replace(/\p{Surrogate}/gu, ""))}`;
}

const line = (s: string) => s.replace(/\s+/g, " ").trim();
/** The only facts in it: the two names, the title the client sees on the page anyway, and the link. */
export function inviteText(i: { kind: "questions" | "agree"; client: string; from: string; title: string; url: string }): string {
  const hi = `Hi${line(i.client) ? ` ${line(i.client)}` : ""}${line(i.from) ? `, this is ${line(i.from)}` : ""}.`;
  const about = line(i.title) ? ` about “${line(i.title).slice(0, 120)}”` : "";
  return i.kind === "questions"
    ? `${hi}\n\nI have a few quick questions${about}. Most of them take one tap, and you do not need an account:\n${i.url}\n\nThank you!`
    : `${hi}\n\nI wrote down what we agreed${about}. Please read it, then say yes or tell me what should change:\n${i.url}\n\nThank you!`;
}
export const askText = (from: string, title: string) => `Hi${line(from) ? ` ${line(from)}` : ""}, I have a question about “${line(title).slice(0, 120)}”.`;

/** A link to this computer or home network cannot be opened by a client somewhere else. */
export const onlyHere = (host: string) => /^(?:localhost(?::\d+)?$|\[?::1|(?:127|10)(?:\.\d+){3}|0\.0\.0\.0|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(host) || /\.local(?::\d+)?$/i.test(host);

/* ---------- Numbers stay in this browser. They are not part of the project, the database or a backup. ---------- */

const KEY = "scopeintel:whatsapp:v1";
export interface Remembered { client: string; name: string; /** The user's own number, and whether the client's page may show it. */ mine: string; show: boolean }
const NONE: Remembered = { client: "", name: "", mine: "", show: false };
const all = (): Record<string, Partial<Remembered>> => { try { const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}"); return x && typeof x === "object" ? (x as Record<string, Partial<Remembered>>) : {}; } catch { return {}; } };
export const remembered = (project: string): Remembered => ({ ...NONE, ...all()[project] });
export function remember(project: string, p: Partial<Remembered>) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...all(), [project]: { ...remembered(project), ...p } })); } catch { /* storage is full or blocked */ }
}
export function forget(project: string) {
  try { const { [project]: _gone, ...rest } = all(); void _gone; localStorage.setItem(KEY, JSON.stringify(rest)); } catch { /* nothing saved */ }
}
