import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-adv-builtin-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");
const { BUILTINS } = await import("./notes-builtin.ts");
const notes = await import("./notes.ts");
const { GENRES } = await import("@roadtoc1/shared");

const db = openDb(join(dir, "test.db"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const count = () => (db.prepare("SELECT COUNT(*) AS n FROM notes").get() as { n: number }).n;

describe("notes-builtin adversarial", () => {
  it("seguridad: ningún built-in contiene HTML activo, javascript: ni NUL", () => {
    for (const b of BUILTINS) {
      expect(b.body, b.key).not.toMatch(/<\s*\/?\s*(script|iframe|img|object|embed|style|svg|a)\b/i);
      expect(b.body, b.key).not.toMatch(/javascript:|\bon\w+\s*=/i);
      expect(b.body.includes("\u0000"), b.key).toBe(false);
      expect(b.title, b.key).not.toMatch(/[<>]/);
    }
  });

  it("abuse: claves únicas, géneros válidos y tamaño dentro del límite de 200000", () => {
    const keys = BUILTINS.map((b) => b.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const b of BUILTINS) {
      expect(b.body.length, b.key).toBeGreaterThan(0);
      expect(b.body.length, b.key).toBeLessThanOrEqual(200_000);
      expect(b.title.length, b.key).toBeLessThanOrEqual(120);
      if (b.kind === "writing-template") expect(GENRES as readonly string[], b.key).toContain(b.genre);
      else expect(b.genre, b.key).toBeNull();
    }
  });

  it("edge: los huecos [..] de las plantillas están equilibrados, sin anidar ni saltos de línea", () => {
    for (const b of BUILTINS.filter((x) => x.kind === "writing-template")) {
      let depth = 0;
      for (const ch of b.body) {
        if (ch === "[") depth++;
        if (ch === "]") depth--;
        expect(depth, `${b.key} anidado o cerrado de más`).toBeGreaterThanOrEqual(0);
        expect(depth, `${b.key} anidado`).toBeLessThanOrEqual(1);
      }
      expect(depth, `${b.key} sin cerrar`).toBe(0);
      expect(b.body, b.key).not.toMatch(/\[[^\]\n]*\n/);
    }
  });

  it("seguridad: ensureBuiltins repetido es idempotente y restaura un built-in manipulado en la BD", () => {
    notes.ensureBuiltins(db);
    notes.ensureBuiltins(db);
    expect(count()).toBe(BUILTINS.length);
    const target = BUILTINS[1]!;
    db.prepare("UPDATE notes SET body = 'tampered', title = 'x' WHERE builtin_key = ?").run(target.key);
    notes.ensureBuiltins(db);
    expect(count()).toBe(BUILTINS.length);
    expect(db.prepare("SELECT body, title FROM notes WHERE builtin_key = ?").get(target.key)).toEqual({ body: target.body, title: target.title });
  });

  it("seguridad: una nota de usuario con el mismo título que un built-in no se pisa al sincronizar", () => {
    const b = BUILTINS[0]!;
    const own = notes.createNote(db, { kind: "note", title: b.title, body: "my own words" });
    notes.ensureBuiltins(db);
    const got = notes.getNote(db, own.id);
    expect(got).toMatchObject({ builtin: false, body: "my own words", title: b.title });
    expect(count()).toBe(BUILTINS.length + 1);
  });
});
