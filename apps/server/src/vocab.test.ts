import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-vocab-"));
process.env.ROADTOC1_DATA = dir;
process.env.ROADTOC1_VAULT = join(dir, "English");

const { openDb } = await import("./db.ts");
const { createApp } = await import("./app.ts");

const db = openDb(join(dir, "test.db"));
const app = createApp(db);
const H = { Host: "127.0.0.1", "Content-Type": "application/json" };
const call = async (method: string, path: string, body?: unknown, raw?: string) => {
  const r = await app.request(`/api${path}`, { method, headers: H, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
  return { status: r.status, json: (await r.json()) as any };
};

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("progreso del vocabulario", () => {
  it("[integration] empieza vacío", async () => {
    expect(await call("GET", "/vocab/progress")).toEqual({ status: 200, json: {} });
  });

  it("[integration] «la sé» sube de caja, un fallo la devuelve a 0 y cuenta aciertos y fallos", async () => {
    const r = await call("POST", "/vocab/progress", {
      results: [
        { id: "health/diagnose", ok: true, source: "card" },
        { id: "health/diagnose", ok: true, source: "quiz" },
        { id: "airport/jet-lag", ok: false, source: "quiz" },
      ],
    });
    expect(r.status).toBe(200);
    expect(r.json["health/diagnose"]).toMatchObject({ box: 2, seen: 2, correct: 2, wrong: 0 });
    expect(r.json["airport/jet-lag"]).toMatchObject({ box: 0, seen: 1, correct: 0, wrong: 1 });

    const again = await call("POST", "/vocab/progress", { results: [{ id: "health/diagnose", ok: false, source: "quiz" }] });
    expect(again.json).toEqual({ "health/diagnose": expect.objectContaining({ box: 0, seen: 3, correct: 2, wrong: 1 }) });

    const all = (await call("GET", "/vocab/progress")).json;
    expect(Object.keys(all).sort()).toEqual(["airport/jet-lag", "health/diagnose"]);
  });

  it("[integration] la caja no pasa de 3", async () => {
    const results = Array.from({ length: 6 }, () => ({ id: "fashion/trendy", ok: true, source: "card" }));
    expect((await call("POST", "/vocab/progress", { results })).json["fashion/trendy"].box).toBe(3);
  });

  it("[integration] reiniciar un tema borra solo ese tema", async () => {
    expect((await call("DELETE", "/vocab/progress?topic=health")).status).toBe(200);
    expect(Object.keys((await call("GET", "/vocab/progress")).json).sort()).toEqual(["airport/jet-lag", "fashion/trendy"]);
  });

  it("[security] palabras inventadas, campos de más o cuerpos raros → 400 sin tocar nada", async () => {
    const before = (await call("GET", "/vocab/progress")).json;
    for (const body of [
      { results: [{ id: "health/../../x", ok: true, source: "card" }] },
      { results: [{ id: "fashion/trendy", ok: true, source: "card", box: 3 }] },
      { results: [{ id: "fashion/trendy", ok: "yes", source: "card" }] },
      { results: [] },
      { results: "x" },
      [],
    ]) {
      expect((await call("POST", "/vocab/progress", body)).status).toBe(400);
    }
    expect((await call("POST", "/vocab/progress", undefined, "{not json")).status).toBe(400);
    // Una tanda con una palabra mala no guarda ninguna de las buenas.
    const mixed = { results: [{ id: "society/taboo", ok: true, source: "card" }, { id: "nope/x", ok: true, source: "card" }] };
    expect((await call("POST", "/vocab/progress", mixed)).status).toBe(400);
    expect((await call("GET", "/vocab/progress")).json).toEqual(before);
  });

  it("[security] reiniciar un tema que no existe (o con comodines SQL) → 404 y no borra nada", async () => {
    for (const t of ["%", "_", "nope"]) expect((await call("DELETE", `/vocab/progress?topic=${encodeURIComponent(t)}`)).status).toBe(404);
    expect(Object.keys((await call("GET", "/vocab/progress")).json)).toHaveLength(2);
  });

  it("[integration] reiniciar sin tema lo borra todo", async () => {
    await call("DELETE", "/vocab/progress");
    expect((await call("GET", "/vocab/progress")).json).toEqual({});
  });
});
