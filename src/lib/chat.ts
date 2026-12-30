/**
 * A WhatsApp chat, taken apart by code. Only the client's messages go on to the AI and can prove something.
 * What the user wrote themselves never counts, not even when the client answered "ok".
 */
import { MAX_REQUEST_CHARS, type Brief } from "./schema";

export interface ChatMessage { who: string; text: string }
export interface Chat { messages: ChatMessage[]; people: { name: string; count: number; first: string }[] }
export type ChatUse = NonNullable<Brief["chat"]>;

const DATE = String.raw`\d{1,4}[./-]\d{1,2}(?:[./-]\d{2,4})?`;
const TIME = String.raw`\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?: ?[ap]\.? ?m\.?)?`;
/** Exported from Android, exported from an iPhone, or copied from the phone or WhatsApp Web. */
const HEAD = new RegExp(String.raw`^(?:\[(?:${DATE},? ${TIME}|${TIME},? ${DATE})\] ?|${DATE},? ${TIME} - )(.*)$`, "i");
/** Written by WhatsApp, not by a person. */
const SYSTEM = /^(?:<[^>]*omitted>|<attached: [^>]*>|(?:image|video|audio|sticker|gif|document|contact card) omitted|.*\(file attached\)|this message was deleted\.?|you deleted this message\.?|null|messages and calls are end-to-end encrypted.*|(?:missed )?(?:voice|video) call.*|location: https?:\S+|waiting for this message.*)$/i;
const EDITED = /\s*<this message was edited>\s*$/i;

/** Returns null when the text is not a chat. */
export function parseChat(raw: string): Chat | null {
  const lines = raw.replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, "").replace(/[\u202f\u00a0]/g, " ").split(/\r?\n/);
  const messages: ChatMessage[] = [];
  let open: ChatMessage | null = null, heads = 0;
  for (const line of lines) {
    const head = HEAD.exec(line);
    if (!head) {
      if (open) open.text += `\n${line}`;
      // A chat starts with a chat line. A letter that only quotes one is a letter.
      else if (!heads && line.trim()) return null;
      continue;
    }
    heads++;
    const said = /^([^:]{1,60}): ?(.*)$/.exec(head[1]);
    // "Meera created this group" has no name in front of it.
    open = said ? { who: said[1].trim(), text: said[2] } : null;
    if (open) messages.push(open);
  }
  const real = messages.map((m) => ({ who: m.who, text: m.text.replace(EDITED, "").trim() })).filter((m) => m.text && !SYSTEM.test(m.text));
  if (heads < 2 || !real.length) return null;
  const people = [...new Set(real.map((m) => m.who))].map((name) => { const mine = real.filter((m) => m.who === name); return { name, count: mine.length, first: mine[0].text.split("\n")[0].slice(0, 90) }; });
  return { messages: real, people };
}

const ACK = /^(?:(?:ok(?:ay|ie|k)?|k|yes+|yeah|yep|yup|ya|sure|fine|done|great|good|nice|perfect|cool|thanks?|thank you|thx|haa?n?|ha+n? ?ji|ji|theek(?: hai)?|thik(?: hai)?|sahi(?: hai)?|accha|acha|bilkul|chalega|no|nope|nahi+n?|na|sir|bro|\p{Extended_Pictographic}|\p{Emoji_Modifier}|[\u200d\ufe0f])[\s.,!]*)+$/iu;

/** The client's own words, oldest first, and an honest count of everything that was left out. */
export function clientWords(chat: Chat, clients: string[]): { text: string; use: ChatUse } {
  const words: string[] = [], short: ChatUse["short"] = [];
  chat.messages.forEach((m, i) => {
    if (!clients.includes(m.who)) return;
    if (!ACK.test(m.text)) { words.push(m.text); return; }
    // "Ok" on its own never says what it agrees to, so it is shown with the message before it.
    const before = chat.messages.slice(0, i).findLast((x) => !clients.includes(x.who));
    short.push({ you: (before?.text ?? "").slice(0, 300), client: m.text.slice(0, 80) });
  });
  // The newest messages count most when a long chat does not fit.
  let from = words.length, size = 0;
  while (from > 0 && size + words[from - 1].length + 1 <= MAX_REQUEST_CHARS) size += words[--from].length + 1;
  return {
    text: words.slice(from).join("\n"),
    use: { clients, used: words.length - from, others: chat.messages.filter((m) => !clients.includes(m.who)).length, older: from, short: short.filter((s) => s.you).slice(-20) },
  };
}

const MAX_CHAT_BYTES = 5_000_000;
/** WhatsApp exports a .zip on most phones. This reads the chat in it and nothing else. */
export async function textFromZip(file: ArrayBuffer): Promise<string | null> {
  const v = new DataView(file), bytes = new Uint8Array(file);
  let end = v.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return null;
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0 && at + 46 <= v.byteLength && v.getUint32(at, true) === 0x02014b50; n--) {
    const method = v.getUint16(at + 10, true), packed = v.getUint32(at + 20, true), size = v.getUint32(at + 24, true), name = v.getUint16(at + 28, true), local = v.getUint32(at + 42, true);
    const path = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name));
    if (/\.txt$/i.test(path)) {
      if (size > MAX_CHAT_BYTES || local + 30 > v.byteLength) return null;
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), data = bytes.slice(start, start + packed);
      if (method === 0) return new TextDecoder().decode(data);
      if (method !== 8) return null;
      // The size in the file can lie, so the real one is counted while unpacking.
      const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), decoder = new TextDecoder();
      let text = "", total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return text + decoder.decode();
        total += value.length;
        if (total > MAX_CHAT_BYTES) { await reader.cancel(); return null; }
        text += decoder.decode(value, { stream: true });
      }
    }
    at += 46 + name + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return null;
}
/** The text of a file the user picked, or null when it is not one we can read. */
export async function readTextFile(f: File): Promise<string | null> {
  if (f.size > (/\.zip$/i.test(f.name) ? 100_000_000 : MAX_CHAT_BYTES)) return null;
  if (/\.zip$/i.test(f.name)) return textFromZip(await f.arrayBuffer()).catch(() => null);
  return /\.(txt|md|eml|csv)$/i.test(f.name) ? f.text() : null;
}
