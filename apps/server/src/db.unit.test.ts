import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-db-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("openDb", () => {
  it("crea la BD y aplica las migraciones", () => {
    const db = openDb(join(dir, "a.db"));

    const t = db.prepare("SELECT name FROM sqlite_master WHERE name = 'notes'").get();
    const n = (db.prepare("SELECT COUNT(*) AS c FROM schema_migrations").get() as { c: number }).c;

    expect(t).toEqual({ name: "notes" });
    expect(n).toBeGreaterThan(0);
    db.close();
  });

  it("reabrir es idempotente: no duplica migraciones", () => {
    const f = join(dir, "b.db");
    const first = openDb(f);
    const before = (first.prepare("SELECT COUNT(*) AS c FROM schema_migrations").get() as { c: number }).c;
    first.close();

    const second = openDb(f);
    const after = (second.prepare("SELECT COUNT(*) AS c FROM schema_migrations").get() as { c: number }).c;

    expect(after).toBe(before);
    second.close();
  });

  it("activa foreign_keys y WAL", () => {
    const db = openDb(join(dir, "c.db"));

    const fk = db.prepare("PRAGMA foreign_keys").get() as { foreign_keys: number };
    const jm = db.prepare("PRAGMA journal_mode").get() as { journal_mode: string };

    expect(fk.foreign_keys).toBe(1);
    expect(jm.journal_mode).toBe("wal");
    db.close();
  });
});
