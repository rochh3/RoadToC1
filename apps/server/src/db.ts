import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(here, "../../..");
const MIGRATIONS = resolve(here, "../migrations");

/** Carpeta de datos (BD + PDF). Se puede cambiar con ROADTOC1_DATA (tests). */
export const DATA_DIR = process.env.ROADTOC1_DATA ? resolve(process.env.ROADTOC1_DATA) : join(ROOT, "data");
export const INBOX_DIR = join(DATA_DIR, "inbox");
export const PROCESSED_DIR = join(DATA_DIR, "processed");

export type DB = DatabaseSync;

/**
 * Abre la BD y aplica las migraciones pendientes. La abren DOS procesos (servidor web y servidor MCP que lanza
 * Claude Code), por eso WAL + busy_timeout.
 */
export function openDb(file = join(DATA_DIR, "app.db")): DB {
  for (const d of [DATA_DIR, INBOX_DIR, PROCESSED_DIR]) mkdirSync(d, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  migrate(db);
  return db;
}

function migrate(db: DB) {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')))");
  const done = new Set((db.prepare("SELECT name FROM schema_migrations").all() as { name: string }[]).map((r) => r.name));
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    db.exec("BEGIN IMMEDIATE");
    try {
      // Otro proceso pudo aplicarla mientras esperábamos el bloqueo.
      if (db.prepare("SELECT 1 FROM schema_migrations WHERE name = ?").get(f)) {
        db.exec("COMMIT");
        continue;
      }
      db.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
      db.prepare("INSERT INTO schema_migrations(name) VALUES (?)").run(f);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
}
