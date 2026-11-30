import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-imports-"));
process.env.ROADTOC1_DATA = dir;

const { openDb, INBOX_DIR } = await import("./db.ts");
const imports = await import("./imports.ts");
const channel = await import("./channel.ts");
const { NotFound, Conflict } = await import("./repo.ts");

const db = openDb(join(dir, "test.db"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const pdf = (extra = "") => new TextEncoder().encode(`%PDF-1.4\n${extra}`);
const up = (over: Partial<{ name: string; role: "exercises" | "key" | "both"; bytes: Uint8Array }> = {}) => ({
  name: "test.pdf",
  role: "exercises" as const,
  bytes: pdf(),
  ...over,
});

const content = (part = "uoe-2") => ({
  part,
  title: "Test text",
  text: "Some words [[9]] and more words [[10]] to reach the minimum length of the text field.",
  items: [
    { number: 9, accepted: ["which"], tags: ["relative-pronouns"] },
    { number: 10, accepted: ["although"] },
  ],
});

describe("imports", () => {
  it("createImport guarda el PDF con nombre del servidor y encola el evento cuando es valido", () => {
    const s = imports.createImport(db, [up()], "uoe-2");

    expect(s).toMatchObject({ status: "queued", part: "uoe-2", drafts: 0 });
    expect(s.files[0]).toMatchObject({ stored: "exercises-1.pdf", original: "test.pdf", role: "exercises" });
    expect(existsSync(join(INBOX_DIR, s.id, "exercises-1.pdf"))).toBe(true);
    expect(channel.takePending(db).some((e) => e.kind === "import_requested" && e.payload.import_id === s.id)).toBe(true);
  });

  it.each([
    ["sin ficheros", () => imports.createImport(db, [], null), /at least one/],
    ["no es PDF por cabecera", () => imports.createImport(db, [up({ name: "a.pdf", bytes: new TextEncoder().encode("GIF89a") })], null), /not a PDF/],
    ["solo clave sin ejercicios", () => imports.createImport(db, [up({ role: "key" })], null), /contain the exercises/],
    ["parte desconocida", () => imports.createImport(db, [up()], "uoe-99"), /Unknown part/],
    ["demasiados ficheros", () => imports.createImport(db, Array.from({ length: 5 }, () => up()), null), /At most/],
  ])("createImport rechaza %s", (_n, fn, re) => {
    expect(fn).toThrow(imports.BadUpload);
    expect(fn).toThrow(re);
  });

  it("seguridad: nombre con ../ se sanea y no escapa de la carpeta de la importacion", () => {
    const s = imports.createImport(db, [up({ name: "../../etc/passwd\u0000.pdf" })], null);

    expect(s.files[0]!.original).not.toMatch(/[\/\\\u0000]/);
    expect(s.files[0]!.stored).toBe("exercises-1.pdf");
    expect(readdirSync(join(INBOX_DIR, s.id))).toEqual(["exercises-1.pdf"]);
  });

  it("importBrief y getImport lanzan NotFound con id que no es UUID o no existe", () => {
    expect(() => imports.importBrief(db, "../../x")).toThrow(NotFound);
    expect(() => imports.getImport(db, "00000000-0000-0000-0000-000000000000")).toThrow(NotFound);
  });

  it("submitDrafts acepta el valido, rechaza el invalido con errores y done pasa a review", () => {
    const s = imports.createImport(db, [up()], null);

    const r = imports.submitDrafts(db, s.id, [{ label: "Test 1", content: content() }, { label: "Bad", content: { part: "uoe-2" } }], true);

    expect(r.accepted).toEqual([{ label: "Test 1", title: "Test text" }]);
    expect(r.rejected).toHaveLength(1);
    expect(r.rejected[0]!.label).toBe("Bad");
    expect(r.rejected[0]!.errors.length).toBeGreaterThan(0);
    expect(imports.getImport(db, s.id)).toMatchObject({ status: "review", drafts: 1 });
  });

  it("submitDrafts: misma etiqueta sustituye y parte distinta a la elegida se rechaza", () => {
    const s = imports.createImport(db, [up()], "uoe-2");
    imports.submitDrafts(db, s.id, [{ label: "T", content: content() }], false);

    const again = imports.submitDrafts(db, s.id, [{ label: "T", content: { ...content(), title: "New" } }], false);
    const wrong = imports.submitDrafts(db, s.id, [{ label: "W", content: { ...content("uoe-1") } }], false);

    expect(again.totalDrafts).toBe(1);
    expect(imports.getImport(db, s.id).draft[0]!.content.title).toBe("New");
    expect(wrong.accepted).toEqual([]);
    expect(wrong.rejected.length).toBe(1);
  });

  it("negocio: updateDraft solo en review; reportStatus y cancelImport fallan en estado cerrado", () => {
    const s = imports.createImport(db, [up()], null);
    imports.submitDrafts(db, s.id, [{ label: "T", content: content() }], false);
    expect(() => imports.updateDraft(db, s.id, 0, { include: false })).toThrow(Conflict);

    imports.submitDrafts(db, s.id, [], true);
    expect(imports.updateDraft(db, s.id, 0, { include: false }).include).toBe(false);
    expect(() => imports.updateDraft(db, s.id, 5, { include: true })).toThrow(NotFound);

    imports.cancelImport(db, s.id);
    expect(() => imports.reportStatus(db, s.id, "failed", "x")).toThrow(Conflict);
    expect(() => imports.cancelImport(db, s.id)).toThrow(Conflict);
  });
});
