import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-lan-"));
process.env.ROADTOC1_DATA = dir;
process.env.ROADTOC1_VAULT = join(dir, "English");

const { openDb } = await import("./db.ts");
const lan = await import("./lan.ts");

const web = join(dir, "dist");
mkdirSync(join(web, "assets"), { recursive: true });
writeFileSync(join(web, "index.html"), "<!doctype html><title>app</title>");
writeFileSync(join(web, "assets", "a.js"), "console.log(1)");
writeFileSync(join(dir, "secret.txt"), "nope");

const token = lan.deviceToken(dir);
let from = "192.168.1.50";
const app = lan.createLanApp(openDb(join(dir, "t.db")), {
  webDir: web,
  token,
  pin: "123456",
  publicUrl: "http://192.168.1.130:5180",
  remoteAddr: () => from,
});
const req = (path: string, init: RequestInit & { host?: string; cookie?: string } = {}) =>
  app.request(path, {
    ...init,
    redirect: "manual",
    headers: { Host: init.host ?? "192.168.1.130:5180", ...(init.cookie ? { Cookie: init.cookie } : {}), ...(init.headers as object) },
  });

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("modo móvil (lan)", () => {
  it("[unit] solo IPs privadas y loopback", () => {
    expect(["192.168.1.2", "10.0.0.1", "172.20.3.4"].every(lan.isPrivateIPv4)).toBe(true);
    expect(["8.8.8.8", "172.32.0.1", "192.168.1.300", "evil.example", "192.168.1.2.nip.io"].some(lan.isPrivateIPv4)).toBe(false);
    expect(lan.isLoopback("::ffff:127.0.0.1")).toBe(true);
    expect(lan.isLoopback("192.168.1.2")).toBe(false);
    expect(lan.isLoopback(undefined)).toBe(false);
    expect(lan.deviceToken(dir)).toBe(token); // persiste entre arranques
    expect(lan.newPin()).toMatch(/^\d{6}$/);
  });

  it("[security] un móvil sin emparejar no ve ni la web ni la API", async () => {
    expect((await req("/")).headers.get("location")).toBe("/pair");
    expect((await req("/api/health")).status).toBe(401);
    expect((await req("/api/lan")).status).toBe(401);
    expect((await req("/", { cookie: `${lan.COOKIE}=${"0".repeat(64)}` })).status).toBe(302);
  });

  it("[security] Host con nombre de dominio se rechaza (DNS rebinding)", async () => {
    expect((await req("/pair", { host: "evil.example" })).status).toBe(403);
    expect((await req("/api/health", { host: "evil.example", cookie: `${lan.COOKIE}=${token}` })).status).toBe(403);
  });

  it("[business] con el código correcto queda emparejado y entra", async () => {
    expect((await req("/pair")).status).toBe(200);
    const r = await req("/pair?code=123456");
    expect(r.status).toBe(303);
    const cookie = r.headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    const c = cookie.split(";")[0]!;
    expect((await req("/api/health", { cookie: c })).status).toBe(200);
    const home = await req("/drill/3", { cookie: c }); // ruta de la SPA → index.html
    expect(await home.text()).toContain("<title>app</title>");
    expect((await req("/assets/a.js", { cookie: c })).headers.get("cache-control")).toMatch(/immutable/);
    // El móvil no ve el código de emparejar.
    expect(await (await req("/api/lan", { cookie: c })).json()).toEqual({ enabled: true, local: false });
  });

  it("[security] no se sale de la carpeta de la web", async () => {
    const c = `${lan.COOKIE}=${token}`;
    for (const p of ["/../secret.txt", "/%2e%2e/secret.txt", "/assets/..%2f..%2fsecret.txt"]) {
      const t = await (await req(p, { cookie: c })).text();
      expect(t).not.toContain("nope");
    }
    expect((await req("/%E0%A4%A", { cookie: c })).status).toBe(400);
  });

  it("[security] demasiados códigos erróneos bloquean el emparejamiento", async () => {
    from = "192.168.1.77";
    for (let i = 0; i < 5; i++) {
      const body = new URLSearchParams({ code: "000000" });
      expect((await req("/pair", { method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded" } })).status).toBe(401);
    }
    expect((await req("/pair?code=123456")).status).toBe(429); // ni con el bueno
  });

  it("[business] este ordenador entra sin emparejar y ve el código y el QR", async () => {
    from = "127.0.0.1";
    const j = (await (await req("/api/lan", { host: "localhost:5180" })).json()) as { pin: string; qr: string; pairUrl: string };
    expect(j.pin).toBe("123456");
    expect(j.pairUrl).toBe("http://192.168.1.130:5180/pair?code=123456");
    expect(j.qr).toMatch(/^<svg/);
    expect((await req("/api/health", { host: "localhost:5180" })).status).toBe(200);
  });
});
