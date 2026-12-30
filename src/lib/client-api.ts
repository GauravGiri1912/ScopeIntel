import { z } from "zod";
import { BriefSchema, CallSchema, replyReadingSchema, VerdictSchema, type Brief, type Call, type CheckRequest, type ReplyRequest } from "./schema";
import type { Progress } from "./ai/pipeline";

export class ApiError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}
const ErrorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
async function send(url: string, method: string, body?: unknown, signal?: AbortSignal, keepalive = false): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), signal, keepalive });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError("offline", "We could not reach the server. Check your connection and try again.");
  }
  if (res.ok) return res;
  const err = ErrorSchema.safeParse(await res.json().catch(() => null));
  throw err.success ? new ApiError(err.data.error.code, err.data.error.message) : new ApiError("server", "Something went wrong on our side. Please try again.");
}
export async function call<T>(url: string, method: string, body: unknown, schema: z.ZodType<T>, signal?: AbortSignal, keepalive?: boolean): Promise<T> {
  const data: unknown = await (await send(url, method, body, signal, keepalive)).json().catch(() => null);
  const ok = schema.safeParse(data);
  if (!ok.success) throw new ApiError("server", "The server sent an answer we could not read. Please try again.");
  return ok.data;
}

/** Reads the analysis line by line, so each finished step can be shown while the next one runs. */
export async function requestBrief(request: string, signal: AbortSignal, tell: (p: Progress) => void): Promise<Brief> {
  const res = await send("/api/analyze", "POST", { request }, signal);
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  const line = (raw: string): Brief | null => {
    if (!raw.trim()) return null;
    const x = JSON.parse(raw) as { type: string; brief?: unknown; code?: string; message?: string };
    if (x.type === "error") throw new ApiError(x.code ?? "server", x.message ?? "Something went wrong. Please try again.");
    if (x.type !== "done") { tell(x as Progress); return null; }
    const b = BriefSchema.safeParse(x.brief);
    if (!b.success) throw new ApiError("server", "The server sent an answer we could not read. Please try again.");
    return b.data;
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      rest += value ?? "";
      const lines = rest.split("\n");
      rest = lines.pop()!;
      for (const l of done ? [...lines, rest] : lines) { const b = line(l); if (b) return b; }
      if (done) break;
    }
  } catch (e) {
    if (e instanceof ApiError || signal.aborted) throw e;
  }
  throw new ApiError("server", "The connection ended before the analysis was finished. Please try again.");
}

export const requestReply = (input: ReplyRequest, signal?: AbortSignal, onCall?: (c: Call) => void) =>
  call("/api/reply", "POST", input, z.object({ reading: replyReadingSchema(input.open.map((p) => p.ref), input.settled.map((p) => p.ref), input.work.map((p) => p.ref)), call: CallSchema.optional() }), signal).then((r) => { if (r.call) onCall?.(r.call); return r.reading; });
export const requestVerdicts = (input: CheckRequest, signal?: AbortSignal, onCall?: (c: Call) => void) =>
  call("/api/check", "POST", input, z.object({ verdicts: z.array(VerdictSchema), call: CallSchema.optional() }), signal).then((r) => { if (r.call) onCall?.(r.call); return r.verdicts; });

export const requestHindi = (lines: string[], signal?: AbortSignal) =>
  call("/api/translate", "POST", { lines }, z.object({ lines: z.record(z.string(), z.string()), call: CallSchema.optional() }), signal);

/* ---------- Accounts ---------- */

export const AccountSchema = z.object({ id: z.string(), name: z.string(), email: z.string(), confirmed: z.boolean(), hasPassword: z.boolean() });
const Who = z.object({ account: AccountSchema, moved: z.number(), left: z.number() });
const WithCode = Who.extend({ recovery: z.string() });
export const createAccount = (x: { name: string; email: string; password: string }) => call("/api/account", "POST", x, WithCode);
export const openAccount = (x: { email: string; password: string }) => call("/api/account/session", "POST", x, Who);
export const recoverAccount = (x: { email: string; code: string; password: string }) => call("/api/account/reset", "POST", x, WithCode);
export const newPassword = (x: { current: string; password: string }) => call("/api/account", "PATCH", x, Who);
export const removeAccount = (password: string) => call("/api/account", "DELETE", { password }, z.object({ deleted: z.boolean() }));
export const closeAccount = () => call("/api/account/session", "DELETE", {}, z.object({ signedOut: z.boolean() }));

/* ---------- The client's link ---------- */

const AnswersSchema = z.object({ answers: z.array(z.object({ id: z.string(), text: z.string(), unsure: z.boolean() })), extra: z.string(), lang: z.enum(["hi"]).optional(), agree: z.object({ ok: z.boolean(), name: z.string() }).optional() });
const StatusSchema = z.object({ id: z.string(), status: z.enum(["waiting", "answered", "closed"]), answers: AnswersSchema.nullable(), answeredAt: z.string().nullable(), expired: z.boolean() });
export type LinkStatus = z.infer<typeof StatusSchema>;
export const makeLink = (project: string, page: unknown) => call(`/api/projects/${project}/share`, "POST", page, z.object({ id: z.string(), token: z.string(), expires: z.string() }));
export const linkStatus = (project: string, share: string) => call(`/api/projects/${project}/share?share=${encodeURIComponent(share)}`, "GET", undefined, StatusSchema);
export const closeLink = (project: string, share: string) => call(`/api/projects/${project}/share`, "DELETE", { share }, z.object({ closed: z.boolean() }));
export const sendAnswers = (token: string, answers: z.infer<typeof AnswersSchema>) => call(`/api/client/${token}`, "POST", answers, z.object({ received: z.boolean() }));

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and blocked permissions.
    const area = Object.assign(document.createElement("textarea"), { value: text });
    area.style.cssText = "position:fixed;opacity:0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}
