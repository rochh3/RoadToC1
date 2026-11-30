import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PART_MAX_MARKS, SECTIONS } from "@roadtoc1/shared";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-mocks-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");
const repo = await import("./repo.ts");
const mocks = await import("./mocks.ts");
const { Conflict, NotFound } = repo;

const db = openDb(join(dir, "test.db"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const part2 = {
  part: "uoe-2",
  title: "Test text",
  text: "Some words [[9]] and more words [[10]] to reach the minimum length of the text field.",
  items: [
    { number: 9, accepted: ["which"], tags: ["relative-pronouns"] },
    { number: 10, accepted: ["although"] },
  ],
};
const reset = () => {
  db.exec("DELETE FROM attempts; DELETE FROM mocks;");
};
const start = () => mocks.createMock(db, { parts: ["uoe-2"] });

describe("mocks", () => {
  beforeEach(reset);
  it("error: createMock sin partes válidas, sin ejercicios o con otro abierto lanza Conflict", () => {
    expect(() => mocks.createMock(db, { parts: ["nope", 3] })).toThrow(/at least one part/);
    expect(() => start()).toThrow(/no exercises with an answer key/);
    repo.createExercise(db, part2);
    const m = start();
    expect(() => start()).toThrow(new Conflict(`mock ${m.id} is still in progress`));
    reset();
  });

  it("valid: createMock elige ejercicio por parte, crea intentos y availability los cuenta", () => {
    const ex = repo.createExercise(db, part2);
    const m = start();
    expect(m.parts).toEqual(["uoe-2"]);
    expect(m.sections).toHaveLength(1);
    expect(db.prepare("SELECT part FROM exercises WHERE id = ?").get(m.sections[0]!.exerciseId)).toEqual({ part: ex.part });
    expect(m.sections[0]!.attempt.id).toBe(m.sections[0]!.attemptId);
    expect(mocks.availability(db)["uoe-2"]).toBeGreaterThanOrEqual(1);
    expect(mocks.availability(db)["reading-5"]).toBe(0);
    expect(mocks.listMocks(db).map((x) => x.id)).toContain(m.id);
    reset();
  });

  it("negocio: sectionRaw normaliza por parte y devuelve null sin resultados", () => {
    expect(mocks.sectionRaw([], "useOfEnglish")).toBeNull();
    expect(mocks.sectionRaw([{ part: "uoe-2", points: 0, maxPoints: 0 }], "useOfEnglish")).toBeNull();
    expect(mocks.sectionRaw([{ part: "uoe-2", points: 3, maxPoints: 3 }], "reading")).toBeNull();
    expect(mocks.sectionRaw([{ part: "uoe-2", points: 4, maxPoints: 4 }], "useOfEnglish")).toBe(SECTIONS.useOfEnglish.max);
    expect(mocks.sectionRaw([{ part: "uoe-2", points: 1, maxPoints: 2 }], "useOfEnglish")).toBe(
      Math.round(0.5 * SECTIONS.useOfEnglish.max * 10) / 10,
    );
    expect(PART_MAX_MARKS["uoe-2"]).toBeGreaterThan(0);
  });

  it("negocio: submitMock corrige intentos, acota la duración y no se entrega dos veces", () => {
    repo.createExercise(db, part2);
    const m = start();
    const attId = m.sections[0]!.attemptId;
    const done = mocks.submitMock(db, m.id, { responses: { [attId]: { "9": "which", "10": "although" } }, durationS: 10 ** 9 });
    expect(done.uoeRaw).toBe(SECTIONS.useOfEnglish.max);
    expect(done.uoeScale).not.toBeNull();
    expect(done.readingRaw).toBeNull();
    expect(done.readingScale).toBeNull();
    expect(done.durationS).toBe(done.timeLimitS + 120);
    expect(() => mocks.submitMock(db, m.id, {})).toThrow(/already submitted/);
    expect(() => mocks.abandonMock(db, m.id)).toThrow(/already submitted/);
    reset();
  });

  it("edge: submitMock con duración negativa o sin respuestas entrega con 0 puntos", () => {
    repo.createExercise(db, part2);
    const m = start();
    const done = mocks.submitMock(db, m.id, { responses: "x", durationS: -50 });
    expect(done.durationS).toBe(0);
    expect(done.uoeRaw).toBe(0);
    reset();
  });

  it("error: setManualScores rechaza fuera de rango, acepta null/vacío y mock inexistente da NotFound", () => {
    repo.createExercise(db, part2);
    const m = start();
    expect(() => mocks.setManualScores(db, m.id, { writing: SECTIONS.writing.max + 1 })).toThrow(/writing must be between/);
    expect(() => mocks.setManualScores(db, m.id, { listening: -1 })).toThrow(/listening must be between/);
    expect(() => mocks.setManualScores(db, m.id, { speaking: "abc" })).toThrow(/speaking must be between/);
    const ok = mocks.setManualScores(db, m.id, { writing: "5", listening: "", speaking: null });
    expect([ok.writingRaw, ok.listeningRaw, ok.speakingRaw]).toEqual([5, null, null]);
    expect(() => mocks.setManualScores(db, 99999, {})).toThrow(NotFound);
    expect(() => mocks.getMock(db, 99999)).toThrow(NotFound);
    reset();
  });

  it("edge: abandonMock borra el simulacro y sus intentos", () => {
    repo.createExercise(db, part2);
    const m = start();
    mocks.abandonMock(db, m.id);
    expect(mocks.listMocks(db)).toEqual([]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM attempts WHERE mock_id = ?").get(m.id)).toEqual({ n: 0 });
    expect(() => mocks.abandonMock(db, m.id)).toThrow(NotFound);
  });
});
