/**
 * Modo móvil: sirve la app (web ya compilada + API) en la wifi de casa para usarla desde el móvil.
 *
 * Seguridad: la app no tiene usuarios, así que cualquier aparato de la red que no sea este ordenador tiene que
 * emparejarse antes con un código de 6 cifras que solo se ve en este ordenador (terminal o /phone). Al acertarlo
 * recibe una cookie de dispositivo (HttpOnly, SameSite=Strict) que dura un año. Los intentos fallidos se limitan.
 * El Host solo puede ser local o una IP privada (sin nombres de dominio: evita el DNS rebinding).
 */
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { Hono, type Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import QRCode from "qrcode";
import type { DB } from "./db.ts";
import { createApp } from "./app.ts";

export const COOKIE = "rtc_device";
const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 10 * 60_000;
const GLOBAL_MAX_FAILS = 20;

/** 10.x, 172.16–31.x, 192.168.x (y nada de nombres de dominio). */
export function isPrivateIPv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (m.slice(1).some((x) => Number(x) > 255)) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export function isLoopback(addr: string | undefined): boolean {
  if (!addr) return false;
  const a = addr.replace(/^::ffff:/, "");
  return a === "::1" || /^127\./.test(a);
}

/** La IP de este ordenador en la wifi (la primera privada que encuentre). */
export function lanAddress(): string | undefined {
  for (const list of Object.values(networkInterfaces()))
    for (const i of list ?? []) if (i.family === "IPv4" && !i.internal && isPrivateIPv4(i.address)) return i.address;
  return undefined;
}

/** Token de dispositivo persistente: los móviles ya emparejados siguen dentro tras reiniciar. */
export function deviceToken(dataDir: string): string {
  const f = join(dataDir, "lan-device-token");
  if (existsSync(f)) {
    const t = readFileSync(f, "utf8").trim();
    if (/^[a-f0-9]{64}$/.test(t)) return t;
  }
  const t = randomBytes(32).toString("hex");
  writeFileSync(f, t, { mode: 0o600 });
  return t;
}

export const newPin = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};

export interface LanOptions {
  webDir: string;
  token: string;
  pin: string;
  /** Dirección que se enseña en el QR (http://IP:puerto). */
  publicUrl?: string;
  /** Para tests: de dónde viene la petición. Por defecto, la IP del socket. */
  remoteAddr?: (c: Context) => string | undefined;
}

export function createLanApp(db: DB, opts: LanOptions) {
  const api = createApp(db, { allowHost: isPrivateIPv4 });
  const app = new Hono();
  const webDir = resolve(opts.webDir);
  const fails = new Map<string, number[]>();
  const remote = opts.remoteAddr ?? ((c: Context) => (c.env as { incoming?: { socket?: { remoteAddress?: string } } })?.incoming?.socket?.remoteAddress);

  const pairUrl = opts.publicUrl ? `${opts.publicUrl}/pair?code=${opts.pin}` : undefined;

  // Host: local o IP privada. Igual que la API, pero también para la web y /pair.
  app.use("*", async (c, next) => {
    const host = (c.req.header("host") ?? "").replace(/:\d+$/, "");
    if (!["127.0.0.1", "localhost", "[::1]"].includes(host) && !isPrivateIPv4(host)) return c.text("forbidden host", 403);
    await next();
  });

  const recentFails = (ip: string) => {
    const now = Date.now();
    const list = (fails.get(ip) ?? []).filter((t) => now - t < FAIL_WINDOW_MS);
    fails.set(ip, list);
    return list.length;
  };
  const totalFails = () => [...fails.keys()].reduce((n, ip) => n + recentFails(ip), 0);

  const tryPair = (c: Context, code: string | undefined) => {
    const ip = remote(c) ?? "?";
    if (recentFails(ip) >= MAX_FAILS || totalFails() >= GLOBAL_MAX_FAILS) return "locked" as const;
    if (code && /^\d{6}$/.test(code) && same(code, opts.pin)) {
      setCookie(c, COOKIE, opts.token, { httpOnly: true, sameSite: "Strict", path: "/", maxAge: 365 * 24 * 3600 });
      fails.delete(ip);
      return "ok" as const;
    }
    if (code !== undefined) fails.get(ip)!.push(Date.now());
    return code === undefined ? ("ask" as const) : ("wrong" as const);
  };

  const paired = (c: Context) => {
    if (isLoopback(remote(c))) return true;
    const v = getCookie(c, COOKIE);
    return !!v && same(v, opts.token);
  };

  const pairPage = (c: Context, msg?: string, status: 200 | 401 | 429 = 200) =>
    c.html(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>RoadToC1 — connect this phone</title><meta name="color-scheme" content="light dark">
<style>
:root{--bg:#f6f4ef;--ink:#17212c;--muted:#47515d;--line:#cbc4b5;--accent:#1f3a5f;--on:#fff;--err:#a03a31}
@media (prefers-color-scheme:dark){:root{--bg:#12171d;--ink:#e8e6e1;--muted:#a7afb8;--line:#2c3540;--accent:#9db7d8;--on:#12171d;--err:#e29a90}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif;padding:24px 16px}
main{width:100%;max-width:360px}h1{font:600 1.6rem Georgia,serif;margin:0 0 .25rem}p{color:var(--muted);margin:0 0 1.25rem}
input{width:100%;font:600 2rem ui-monospace,monospace;letter-spacing:.4em;text-align:center;padding:.6rem;border:1px solid var(--line);border-radius:8px;background:transparent;color:var(--ink)}
button{margin-top:1rem;width:100%;padding:.85rem;border:0;border-radius:8px;background:var(--accent);color:var(--on);font:600 1rem system-ui}
.err{color:var(--err);font-weight:500}.mark{font:700 1.1rem Georgia,serif;color:var(--accent);margin-bottom:2rem}
</style></head><body><main>
<div class="mark">RoadTo<span>C1</span></div>
<h1>Connect this phone</h1>
<p>Enter the 6-digit code shown on your computer: in the terminal, or in RoadToC1 under <b>Phone</b>. You only need to do this once.</p>
${msg ? `<p class="err">${msg}</p>` : ""}
<form method="post" action="/pair"><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required autofocus aria-label="Code"><button>Connect</button></form>
</main></body></html>`,
      status,
    );

  const pairResult = (c: Context, r: ReturnType<typeof tryPair>) =>
    r === "ok"
      ? c.redirect("/", 303)
      : r === "locked"
        ? pairPage(c, "Too many wrong codes. Wait 10 minutes and try again.", 429)
        : r === "wrong"
          ? pairPage(c, "That code is not right. Check it on your computer.", 401)
          : pairPage(c);

  app.get("/pair", (c) => pairResult(c, tryPair(c, c.req.query("code"))));
  app.post("/pair", async (c) => {
    const form = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
    const code = typeof form.code === "string" ? form.code.trim() : "";
    return pairResult(c, tryPair(c, code));
  });

  // Todo lo demás exige estar emparejado (o ser este ordenador).
  app.use("*", async (c, next) => {
    if (paired(c)) return next();
    if (c.req.path.startsWith("/api/")) return c.json({ error: "Connect this device first: open /pair." }, 401);
    return c.redirect("/pair", 302);
  });

  // Datos para la página /phone: el código solo se le enseña a este ordenador.
  app.get("/api/lan", async (c) => {
    if (!isLoopback(remote(c))) return c.json({ enabled: true, local: false });
    return c.json({
      enabled: true,
      local: true,
      url: opts.publicUrl ?? null,
      pairUrl: pairUrl ?? null,
      pin: opts.pin,
      qr: pairUrl ? await QRCode.toString(pairUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M" }) : null,
    });
  });

  app.all("/api/*", (c) => api.fetch(c.req.raw, c.env));

  // Web compilada (SPA): ficheros de dist y, si no existe, index.html.
  app.get("*", (c) => {
    const index = join(webDir, "index.html");
    if (!existsSync(index)) return c.text("The web app is not built. Run: npm run phone", 503);
    let path: string;
    try {
      path = decodeURIComponent(c.req.path);
    } catch {
      return c.text("bad path", 400);
    }
    let file = resolve(webDir, "." + path);
    if (!(file + sep).startsWith(webDir + sep) || !existsSync(file) || !statSync(file).isFile()) file = index;
    const type = MIME[extname(file).toLowerCase()] ?? "application/octet-stream";
    const immutable = file.startsWith(join(webDir, "assets") + sep);
    return c.body(readFileSync(file), 200, {
      "Content-Type": type,
      "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
  });

  return app;
}
