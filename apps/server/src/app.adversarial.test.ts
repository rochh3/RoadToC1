import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-adv-app-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");
const { createApp } = await import("./app.ts");
const notes = await import("./notes.ts");

const db = openDb(join(dir, "test.db"));
const app = createApp(db);
const H = { Host: "127.0.0.1", "Content-Type": "application/json" };
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = H) =>
  app.request(`/api${path}`, { method, headers, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("app adversarial", () => {
  it.each(["127.0.0.1.evil.com", "localhost.evil.com", "evil.example", "127.0.0.2", "0.0.0.0:3000"])(
    "seguridad: Host parecido al local %s se rechaza con 403",
    async (host) => {
      const r = await call("GET", "/health", undefined, { Host: host });
      expect(r.status).toBe(403);
    },
  );

  it.each(["abc", "0", "-1", "1.5", "1e3x", "99999999999999999999999"])("abuse: id %s da 404 sin 500", async (id) => {
    for (const path of [`/exercises/${id}`, `/attempts/${id}`, `/notes/${id}`, `/mocks/${id}`]) {
      const r = await call("GET", path);
      expect(r.status, path).toBe(404);
    }
  });

  it.each([
    ["PUT", "/attempts/1", "{not json"],
    ["PUT", "/attempts/1", "null"],
    ["POST", "/exercises", "[]"],
    ["POST", "/exercises", "\"str\""],
    ["POST", "/attempts/1/submit", "null"],
    ["POST", "/notes", "null"],
    ["PATCH", "/notes/1", "{bad"],
  ])("abuse: %s %s con cuerpo %s no devuelve 500", async (method, path, body) => {
    const r = await call(method, path, body);
    expect([400, 404, 409]).toContain(r.status);
  });

  it("abuse: cuerpo JSON de 600KB se corta con 413", async () => {
    const r = await call("POST", "/exercises", { part: "uoe-2", pad: "x".repeat(600 * 1024) });
    expect(r.status).toBe(413);
  });

  it.each(["..%2F..%2Fetc%2Fpasswd", "' OR '1'='1", "%00", "AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA"])(
    "seguridad: id de import %s da 404 en todas las rutas",
    async (id) => {
      const checks: [string, string, unknown?][] = [
        ["GET", `/imports/${id}`],
        ["PATCH", `/imports/${id}/drafts/0`, { include: false }],
        ["POST", `/imports/${id}/confirm`],
        ["POST", `/imports/${id}/cancel`],
        ["POST", `/imports/${id}/retry`],
      ];
      for (const [m, p, b] of checks) {
        const r = await call(m, p, b);
        expect(r.status, `${m} ${p}`).toBe(404);
      }
    },
  );

  it("seguridad: mass assignment en POST /notes ignora builtin_key y status", async () => {
    const r = await call("POST", "/notes", { kind: "note", title: "mine", body: "x", builtin_key: "c1-connectors", status: "processing", id: 1, file: "/etc/passwd" });
    expect(r.status).toBe(201);
    const n = (await r.json()) as { id: number; builtin: boolean; status: string; file: string | null };
    expect(n).toMatchObject({ builtin: false, status: "ready", file: null });
    expect(n.id).not.toBe(1);
    const stored = db.prepare("SELECT builtin_key, file FROM notes WHERE id = ?").get(n.id);
    expect(stored).toEqual({ builtin_key: null, file: null });
  });

  it("seguridad: subida con nombre ../ se guarda con nombre generado dentro de NOTES_DIR", async () => {
    const form = new FormData();
    form.append("file", new File([new TextEncoder().encode("%PDF-1.4 x")], "../../../evil.pdf"));
    form.append("kind", "note");
    const r = await app.request("/api/notes/upload", { method: "POST", headers: { Host: "127.0.0.1" }, body: form });
    expect(r.status).toBe(201);
    const text = await r.text();
    const n = JSON.parse(text) as { id: number };
    expect(text).not.toContain(dir);
    const brief = notes.noteBrief(db, n.id);
    expect(brief.file).toBe(join(notes.NOTES_DIR, `note-${n.id}.pdf`));
    expect(existsSync(brief.file!)).toBe(true);
    expect(brief.original_name).not.toMatch(/[/\\]/);
  });

  it("abuse: POST /imports sin ficheros, con 5 ficheros o con parte inyectada da 400 y no crea filas", async () => {
    const pdf = (n: string) => new File(["%PDF-1.4 x"], n);
    const send = (files: File[], part?: string) => {
      const form = new FormData();
      for (const f of files) {
        form.append("files", f);
        form.append("roles", "exercises");
      }
      if (part !== undefined) form.append("part", part);
      return app.request("/api/imports", { method: "POST", headers: { Host: "127.0.0.1" }, body: form });
    };
    expect((await send([])).status).toBe(400);
    expect((await send([1, 2, 3, 4, 5].map((i) => pdf(`a${i}.pdf`)))).status).toBe(400);
    expect((await send([pdf("a.pdf")], "uoe-2'; DROP TABLE imports;--")).status).toBe(400);
    const plain = new FormData();
    plain.append("files", "not-a-file");
    expect((await app.request("/api/imports", { method: "POST", headers: { Host: "127.0.0.1" }, body: plain })).status).toBe(400);

    const count = db.prepare("SELECT COUNT(*) AS n FROM imports").get() as { n: number };
    expect(count.n).toBe(0);
    expect((await call("GET", "/parts/' OR 1=1--/exercises")).status).toBe(404);
  });
});
