import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-drills-"));
process.env.ROADTOC1_DATA = dir;
process.env.ROADTOC1_VAULT = join(dir, "English");

const { openDb } = await import("./db.ts");
const { createApp } = await import("./app.ts");
const drills = await import("./drills.ts");
const channel = await import("./channel.ts");
const { ensureVault } = await import("./vault.ts");

const db = openDb(join(dir, "test.db"));
const app = createApp(db);
ensureVault();
const H = { Host: "127.0.0.1", "Content-Type": "application/json" };
const call = async (method: string, path: string, body?: unknown) => {
  const r = await app.request(`/api${path}`, { method, headers: H, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: (await r.json()) as any };
};

afterAll(() => rmSync(dir, { recursive: true, force: true }));

const cloze = (title: string, tags: string[][]) => ({
  part: "uoe-2",
  title,
  text: "The man [[1]] lives next door is a doctor. She left early, [[2]] annoyed everyone. I have lived here [[3]] 2019.",
  items: [
    { number: 1, accepted: ["who", "that"], tags: tags[0], explanation: "Persona → who/that." },
    { number: 2, accepted: ["which"], tags: tags[1] },
    { number: 3, accepted: ["since"], tags: tags[2] },
  ],
});

async function doExercise(content: unknown, responses: Record<string, string>) {
  const ex = (await call("POST", "/exercises", content)).json as { id: number };
  const a = (await call("POST", `/exercises/${ex.id}/attempts`, {})).json as { id: number };
  await call("POST", `/attempts/${a.id}/submit`, { responses });
  return ex.id;
}

describe("repasos", () => {
  it("[edge] sin fallos no hay repaso", async () => {
    expect((await call("POST", "/drills", {})).status).toBe(409);
  });

  it("[unit] saca la frase del hueco", () => {
    expect(drills.sentenceAround("One. The man [[1]] lives next door [[2]] here. Two.", 1)).toBe("The man ___ lives next door … here.");
  });

  let exA: number;
  it("[integration] junta tus fallos (tema más flojo primero) y preguntas nuevas del mismo tema", async () => {
    exA = await doExercise(cloze("A", [["relative-pronouns"], ["relative-pronouns"], ["prepositions"]]), { "1": "which", "2": "that", "3": "for" });
    await doExercise(cloze("B", [["relative-pronouns"], ["verb-tenses"], ["verb-tenses"]]), { "1": "who", "2": "which", "3": "since" }); // todo bien
    await call("POST", "/exercises", cloze("C", [["relative-pronouns"], ["modals"], ["modals"]])); // nunca hecho

    const { json: home } = await call("GET", "/drills");
    expect(home.weak[0]).toMatchObject({ tag: "relative-pronouns", open: 2 });

    const r = await call("POST", "/drills", {});
    expect(r.status).toBe(201);
    const d = r.json;
    const origins = d.questions.map((q: any) => q.origin);
    expect(origins.slice(0, 2)).toEqual(["mistake", "mistake"]); // relativos primero
    expect(origins).toContain("similar");
    const first = d.questions[0];
    expect(first.prompt).toMatch(/___/);
    expect(first.answer).toBeUndefined();
    // La clave no sale antes de contestar.
    expect(JSON.stringify(d)).not.toMatch(/accepted|explanation/);
  });

  it("[business] acertar en el repaso cierra el fallo; fallar lo deja abierto", async () => {
    const d = (await call("POST", "/drills", { tag: "relative-pronouns" })).json;
    const idx = d.questions.findIndex((q: any) => q.origin === "mistake" && q.prompt.startsWith("The man"));
    const ok = (await call("POST", `/drills/${d.id}/answers/${idx}`, { given: "who" })).json;
    expect(ok.answer).toMatchObject({ given: "who", result: { correct: true }, explanation: "Persona → who/that." });
    // Contestar otra vez no cambia nada.
    expect((await call("POST", `/drills/${d.id}/answers/${idx}`, { given: "xxx" })).json.answer.given).toBe("who");

    const other = d.questions.findIndex((q: any) => q.origin === "mistake" && q.prompt.startsWith("She left"));
    await call("POST", `/drills/${d.id}/answers/${other}`, { given: "that" });

    const { json } = await call("GET", "/drills");
    expect(json.weak.find((w: any) => w.tag === "relative-pronouns").open).toBe(1);
    expect((await call("POST", `/drills/${d.id}/answers/99`, { given: "a" })).status).toBe(404);
    expect((await call("POST", `/drills/${d.id}/answers/${idx}`, { given: 5 })).status).toBe(400);
  });

  it("[integration] repaso nuevo escrito por Claude: aviso por el canal, validación y listo", async () => {
    const r = await call("POST", "/drills", { kind: "generated", tags: ["relative-pronouns"] });
    expect(r.json.status).toBe("processing");
    expect((await call("POST", "/drills", { kind: "generated", tags: ["modals"] })).status).toBe(409);
    expect(channel.takePending(db).find((e) => e.kind === "drill_requested")?.payload).toEqual({ drill_id: r.json.id });

    const brief = drills.drillBrief(db, r.json.id);
    expect(brief.student_mistakes[0]).toMatchObject({ your_answer: "that", correct: ["which"] });
    expect(brief.student_notes[0]).toMatchObject({ tag: "relative-pronouns" });

    const good = {
      part: "uoe-2",
      prompt: "The candidate, ___ experience was impressive, got the job.",
      item: { number: 1, accepted: ["whose"], tags: ["relative-pronouns"], explanation: "Posesión → whose." },
    };
    expect(drills.submitDrill(db, r.json.id, [good]).ok).toBe(false); // demasiado pocas
    const bad = drills.submitDrill(db, r.json.id, [...Array(5).fill(good), { ...good, prompt: "No gap here at all." }]);
    expect(bad.ok).toBe(false);
    expect(drills.submitDrill(db, r.json.id, Array(6).fill(good))).toEqual({ ok: true, count: 6 });
    const d = (await call("GET", `/drills/${r.json.id}`)).json;
    expect(d).toMatchObject({ status: "ready", total: 6 });
    expect(d.questions[0].origin).toBe("new");
    expect((await call("POST", `/drills/${d.id}/answers/0`, { given: "Whose" })).json.answer.result.correct).toBe(true);
  });

  it("[edge] un tema desconocido o sin fallos se rechaza", async () => {
    expect((await call("POST", "/drills", { tag: "nope" })).status).toBe(400);
    expect((await call("POST", "/drills", { tag: "passive" })).status).toBe(409);
    expect((await call("POST", "/drills", { kind: "generated", tags: [] })).status).toBe(400);
    expect(exA).toBeGreaterThan(0);
  });
});
