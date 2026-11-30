import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-notes-"));
process.env.ROADTOC1_DATA = dir;

const { openDb } = await import("./db.ts");
const notes = await import("./notes.ts");
const channel = await import("./channel.ts");
const { Conflict, NotFound } = await import("./repo.ts");
const { BadUpload } = await import("./imports.ts");

const db = openDb(join(dir, "test.db"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const bytes = (s: string) => new TextEncoder().encode(s);

describe("notes", () => {
  it("crea un apunte listo con genre other por defecto en plantillas", () => {
    const n = notes.createNote(db, { kind: "writing-template", title: "  Mi plantilla ", body: "Hola [X]" });

    expect(n.title).toBe("Mi plantilla");
    expect(n.genre).toBe("other");
    expect(n.status).toBe("ready");
    expect(n.builtin).toBe(false);
  });

  it("rechaza convertir con cuerpo vacío", () => {
    expect(() => notes.createNote(db, { kind: "writing-template", title: "t", body: "  ", convert: true })).toThrow(BadUpload);
  });

  it("convert deja el apunte en processing y encola note_requested", () => {
    const n = notes.createNote(db, { kind: "writing-template", title: "c", body: "texto", convert: true });
    const ev = channel.takePending(db).filter((e) => e.kind === "note_requested");

    expect(n.status).toBe("processing");
    expect(ev.at(-1)?.payload).toEqual({ note_id: n.id, task: "convert" });
  });

  it("seguridad: uploadNote rechaza PDF falso, extensión desconocida, vacío y UTF-8 inválido", () => {
    const base = { kind: "note" as const, genre: null, title: null };

    expect(() => notes.uploadNote(db, { ...base, name: "a.pdf", bytes: bytes("no es pdf") })).toThrow(/not a valid PDF/);
    expect(() => notes.uploadNote(db, { ...base, name: "a.exe", bytes: bytes("x") })).toThrow(BadUpload);
    expect(() => notes.uploadNote(db, { ...base, name: "a.txt", bytes: new Uint8Array() })).toThrow(/empty/);
    expect(() => notes.uploadNote(db, { ...base, name: "a.txt", bytes: new Uint8Array([0xff, 0xfe, 0xfd]) })).toThrow(/UTF-8/);
  });

  it("seguridad: un PDF real con nombre con ../ se guarda saneado y se encola transcribir", () => {
    const n = notes.uploadNote(db, {
      name: "../../etc/pass.pdf",
      bytes: bytes("%PDF-1.4 fake"),
      kind: "note",
      genre: null,
      title: null,
    });

    expect(n.status).toBe("processing");
    expect(n.file).not.toContain("/");
    expect(n.file).not.toContain("..\\");
  });

  it("negocio: las builtin son idempotentes y no se editan ni borran", () => {
    notes.ensureBuiltins(db);
    const count = notes.listNotes(db).length;
    notes.ensureBuiltins(db);
    const b = notes.listNotes(db).find((s) => s.builtin)!;

    expect(notes.listNotes(db).length).toBe(count);
    expect(() => notes.updateNote(db, b.id, { title: "x" })).toThrow(Conflict);
    expect(() => notes.deleteNote(db, b.id)).toThrow(Conflict);
  });

  it("submitNote valida lo que devuelve Claude y getNote con id inválido es NotFound", () => {
    const n = notes.createNote(db, { kind: "note", title: "n", body: "b" });

    const bad = notes.submitNote(db, n.id, { body: "   " });
    const ok = notes.submitNote(db, n.id, { body: "Nuevo cuerpo" });

    expect(bad.ok).toBe(false);
    expect(ok).toEqual({ ok: true });
    expect(notes.getNote(db, n.id).body).toBe("Nuevo cuerpo");
    expect(() => notes.getNote(db, 0)).toThrow(NotFound);
  });
});
