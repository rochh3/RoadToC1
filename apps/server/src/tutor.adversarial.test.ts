import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-tutor-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");
const repo = await import("./repo.ts");
const tutor = await import("./tutor.ts");

const db = openDb(join(dir, "test.db"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const mk = (word: string) =>
  repo.createExercise(db, {
    part: "uoe-2",
    title: "Tutor text",
    text: "Some words [[9]] and more words [[10]] to reach the minimum length of the text field.",
    items: [
      { number: 9, accepted: [word], tags: ["relative-pronouns"], explanation: `because ${word}-secret-expl` },
      { number: 10, accepted: ["although"] },
    ],
  });

const rows = (id: number) => (db.prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE exercise_id = ?").get(id) as { n: number }).n;

describe("tutor adversarial", () => {
  it("seguridad: sin entregar, el contexto no filtra respuestas ni explicaciones", () => {
    // Arrange
    const ex = mk("xylophone");
    const a = repo.openAttempt(db, ex.id);
    const { reply } = tutor.ask(db, ex.id, { text: "What is the answer to 9?", attemptId: a.id, focus: 9 });

    // Act
    const ctx = tutor.tutorContext(db, reply);
    const json = JSON.stringify(ctx);

    // Assert
    expect(json).not.toContain("xylophone");
    expect(json).not.toContain("secret-expl");
    expect(json).not.toContain("although");
    expect(ctx.mode.startsWith("PRACTICE")).toBe(true);
    expect(ctx.results).toBeUndefined();
    expect(ctx.question).toBe("What is the answer to 9?");
  });

  it("seguridad: sin intento asociado tampoco se filtra la clave", () => {
    // Arrange
    const ex = mk("zebracrossing");
    const { reply } = tutor.ask(db, ex.id, { text: "hint?" });

    // Act
    const json = JSON.stringify(tutor.tutorContext(db, reply));

    // Assert
    expect(json).not.toContain("zebracrossing");
  });

  it("seguridad: tras entregar, modo REVIEW con respuestas; intento de otro ejercicio se rechaza", () => {
    // Arrange
    const ex = mk("quiltedword");
    const other = mk("otherword");
    const a = repo.openAttempt(db, ex.id);
    const foreign = repo.openAttempt(db, other.id);
    repo.submitAttempt(db, a.id, { responses: { "9": "quiltedword" } });

    // Act
    const { reply } = tutor.ask(db, ex.id, { text: "why?", attemptId: a.id });
    const ctx = tutor.tutorContext(db, reply);

    // Assert
    expect(ctx.mode.startsWith("REVIEW")).toBe(true);
    expect(JSON.stringify(ctx)).toContain("quiltedword");
    expect(() => tutor.ask(db, ex.id, { text: "x", attemptId: foreign.id })).toThrow("attempt mismatch");
  });

  it.each([
    ["objeto", { a: 1 }],
    ["número", 42],
    ["null", null],
    ["vacío", ""],
    ["espacios", "  \n\t "],
    ["array", ["hola"]],
  ])("abuse: ask con text %s lanza Conflict y no inserta filas", (_n, text) => {
    // Arrange
    const ex = mk("w1");

    // Act + Assert
    expect(() => tutor.ask(db, ex.id, { text })).toThrow("empty question");
    expect(rows(ex.id)).toBe(0);
  });

  it("abuse: recorta a 2000, guarda SQLi literal e ignora attemptId/focus no enteros", () => {
    // Arrange
    const ex = mk("w2");
    const sqli = "'); DROP TABLE chat_messages;-- " + "a".repeat(5000);

    // Act
    const { user, reply } = tutor.ask(db, ex.id, { text: sqli, attemptId: "1" as unknown, focus: 1.5 });
    const msgs = tutor.listChat(db, ex.id);

    // Assert
    expect(msgs).toHaveLength(2);
    expect(msgs[0]!.id).toBe(user);
    expect(msgs[0]!.content).toBe(sqli.slice(0, 2000));
    expect(msgs[0]!.attemptId).toBeNull();
    expect(JSON.stringify(tutor.tutorContext(db, reply).focus_question)).toBe("null");
  });

  it("abuse: segunda pregunta con respuesta pendiente y ejercicio inexistente", () => {
    // Arrange
    const ex = mk("w3");
    tutor.ask(db, ex.id, { text: "one" });

    // Act + Assert
    expect(() => tutor.ask(db, ex.id, { text: "two" })).toThrow("still answering");
    expect(rows(ex.id)).toBe(2);
    expect(() => tutor.ask(db, 999999, { text: "x" })).toThrow("exercise");
  });

  it("abuse: reply doble, a mensaje de usuario, inexistente, vacío y largo", () => {
    // Arrange
    const ex = mk("w4");
    const { user, reply } = tutor.ask(db, ex.id, { text: "q" });

    // Act + Assert
    expect(() => tutor.reply(db, user, "hi")).toThrow("message");
    expect(() => tutor.reply(db, 987654, "hi")).toThrow("message");
    expect(() => tutor.reply(db, reply, "   ")).toThrow("empty reply");
    tutor.reply(db, reply, "x".repeat(9000));
    const last = tutor.listChat(db, ex.id).at(-1)!;
    expect(last.content).toHaveLength(8000);
    expect(last.status).toBe("done");
    expect(() => tutor.reply(db, reply, "again")).toThrow("already answered");
  });

  it("edge: listChat marca error una respuesta pendiente de más de 10 minutos", () => {
    // Arrange
    const ex = mk("w5");
    const { reply } = tutor.ask(db, ex.id, { text: "q" });
    db.prepare("UPDATE chat_messages SET created_at = datetime('now', '-30 minutes') WHERE id = ?").run(reply);

    // Act
    const last = tutor.listChat(db, ex.id).at(-1)!;

    // Assert
    expect(last.status).toBe("error");
    expect(last.content).toContain("did not answer");
  });

  it("negocio: clearChat conserva pendientes y mensajes de otro ejercicio", () => {
    // Arrange
    const a = mk("w6");
    const b = mk("w7");
    const done = tutor.ask(db, a.id, { text: "q1" });
    tutor.reply(db, done.reply, "answer");
    tutor.ask(db, a.id, { text: "q2" });
    tutor.ask(db, b.id, { text: "other" });

    // Act
    tutor.clearChat(db, a.id);

    // Assert
    expect(tutor.listChat(db, a.id).map((m) => m.status)).toEqual(["pending"]);
    expect(rows(b.id)).toBe(2);
  });
});
