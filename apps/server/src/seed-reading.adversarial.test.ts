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

type Sample = (typeof READING_SAMPLES)[number] & Record<string, any>;
const samples = READING_SAMPLES as Sample[];

const allStrings = (v: unknown): string[] =>
  typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(allStrings) : [];

describe("seed-reading adversarial", () => {
  it("seguridad: ningún texto contiene HTML, script ni URLs", () => {
    // Arrange
    const strings = samples.flatMap(allStrings);

    // Act
    const bad = strings.filter((s) => /<[a-z!/][^>]*>|javascript:|https?:\/\/|on\w+=/i.test(s));

    // Assert
    expect(bad).toEqual([]);
  });

  it.each(samples.map((s) => [s.part, s]))("integration: %s pasa el esquema y se guarda", (_p, s) => {
    // Arrange
    const db = openDb(join(dir, `${s.part}.db`));

    // Act
    const ex = createExercise(db, s, { sample: true });

    // Assert
    expect(ex.part).toBe(s.part);
    expect(ex.content.items.length).toBe(s.items.length);
  });

  it("negocio: cada respuesta es una letra existente y las claves son únicas", () => {
    for (const s of samples) {
      const keys: string[] = (s.sections ?? s.paragraphs ?? []).map((x: { key: string }) => x.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const it of s.items) {
        const pool = keys.length ? keys : Object.keys((it as { options?: object }).options ?? {});
        expect(pool).toContain(it.answer);
      }
    }
  });

  it("edge: números únicos y cada marcador [[N]] de reading-7 tiene su item", () => {
    // Arrange
    const r7 = samples.find((s) => s.part === "reading-7")!;
    const markers = [...(r7.text ?? "").matchAll(/\[\[(\d+)\]\]/g)].map((m) => Number(m[1]));

    // Act
    const numbers = r7.items.map((i: { number: number }) => i.number);

    // Assert
    expect(markers.sort()).toEqual([...numbers].sort());
    for (const s of samples) {
      const n = s.items.map((i: { number: number }) => i.number);
      expect(new Set(n).size).toBe(n.length);
    }
  });
});
