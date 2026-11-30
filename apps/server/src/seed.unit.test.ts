import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-seed-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");

afterAll(() => rmSync(dir, { recursive: true, force: true }));

const PARTS_ALL = ["reading-5", "reading-6", "reading-7", "reading-8", "uoe-1", "uoe-2", "uoe-3", "uoe-4"];

async function runSeed() {
  vi.resetModules();
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await import("./seed.ts");
  const lines = log.mock.calls.map((c) => String(c[0]));
  log.mockRestore();
  return lines;
}
const samples = () =>
  (openDb(join(dir, "app.db")).prepare("SELECT part FROM exercises WHERE is_sample = 1 ORDER BY part").all() as { part: string }[]).map((r) => r.part);

describe("seed", () => {
  it("valid: inserta una muestra por cada parte", async () => {
    const lines = await runSeed();
    expect(samples()).toEqual(PARTS_ALL);
    expect(lines).toHaveLength(8);
  });

  it("edge: ejecutarlo otra vez es idempotente", async () => {
    const lines = await runSeed();
    expect(samples()).toEqual(PARTS_ALL);
    expect(lines).toEqual(["Las muestras ya estaban; no se añade nada."]);
  });

  it("edge: si falta una parte solo se añade esa", async () => {
    const db = openDb(join(dir, "app.db"));
    db.prepare("DELETE FROM exercises WHERE part = 'uoe-3'").run();
    const lines = await runSeed();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("uoe-3");
    expect(samples()).toEqual(PARTS_ALL);
  });
});
