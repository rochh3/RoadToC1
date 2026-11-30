import type { DB } from "./db.ts";
import type { ChannelStatus } from "@roadtoc1/shared";

/** Sin latido más reciente que esto, el canal se considera desconectado. */
export const HEARTBEAT_ALIVE_S = 10;

export type ChannelEventKind = "ping" | "import_requested" | "tutor_message" | "note_requested" | "drill_requested";

export interface ChannelEvent {
  id: number;
  kind: ChannelEventKind;
  payload: Record<string, unknown>;
}

/** Encola un evento para Claude Code (lo recoge el servidor MCP). */
export function enqueue(db: DB, kind: ChannelEventKind, payload: Record<string, unknown>): number {
  const r = db.prepare("INSERT INTO channel_events(kind, payload) VALUES (?, ?)").run(kind, JSON.stringify(payload));
  return Number(r.lastInsertRowid);
}

export function status(db: DB): ChannelStatus {
  const row = db.prepare("SELECT last_seen FROM channel_heartbeat WHERE id = 1").get() as { last_seen: string } | undefined;
  if (!row) return { connected: false, lastSeen: null };
  const age = (Date.now() - Date.parse(row.last_seen)) / 1000;
  return { connected: age <= HEARTBEAT_ALIVE_S, lastSeen: row.last_seen };
}

export function heartbeat(db: DB) {
  db.prepare(
    "INSERT INTO channel_heartbeat(id, last_seen, pid) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET last_seen = excluded.last_seen, pid = excluded.pid",
  ).run(new Date().toISOString(), process.pid);
}

/** Saca los eventos pendientes y los marca como entregados (de forma atómica). */
export function takePending(db: DB): ChannelEvent[] {
  db.exec("BEGIN IMMEDIATE");
  try {
    const rows = db
      .prepare("SELECT id, kind, payload FROM channel_events WHERE delivered_at IS NULL ORDER BY id LIMIT 20")
      .all() as { id: number; kind: ChannelEventKind; payload: string }[];
    const mark = db.prepare("UPDATE channel_events SET delivered_at = datetime('now') WHERE id = ?");
    for (const r of rows) mark.run(r.id);
    db.exec("COMMIT");
    return rows.map((r) => ({ id: r.id, kind: r.kind, payload: JSON.parse(r.payload) }));
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function ack(db: DB, id: number): boolean {
  const r = db.prepare("UPDATE channel_events SET acked_at = datetime('now') WHERE id = ? AND acked_at IS NULL").run(id);
  return r.changes > 0;
}

export function eventState(db: DB, id: number) {
  return db.prepare("SELECT id, kind, created_at, delivered_at, acked_at FROM channel_events WHERE id = ?").get(id) as
    | { id: number; kind: string; created_at: string; delivered_at: string | null; acked_at: string | null }
    | undefined;
}
