import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-seed-"));
process.env.ROADTOC1_DATA = dir;
vi.spyOn(console, "log").mockImplementation(() => {});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

const { openDb } = await import("./db.ts");

const count = () => {
  const db = openDb(join(dir, "app.db"));
  const n = (db.prepare("SELECT COUNT(*) AS n FROM exercises WHERE is_sample = 1").get() as { n: number }).n;
  db.close();
  return n;
};

describe("seed adversarial", () => {
  it("integration: importar seed inserta las 8 muestras en ROADTOC1_DATA", async () => {
    // Act
    await import("./seed.ts");

    // Assert
    expect(count()).toBe(8);
  });

  it("abuse: ejecutar el seed otra vez es idempotente", async () => {
    // Arrange
    vi.resetModules();

    // Act
    await import("./seed.ts");

    // Assert
    expect(count()).toBe(8);
  });

  it("seguridad: solo escribe dentro de ROADTOC1_DATA y las muestras uoe tienen respuestas", () => {
    // Arrange
    const db = openDb(join(dir, "app.db"));

    // Act
    const rows = db.prepare("SELECT part, content FROM exercises WHERE is_sample = 1 AND part LIKE 'uoe-%'").all() as {
      part: string;
      content: string;
    }[];
    db.close();

    // Assert
    expect(existsSync(join(dir, "app.db"))).toBe(true);
    expect(readdirSync(dir)).toContain("app.db");
    expect(rows).toHaveLength(4);
    for (const r of rows) {
      const items = JSON.parse(r.content).items as Record<string, unknown>[];
      expect(items.every((i) => i.answer || i.accepted || i.halves)).toBe(true);
    }
  });
});
