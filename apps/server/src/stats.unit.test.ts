import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-stats-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");
const { getStats } = await import("./stats.ts");
const { PART_IDS } = await import("@roadtoc1/shared");

let n = 0;
let db = openDb(join(dir, "s0.db"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
beforeEach(() => {
  db = openDb(join(dir, `s${++n}.db`));
});

let exSeq = 0;
function ex(part = "uoe-2", archived = false): number {
  const r = db
    .prepare("INSERT INTO exercises(part, number, title, content, archived_at) VALUES (?, ?, 't', '{}', ?)")
    .run(part, ++exSeq, archived ? "2024-01-01" : null);
  return Number(r.lastInsertRowid);
}
function att(exId: number, o: { daysAgo?: number | null; points?: number; max?: number; graded?: number; dur?: number } = {}): number {
  const ago = o.daysAgo === undefined ? 0 : o.daysAgo;
  const submitted = ago === null ? null : `datetime('now', '-${ago} days')`;
  const r = db
    .prepare(
      `INSERT INTO attempts(exercise_id, submitted_at, duration_s, points, max_points, graded)
       VALUES (?, ${submitted ?? "NULL"}, ?, ?, ?, ?)`,
    )
    .run(exId, o.dur ?? 60, o.points ?? 5, o.max ?? 10, o.graded ?? 1);
  return Number(r.lastInsertRowid);
}
function item(attId: number, number: number, correct: number, tags: string[] = []) {
  db.prepare("INSERT INTO attempt_items(attempt_id, number, given, correct, points, max_points, tags) VALUES (?,?,?,?,?,1,?)").run(
    attId, number, "x", correct, correct, JSON.stringify(tags),
  );
}

describe("getStats", () => {
  it("edge: BD vacía devuelve ceros, nulls y todas las partes", () => {
    const s = getStats(db);

    expect(s.totals).toEqual({ library: 0, attempts: 0, exercisesDone: 0, minutes: 0, avgScore: null, questions: 0, correct: 0, streak: 0 });
    expect(s.byPart.map((p) => p.part)).toEqual([...PART_IDS]);
    expect(s.byPart.every((p) => p.accuracy === null && p.attempts === 0 && p.library === 0)).toBe(true);
    expect(s.byTag).toEqual([]);
    expect(s.recent).toEqual([]);
    expect(s.missed).toEqual([]);
    expect(s.recentAccuracy).toEqual({});
  });

  it("valid: totales, media y precisión por parte de intentos corregidos", () => {
    const e1 = ex("uoe-2");
    const e2 = ex("uoe-2");
    ex("uoe-1");
    ex("uoe-1", true); // archivado: no cuenta en la biblioteca
    const a1 = att(e1, { points: 5, max: 10, dur: 90 });
    att(e2, { points: 10, max: 10, dur: 90 });
    item(a1, 1, 1);
    item(a1, 2, 0);

    const s = getStats(db);

    expect(s.totals.library).toBe(3);
    expect(s.totals.attempts).toBe(2);
    expect(s.totals.exercisesDone).toBe(2);
    expect(s.totals.minutes).toBe(3);
    expect(s.totals.avgScore).toBe(75);
    expect(s.totals.questions).toBe(2);
    expect(s.totals.correct).toBe(1);
    const p2 = s.byPart.find((p) => p.part === "uoe-2")!;
    expect(p2).toEqual({ part: "uoe-2", library: 2, attempts: 2, accuracy: 75 });
    expect(s.byPart.find((p) => p.part === "uoe-1")).toEqual({ part: "uoe-1", library: 1, attempts: 0, accuracy: null });
  });

  it("edge: intentos sin corregir o sin enviar no entran en la media ni en la precisión", () => {
    const e = ex("uoe-2");
    att(e, { points: 0, max: 10, graded: 0 });
    att(e, { daysAgo: null, points: 10, max: 10 });

    const s = getStats(db);

    expect(s.totals.attempts).toBe(1);
    expect(s.totals.avgScore).toBeNull();
    expect(s.byPart.find((p) => p.part === "uoe-2")!.accuracy).toBeNull();
    expect(s.recent).toHaveLength(1);
    expect(s.recent[0]!.graded).toBe(false);
  });

  it("negocio: byTag ordena de peor a mejor acierto y redondea el porcentaje", () => {
    const e = ex();
    const a = att(e);
    item(a, 1, 1, ["prepositions"]);
    item(a, 2, 0, ["prepositions", "auxiliaries"]);
    item(a, 3, 0, ["prepositions"]);
    item(a, 4, 1, ["auxiliaries"]);

    const s = getStats(db);

    expect(s.byTag).toEqual([
      { tag: "prepositions", total: 3, correct: 1, accuracy: 33 },
      { tag: "auxiliaries", total: 2, correct: 1, accuracy: 50 },
    ]);
  });

  it("negocio: missed agrupa fallos por pregunta, más repetidas primero, máximo 8", () => {
    const e = ex();
    const a1 = att(e);
    const a2 = att(e);
    item(a1, 1, 0);
    item(a2, 1, 0);
    item(a1, 2, 0);
    item(a1, 3, 1);
    for (let q = 10; q < 20; q++) item(a1, q, 0);

    const s = getStats(db);

    expect(s.missed).toHaveLength(8);
    expect(s.missed[0]).toMatchObject({ question: 1, misses: 2 });
    expect(s.missed.some((m) => m.question === 3)).toBe(false);
  });

  it("negocio: recent limita a 12 y recentAccuracy usa los 5 últimos corregidos por parte", () => {
    const e = ex();
    for (let i = 0; i < 14; i++) att(e, { daysAgo: i + 1, points: i < 5 ? 10 : 0, max: 10 });

    const s = getStats(db);

    expect(s.recent).toHaveLength(12);
    expect(s.recentAccuracy["uoe-2"]).toEqual({ accuracy: 100, attempts: 5 });
  });

  it.each([
    { name: "hoy y ayer y hace 3 días", days: [0, 1, 3], expected: 2 },
    { name: "solo ayer (hoy aún no)", days: [1], expected: 1 },
    { name: "hueco: último intento hace 2 días", days: [2, 3], expected: 0 },
    { name: "tres días seguidos hasta hoy", days: [0, 1, 2], expected: 3 },
  ])("negocio: racha cuando $name", ({ days, expected }) => {
    const e = ex();
    for (const d of days) att(e, { daysAgo: d });

    expect(getStats(db).totals.streak).toBe(expected);
  });

  it("edge: intento con puntos nulos no rompe y max_points 0 se ignora en la media", () => {
    const e = ex();
    db.prepare("INSERT INTO attempts(exercise_id, submitted_at, graded) VALUES (?, datetime('now'), 1)").run(e);

    const s = getStats(db);

    expect(s.totals.attempts).toBe(1);
    expect(s.totals.avgScore).toBeNull();
  });
});
