import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-test-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");
const { createApp } = await import("./app.ts");

const db = openDb(join(dir, "test.db"));
const app = createApp(db);
const H = { Host: "127.0.0.1", "Content-Type": "application/json" };
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = H) =>
  app.request(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });

const part2 = {
  part: "uoe-2",
  title: "Test text",
  text: "Some words [[9]] and more words [[10]] to reach the minimum length of the text field.",
  items: [
    { number: 9, accepted: ["which"], tags: ["relative-pronouns"] },
    { number: 10, accepted: ["although"] },
  ],
};

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("API", () => {
  let exId: number;

  beforeAll(async () => {
    const r = await call("POST", "/exercises", part2);
    expect(r.status).toBe(201);
    exId = ((await r.json()) as { id: number }).id;
  });

  it("rechaza Host no local (DNS rebinding)", async () => {
    const r = await call("GET", "/health", undefined, { Host: "evil.example" });
    expect(r.status).toBe(403);
  });

  it("numera los ejercicios por parte", async () => {
    const r = await call("POST", "/exercises", part2);
    expect(((await r.json()) as { number: number }).number).toBe(2);
  });

  it("rechaza ejercicios inválidos con 400", async () => {
    const r = await call("POST", "/exercises", { ...part2, items: [{ number: 9 }] });
    expect(r.status).toBe(400);
  });

  it("intento completo: guardar, retomar, entregar y no volver a entregar", async () => {
    const a = (await (await call("POST", `/exercises/${exId}/attempts`, {})).json()) as { id: number };
    expect((await call("PUT", `/attempts/${a.id}`, { responses: { "9": "whi" }, flagged: [10] })).status).toBe(200);

    const again = (await (await call("POST", `/exercises/${exId}/attempts`, {})).json()) as {
      id: number;
      responses: Record<string, string>;
      flagged: number[];
    };
    expect(again.id).toBe(a.id);
    expect(again.responses["9"]).toBe("whi");
    expect(again.flagged).toEqual([10]);

    const sub = await call("POST", `/attempts/${a.id}/submit`, { responses: { "9": "Which", "10": "though" }, durationS: 42 });
    const res = (await sub.json()) as { result: { points: number; maxPoints: number } };
    expect(res.result).toMatchObject({ points: 1, maxPoints: 2 });

    expect((await call("POST", `/attempts/${a.id}/submit`, { responses: {} })).status).toBe(409);

    const items = db.prepare("SELECT number, correct FROM attempt_items WHERE attempt_id = ? ORDER BY number").all(a.id);
    expect(items).toEqual([
      { number: 9, correct: 1 },
      { number: 10, correct: 0 },
    ]);

    const parts = (await (await call("GET", "/parts")).json()) as { part: string; attempted: number; accuracy: number }[];
    expect(parts.find((p) => p.part === "uoe-2")).toMatchObject({ attempted: 1, accuracy: 50 });
  });

  it("404 para ids inexistentes o mal formados", async () => {
    expect((await call("GET", "/exercises/9999")).status).toBe(404);
    expect((await call("GET", "/exercises/abc")).status).toBe(404);
  });
});

const { submitDrafts, importBrief } = await import("./imports.ts");
const { existsSync } = await import("node:fs");

describe("importaciones", () => {
  const upload = async (files: { name: string; body: string; role: string }[], part = "uoe-2") => {
    const form = new FormData();
    for (const f of files) {
      form.append("files", new File([f.body], f.name, { type: "application/pdf" }));
      form.append("roles", f.role);
    }
    form.append("part", part);
    return app.request("/api/imports", { method: "POST", headers: { Host: "127.0.0.1" }, body: form });
  };

  it("rechaza ficheros que no son PDF aunque se llamen .pdf", async () => {
    const r = await upload([{ name: "fake.pdf", body: "hello", role: "exercises" }]);
    expect(r.status).toBe(400);
  });

  it("exige un fichero de ejercicios", async () => {
    const r = await upload([{ name: "key.pdf", body: "%PDF-1.4 x", role: "key" }]);
    expect(r.status).toBe(400);
  });

  it("flujo completo: subir → avisar a Claude → borradores → revisar → biblioteca", async () => {
    const r = await upload([
      { name: "../../evil name.pdf", body: "%PDF-1.4 ejercicios", role: "exercises" },
      { name: "answers.pdf", body: "%PDF-1.4 clave", role: "key" },
    ]);
    expect(r.status).toBe(201);
    const im = (await r.json()) as { id: string; files: { stored: string; original: string }[] };
    expect(im.files.map((f) => f.stored)).toEqual(["exercises-1.pdf", "key-1.pdf"]);
    expect(im.files[0]!.original).not.toContain("/");

    // Se encola el aviso para Claude Code.
    const ev = db.prepare("SELECT kind, payload FROM channel_events WHERE kind = 'import_requested' ORDER BY id DESC").get() as {
      payload: string;
    };
    expect(JSON.parse(ev.payload).import_id).toBe(im.id);

    const brief = importBrief(db, im.id);
    expect(existsSync(brief.files[0]!.path)).toBe(true);

    // Claude entrega uno válido, uno inválido y uno de otra parte.
    const out = submitDrafts(
      db,
      im.id,
      [
        { label: "Test 1", content: part2 },
        { label: "Test 2", content: { ...part2, items: [{ number: 9, accepted: ["a"] }] } },
        { label: "Test 3", content: { ...part2, part: "uoe-3" } },
      ],
      false,
    );
    expect(out.accepted.map((a) => a.label)).toEqual(["Test 1"]);
    expect(out.rejected.map((a) => a.label)).toEqual(["Test 2", "Test 3"]);

    // Corrige el 2 (misma etiqueta) y termina; el 1 sin respuestas genera un aviso.
    const noKey = { ...part2, items: part2.items.map((i) => ({ number: i.number })) };
    submitDrafts(db, im.id, [{ label: "Test 2", content: noKey }], true);
    const detail = (await (await call("GET", `/imports/${im.id}`)).json()) as {
      status: string;
      draft: { label: string; notes: string[] }[];
    };
    expect(detail.status).toBe("review");
    expect(detail.draft.map((d) => d.label)).toEqual(["Test 1", "Test 2"]);
    expect(detail.draft[1]!.notes.join()).toMatch(/No answer/);

    // El usuario excluye el 2 y confirma.
    expect((await call("PATCH", `/imports/${im.id}/drafts/1`, { include: false })).status).toBe(200);
    const before = (db.prepare("SELECT MAX(number) AS n FROM exercises WHERE part = 'uoe-2'").get() as { n: number }).n;
    const conf = (await (await call("POST", `/imports/${im.id}/confirm`)).json()) as { created: { number: number }[] };
    expect(conf.created).toEqual([expect.objectContaining({ number: before + 1 })]);
    expect(existsSync(brief.files[0]!.path)).toBe(false); // movido a processed/

    // Ya cerrada: no admite más entregas ni volver a confirmar.
    expect(() => submitDrafts(db, im.id, [], true)).toThrow();
    expect((await call("POST", `/imports/${im.id}/confirm`)).status).toBe(409);
  });

  it("404 con ids no válidos (sin tocar rutas)", async () => {
    expect((await call("GET", "/imports/..%2F..%2Fetc")).status).toBe(404);
  });
});

const tutorMod = await import("./tutor.ts");

describe("tutor", () => {
  it("sin entregar no ve la clave; tras entregar sí; la respuesta llega al chat", async () => {
    const ex = (await (await call("POST", "/exercises", part2)).json()) as { id: number };
    const at = (await (await call("POST", `/exercises/${ex.id}/attempts`, {})).json()) as { id: number };

    const q = (await (await call("POST", `/exercises/${ex.id}/chat`, { text: "Hint for 9?", attemptId: at.id, focus: 9 })).json()) as {
      reply: number;
    };
    // Mientras hay una pendiente no se puede preguntar otra.
    expect((await call("POST", `/exercises/${ex.id}/chat`, { text: "again", attemptId: at.id })).status).toBe(409);

    const ctx = tutorMod.tutorContext(db, q.reply);
    expect(ctx.mode).toMatch(/PRACTICE/);
    expect(JSON.stringify(ctx.exercise)).not.toContain("which");
    expect(ctx.question).toBe("Hint for 9?");
    expect(ctx.focus_question).toBe(9);

    tutorMod.reply(db, q.reply, "Think about **relative pronouns**.");
    expect(() => tutorMod.reply(db, q.reply, "twice")).toThrow();
    const chat = (await (await call("GET", `/exercises/${ex.id}/chat`)).json()) as { role: string; content: string; status: string }[];
    expect(chat.map((m) => [m.role, m.status])).toEqual([
      ["user", "done"],
      ["assistant", "done"],
    ]);

    await call("POST", `/attempts/${at.id}/submit`, { responses: { "9": "that" } });
    const q2 = (await (await call("POST", `/exercises/${ex.id}/chat`, { text: "Why?", attemptId: at.id })).json()) as { reply: number };
    const ctx2 = tutorMod.tutorContext(db, q2.reply);
    expect(ctx2.mode).toMatch(/REVIEW/);
    expect(JSON.stringify(ctx2.exercise)).toContain("which");
    expect(ctx2.results?.[0]).toMatchObject({ number: 9, given: "that", correct: false });
    expect(ctx2.conversation_so_far.length).toBe(2);
  });
});

describe("simulacros", () => {
  const p4 = {
    part: "uoe-4",
    title: "KWT",
    items: [25, 26].map((n) => ({
      number: n,
      sentence: "Some sentence here.",
      keyword: "may",
      before: "He",
      after: "late.",
      halves: [["may have"], ["been"]],
    })),
  };

  it("crea, entrega y calcula Use of English proyectado; las notas manuales se guardan", async () => {
    await call("POST", "/exercises", p4);
    const created = await call("POST", "/mocks", { parts: ["uoe-2", "uoe-4"] });
    expect(created.status).toBe(201);
    const mock = (await created.json()) as { id: number; timeLimitS: number; sections: { part: string; attemptId: number }[] };
    expect(mock.sections.map((s) => s.part)).toEqual(["uoe-2", "uoe-4"]);
    expect(mock.timeLimitS).toBe((8 + 10) * 60);

    // Solo un simulacro abierto a la vez; su intento no se mezcla con la práctica normal.
    expect((await call("POST", "/mocks", {})).status).toBe(409);
    const s2 = mock.sections[0]!;
    const normal = (await (await call("POST", `/exercises/${(await (await call("GET", `/mocks/${mock.id}`)).json() as { sections: { exerciseId: number }[] }).sections[0]!.exerciseId}/attempts`, {})).json()) as { id: number };
    expect(normal.id).not.toBe(s2.attemptId);

    const s4 = mock.sections[1]!;
    const sub = (await (
      await call("POST", `/mocks/${mock.id}/submit`, {
        responses: { [s2.attemptId]: { "9": "which", "10": "although" }, [s4.attemptId]: { "25": "may have been", "26": "may have gone" } },
        durationS: 600,
      })
    ).json()) as { uoeRaw: number; uoeScale: number; readingRaw: number | null; durationS: number };
    // Part 2: 2/2 → 8/8 ; Part 4: 3/4 → 9/12 ; (8+9)/20 × 28 = 23.8
    expect(sub.uoeRaw).toBe(23.8);
    expect(sub.uoeScale).toBe(202); // 200 + (0.8 / 5) × 10
    expect(sub.readingRaw).toBeNull();
    expect(sub.durationS).toBe(600);

    expect((await call("POST", `/mocks/${mock.id}/submit`, {})).status).toBe(409);
    const manual = (await (await call("PATCH", `/mocks/${mock.id}`, { writing: 24, listening: "", speaking: 50 })).json()) as {
      writingRaw: number;
      listeningRaw: number | null;
    };
    expect(manual).toMatchObject({ writingRaw: 24, listeningRaw: null });
    expect((await call("PATCH", `/mocks/${mock.id}`, { writing: 99 })).status).toBe(409);
  });
});

describe("apuntes", async () => {
  const notes = await import("./notes.ts");
  const channel = await import("./channel.ts");
  const { PLACEHOLDER_RE } = await import("@roadtoc1/shared");

  const upload = (name: string, bytes: Uint8Array<ArrayBuffer>, fields: Record<string, string>) => {
    const form = new FormData();
    form.append("file", new File([bytes], name));
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    return app.request("/api/notes/upload", { method: "POST", headers: { Host: "127.0.0.1" }, body: form });
  };

  it("trae la chuleta y las cinco plantillas con [HUECOS]; son de solo lectura", async () => {
    const list = (await (await call("GET", "/notes")).json()) as { id: number; builtin: boolean; kind: string; genre: string }[];
    const built = list.filter((n) => n.builtin);
    expect(built.length).toBe(6);
    const templates = built.filter((n) => n.kind === "writing-template");
    expect(templates.map((n) => n.genre).sort()).toEqual(["essay", "letter", "proposal", "report", "review"]);
    for (const t of templates) {
      const body = ((await (await call("GET", `/notes/${t.id}`)).json()) as { body: string }).body;
      expect(body.match(PLACEHOLDER_RE)?.length ?? 0).toBeGreaterThan(8);
    }
    expect((await call("PATCH", `/notes/${built[0]!.id}`, { title: "x" })).status).toBe(409);
    expect((await call("DELETE", `/notes/${built[0]!.id}`)).status).toBe(409);
  });

  it("plantilla escrita a mano → Claude le da formato → queda lista", async () => {
    const r = await call("POST", "/notes", { kind: "writing-template", genre: "essay", title: "Class essay", body: "Intro, two points, conclusion", convert: true });
    expect(r.status).toBe(201);
    const n = (await r.json()) as { id: number; status: string };
    expect(n.status).toBe("processing");
    const ev = channel.takePending(db).find((e) => e.kind === "note_requested");
    expect(ev?.payload).toMatchObject({ note_id: n.id, task: "convert" });
    expect(notes.templateGuide()).toContain("[OPCIÓN 1]");
    expect(notes.submitNote(db, n.id, { body: "  " }).ok).toBe(false);
    expect(notes.submitNote(db, n.id, { body: "It goes without saying that [TEMA]." }).ok).toBe(true);
    expect((await (await call("GET", `/notes/${n.id}`)).json()) as object).toMatchObject({ status: "ready", body: "It goes without saying that [TEMA]." });
  });

  it("sube texto (se guarda tal cual) y PDF (va a Claude)", async () => {
    const t = (await (await upload("mine.md", new TextEncoder().encode("Regarding [OPCIÓN 1], …"), { kind: "writing-template", genre: "essay" })).json()) as { status: string; kind: string };
    expect(t).toMatchObject({ status: "ready", kind: "writing-template" });
    const p = await upload("class.pdf", new TextEncoder().encode("%PDF-1.4 test"), { kind: "writing-template", genre: "review" });
    expect(p.status).toBe(201);
    const pn = (await p.json()) as { id: number; status: string };
    expect(pn.status).toBe("processing");
    expect(channel.takePending(db).find((e) => e.kind === "note_requested")?.payload).toMatchObject({ note_id: pn.id, task: "transcribe" });
    expect(notes.noteBrief(db, pn.id).file).toMatch(/note-\d+\.pdf$/);
  });

  it("rechaza ficheros que no son lo que dicen y tipos no admitidos", async () => {
    expect((await upload("fake.pdf", new TextEncoder().encode("hello"), { kind: "note" })).status).toBe(400);
    expect((await upload("evil.html", new TextEncoder().encode("<script>"), { kind: "note" })).status).toBe(400);
    expect((await upload("bad.txt", new Uint8Array([0xff, 0xfe, 0x00]), { kind: "note" })).status).toBe(400);
  });

  it("notas propias: crear, editar y borrar", async () => {
    const n = (await (await call("POST", "/notes", { kind: "note", title: "Phrasal verbs", body: "- put up with" })).json()) as { id: number };
    expect(((await (await call("PATCH", `/notes/${n.id}`, { body: "- put up with = tolerate" })).json()) as { body: string }).body).toContain("tolerate");
    expect((await call("DELETE", `/notes/${n.id}`)).status).toBe(200);
    expect((await call("GET", `/notes/${n.id}`)).status).toBe(404);
  });
});
