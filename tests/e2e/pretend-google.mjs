/** Stands in for Google in the browser tests. It checks what Google checks: the client, the way back, one use of a code, and PKCE. */
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
const codes = new Map(), part = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost:3101"), q = url.searchParams;
  if (url.pathname === "/auth") {
    res.setHeader("content-type", "text/html");
    return res.end(`<h1>Pretend Google</h1><form action="/choose">${[...q].map(([k, v]) => `<input type="hidden" name="${k}" value="${v.replace(/[<>"&]/g, "")}">`).join("")}<label>Google email <input name="email"></label><label><input type="checkbox" name="unproved">not verified</label><button>Allow</button><button name="no" value="1">Cancel</button></form>`);
  }
  if (url.pathname === "/choose") {
    const back = new URL(q.get("redirect_uri")); back.searchParams.set("state", q.get("state"));
    if (q.get("no")) back.searchParams.set("error", "access_denied");
    else { const code = randomUUID(); codes.set(code, Object.fromEntries(q)); back.searchParams.set("code", code); }
    res.statusCode = 302; res.setHeader("location", back.href); return res.end();
  }
  if (url.pathname === "/token") {
    let body = ""; for await (const c of req) body += c;
    const f = new URLSearchParams(body), x = codes.get(f.get("code")); codes.delete(f.get("code"));
    const ok = x && f.get("client_id") === "test-client" && f.get("client_secret") === "test-secret" && f.get("redirect_uri") === x.redirect_uri && createHash("sha256").update(f.get("code_verifier") ?? "").digest("base64url") === x.code_challenge;
    res.statusCode = ok ? 200 : 400; res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify(ok ? { id_token: `${part({ alg: "none" })}.${part({ iss: "https://accounts.google.com", aud: x.client_id, nonce: x.nonce, sub: `sub-${x.email}`, email: x.email, email_verified: !x.unproved, name: "Asha Rao", exp: Math.floor(Date.now() / 1000) + 600 })}.x` } : { error: "invalid_grant" }));
  }
  res.end("up");
}).listen(3101);
