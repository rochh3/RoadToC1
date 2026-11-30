import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-repo-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");
const repo = await import("./repo.ts");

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

describe("repo", () => {
  it("numera por parte y getExercise devuelve el ejercicio", () => {
    const a = repo.createExercise(db, part2);
    const b = repo.createExercise(db, part2);

    expect(b.number).toBe(a.number + 1);
    expect(repo.getExercise(db, a.id).title).toBe("Test text");
  });

  it("rechaza contenido inválido y ejercicio inexistente", () => {
    expect(() => repo.createExercise(db, { ...part2, items: [{ number: 9 }] })).toThrow();
    expect(() => repo.getExercise(db, 99999)).toThrow(repo.NotFound);
  });

  it("neighbours devuelve null en los extremos", () => {
    const first = repo.createExercise(db, part2);
    const last = repo.createExercise(db, part2);

    expect(repo.neighbours(db, last).next).toBeNull();
    expect(repo.neighbours(db, last).prev).not.toBeNull();
    expect(repo.neighbours(db, first).next).toBe(last.id);
  });

  it("negocio: openAttempt retoma el abierto y fresh crea uno nuevo", () => {
    const ex = repo.createExercise(db, part2);
    const a = repo.openAttempt(db, ex.id);

    const again = repo.openAttempt(db, ex.id);
    repo.saveProgress(db, a.id, { responses: { "9": "whi" } });
    const fresh = repo.openAttempt(db, ex.id, true);

    expect(again.id).toBe(a.id);
    expect(fresh.responses).toEqual({});
  });

  it("negocio: submitAttempt corrige y una segunda entrega lanza Conflict", () => {
    const ex = repo.createExercise(db, part2);
    const a = repo.openAttempt(db, ex.id);

    const done = repo.submitAttempt(db, a.id, { responses: { "9": "which", "10": "wrong" }, durationS: 30 });

    expect(done.submittedAt).not.toBeNull();
    expect(done.result?.points).toBe(1);
    expect(() => repo.submitAttempt(db, a.id, { responses: {} })).toThrow(repo.Conflict);
  });

  it("abuso: saveProgress tras entregar con responses falla y durationS se limita a 6h", () => {
    const ex = repo.createExercise(db, part2);
    const open = repo.openAttempt(db, ex.id);
    repo.saveProgress(db, open.id, { responses: { "9": "x" }, durationS: 999999 });
    const capped = repo.getAttempt(db, open.id).durationS;
    repo.submitAttempt(db, open.id, { responses: { "9": "x" } });

    expect(capped).toBe(6 * 3600);
    expect(() => repo.saveProgress(db, open.id, { responses: { "9": "y" } })).toThrow(repo.Conflict);
  });
});
