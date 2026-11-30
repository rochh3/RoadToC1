import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-seedr-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");
const { createExercise } = await import("./repo.ts");
const { READING_SAMPLES } = await import("./seed-reading.ts");

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("READING_SAMPLES", () => {
  it("valid: cada muestra pasa la validación de createExercise como muestra", () => {
    const db = openDb(join(dir, "t.db"));
    for (const s of READING_SAMPLES) {
      const ex = createExercise(db, s, { sample: true });
      expect(ex.part).toBe(s.part);
      expect(ex.title).toBe(s.title);
    }
  });

  it("valid: son reading-5..8 en orden con los números de pregunta esperados", () => {
    expect(READING_SAMPLES.map((s) => s.part)).toEqual(["reading-5", "reading-6", "reading-7", "reading-8"]);
    expect(READING_SAMPLES.map((s) => s.items.map((i) => i.number))).toEqual([
      [31, 32, 33],
      [37, 38, 39, 40],
      [41, 42, 43],
      [47, 48, 49, 50, 51, 52],
    ]);
  });

  it("edge: cada clave de respuesta es una letra existente en opciones, secciones o párrafos", () => {
    for (const s of READING_SAMPLES) {
      const letters =
        "paragraphs" in s ? s.paragraphs!.map((p) => p.key) : "sections" in s ? s.sections!.map((p) => p.key) : ["A", "B", "C", "D"];
      for (const it of s.items) {
        if ("options" in it) expect(Object.keys(it.options as object)).toContain(it.answer);
        else expect(letters).toContain(it.answer);
      }
    }
  });

  it("negocio: los huecos [[41]]..[[43]] del texto de reading-7 coinciden con los ítems", () => {
    const r7 = READING_SAMPLES.find((s) => s.part === "reading-7")!;
    const gaps = [...(r7 as { text: string }).text.matchAll(/\[\[(\d+)\]\]/g)].map((m) => Number(m[1]));
    expect(gaps).toEqual(r7.items.map((i) => i.number));
  });
});
