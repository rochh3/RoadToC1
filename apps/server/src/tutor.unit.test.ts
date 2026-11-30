import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-tutor-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");
const repo = await import("./repo.ts");
const tutor = await import("./tutor.ts");
const { Conflict, NotFound } = repo;

const db = openDb(join(dir, "test.db"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const part2 = {
  part: "uoe-2",
  title: "Test text",
  text: "Some words [[9]] and more words [[10]] to reach the minimum length of the text field.",
  items: [
    { number: 9, accepted: ["which"], tags: ["relative-pronouns"], explanation: "SECRET-EXPLANATION" },
    { number: 10, accepted: ["although"] },
  ],
};

let exId: number;
let other: number;
beforeAll(() => {
  exId = repo.createExercise(db, part2).id;
  other = repo.createExercise(db, part2).id;
});

const answerAll = (ex: number) => {
  const m = tutor.ask(db, ex, { text: "q" });
  tutor.reply(db, m.reply, "a");
};

describe("tutor", () => {
  it("valid: ask guarda pregunta y respuesta pendiente y listChat las devuelve", () => {
    const { user, reply } = tutor.ask(db, exId, { text: "  Why which?  " });
    const chat = tutor.listChat(db, exId);
    expect(chat.map((m) => [m.id, m.role, m.content, m.status])).toEqual([
      [user, "user", "Why which?", "done"],
      [reply, "assistant", "", "pending"],
    ]);
    tutor.reply(db, reply, "  hint  ");
    expect(tutor.listChat(db, exId)[1]).toMatchObject({ content: "hint", status: "done" });
  });

  it.each([[undefined], [""], ["   "], [42], [{}]])("error: pregunta vacía o no string (%j) lanza Conflict", (text) => {
    expect(() => tutor.ask(db, exId, { text })).toThrow(Conflict);
  });

  it("error: ejercicio inexistente lanza NotFound", () => {
    expect(() => tutor.ask(db, 99999, { text: "hi" })).toThrow(NotFound);
  });

  it("error: no deja preguntar con una respuesta pendiente ni con intento de otro ejercicio", () => {
    const m = tutor.ask(db, other, { text: "first" });
    expect(() => tutor.ask(db, other, { text: "second" })).toThrow(/still answering/);
    tutor.reply(db, m.reply, "done");
    const att = repo.openAttempt(db, exId);
    expect(() => tutor.ask(db, other, { text: "x", attemptId: att.id })).toThrow(/attempt mismatch/);
  });

  it("edge: la pregunta se trunca a 2000 caracteres", () => {
    const ex = repo.createExercise(db, part2).id;
    tutor.ask(db, ex, { text: "ñ".repeat(2500) });
    expect(tutor.listChat(db, ex)[0]!.content).toHaveLength(2000);
  });

  it("seguridad: antes de entregar el contexto no incluye respuestas ni explicaciones", () => {
    const ex = repo.createExercise(db, part2).id;
    const att = repo.openAttempt(db, ex);
    const { reply } = tutor.ask(db, ex, { text: "help with 9", attemptId: att.id, focus: 9 });
    const ctx = tutor.tutorContext(db, reply);
    const json = JSON.stringify(ctx);
    expect(ctx.mode).toMatch(/^PRACTICE/);
    expect(ctx.results).toBeUndefined();
    expect(json).not.toContain("which");
    expect(json).not.toContain("although");
    expect(json).not.toContain("SECRET-EXPLANATION");
    expect(ctx.question).toBe("help with 9");
    expect(ctx.focus_question).toBe(9);
  });

  it("negocio: tras entregar el contexto pasa a REVIEW con respuestas y resultados", () => {
    const ex = repo.createExercise(db, part2).id;
    const att = repo.openAttempt(db, ex);
    repo.submitAttempt(db, att.id, { responses: { "9": "which", "10": "wrong" } });
    const { reply } = tutor.ask(db, ex, { text: "why?", attemptId: att.id });
    const ctx = tutor.tutorContext(db, reply);
    expect(ctx.mode).toMatch(/^REVIEW/);
    expect(JSON.stringify(ctx.exercise.content)).toContain("which");
    expect(ctx.results?.map((r) => [r.number, r.correct])).toEqual([[9, true], [10, false]]);
  });

  it("error: reply a mensaje inexistente, ya contestado o vacío falla", () => {
    expect(() => tutor.reply(db, 99999, "x")).toThrow(NotFound);
    expect(() => tutor.tutorContext(db, 99999)).toThrow(NotFound);
    const ex = repo.createExercise(db, part2).id;
    const m = tutor.ask(db, ex, { text: "q" });
    expect(() => tutor.reply(db, m.reply, "   ")).toThrow(/empty reply/);
    tutor.reply(db, m.reply, "ok");
    expect(() => tutor.reply(db, m.reply, "again")).toThrow(/already answered/);
  });

  it("edge: listChat marca como error una pendiente antigua y clearChat conserva las pendientes", () => {
    const ex = repo.createExercise(db, part2).id;
    answerAll(ex);
    const { reply } = tutor.ask(db, ex, { text: "late" });
    db.prepare("UPDATE chat_messages SET created_at = datetime('now', '-30 minutes') WHERE id = ?").run(reply);
    expect(tutor.listChat(db, ex).at(-1)).toMatchObject({ status: "error" });

    const { reply: r2 } = tutor.ask(db, ex, { text: "fresh" });
    tutor.clearChat(db, ex);
    expect(tutor.listChat(db, ex).map((m) => m.id)).toEqual([r2]);
  });
});
