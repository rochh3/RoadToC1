import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-chan-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");
const channel = await import("./channel.ts");

const db = openDb(join(dir, "test.db"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("channel", () => {
  it("enqueue + takePending devuelve el evento con su payload", () => {
    const id = channel.enqueue(db, "ping", { a: 1 });

    const ev = channel.takePending(db);

    expect(ev).toEqual([{ id, kind: "ping", payload: { a: 1 } }]);
    expect(channel.eventState(db, id)?.delivered_at).not.toBeNull();
  });

  it("takePending no repite entregados y sin nada devuelve []", () => {
    channel.enqueue(db, "ping", {});
    channel.takePending(db);

    expect(channel.takePending(db)).toEqual([]);
  });

  it("ack de id inexistente o ya confirmado devuelve false", () => {
    const id = channel.enqueue(db, "ping", {});

    expect(channel.ack(db, id)).toBe(true);
    expect(channel.ack(db, id)).toBe(false);
    expect(channel.ack(db, 99999)).toBe(false);
  });

  it("negocio: status es desconectado sin latido y conectado con latido", () => {
    expect(channel.status(db)).toEqual({ connected: false, lastSeen: null });

    channel.heartbeat(db);

    expect(channel.status(db).connected).toBe(true);
  });
});
