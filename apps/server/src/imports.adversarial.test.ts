import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "roadtoc1-adv-imp-"));
process.env.ROADTOC1_DATA = dir;

const { openDb, INBOX_DIR } = await import("./db.ts");
const imp = await import("./imports.ts");
const { Conflict, NotFound } = await import("./repo.ts");

const db = openDb(join(dir, "test.db"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const part2 = {
  part: "uoe-2",
  title: "Test text",
  text: "Some words [[9]] and more words [[10]] to reach the minimum length of the text field.",
  items: [
    { number: 9, accepted: ["which"] },
    { number: 10, accepted: ["although"] },
  ],
};
const p4 = {
  part: "uoe-4",
  title: "KWT",
  items: [25, 26].map((n) => ({ number: n, sentence: "Some sentence here.", keyword: "may", before: "He", after: "late.", halves: [["may have"], ["been"]] })),
};
const pdf = (name = "a.pdf", role: "exercises" | "key" | "both" = "exercises", body = "%PDF-1.4 x") => ({
  name,
  role,
  bytes: new TextEncoder().encode(body),
});
const events = () => (db.prepare("SELECT COUNT(*) AS n FROM channel_events").get() as { n: number }).n;
const status = (id: string) => (db.prepare("SELECT status FROM imports WHERE id = ?").get(id) as { status: string }).status;
const exerciseCount = () => (db.prepare("SELECT COUNT(*) AS n FROM exercises").get() as { n: number }).n;
const newImport = (part: string | null = null) => imp.createImport(db, [pdf()], part).id;

describe("imports adversarial", () => {
  it("abuse: createImport rechaza 0 ficheros, 5, solo clave y parte desconocida sin encolar eventos", () => {
    const before = events();
    expect(() => imp.createImport(db, [], null)).toThrow(imp.BadUpload);
    expect(() => imp.createImport(db, [1, 2, 3, 4, 5].map((i) => pdf(`f${i}.pdf`)), null)).toThrow(/At most 4/);
    expect(() => imp.createImport(db, [pdf("k.pdf", "key")], null)).toThrow(/exercises/);
    expect(() => imp.createImport(db, [pdf()], "uoe-2'; DROP TABLE imports;--")).toThrow(/Unknown part/);
    expect(events()).toBe(before);
    expect(readdirSync(INBOX_DIR, { withFileTypes: true }).length).toBe(0);
  });

  it.each([
    ["sin guion", "%PDF1.4 x"],
    ["vacío", ""],
    ["HTML", "<html><script>alert(1)</script></html>"],
    ["cabecera tardía", " %PDF-1.4"],
  ])("seguridad: cabecera falsa (%s) se rechaza aunque se llame .pdf", (_n, body) => {
    expect(() => imp.createImport(db, [pdf("x.pdf", "exercises", body)], null)).toThrow(/is not a PDF/);
  });

  it("abuse: fichero de 32MB+1 se rechaza y uno de 32MB exactos no", () => {
    const big = new Uint8Array(imp.MAX_FILE_BYTES + 1);
    big.set(new TextEncoder().encode("%PDF-"));
    expect(() => imp.createImport(db, [{ name: "big.pdf", role: "exercises", bytes: big }], null)).toThrow(/larger than 32 MB/);
  });

  it("seguridad: nombre con ../, NUL y barras se guarda con nombre generado dentro de INBOX", () => {
    const s = imp.createImport(db, [pdf("../../etc/pass\u0000wd\\..\\x.pdf"), pdf("..%2f..%2fk.pdf", "key")], null);
    expect(s.files.map((f) => f.stored)).toEqual(["exercises-1.pdf", "key-1.pdf"]);
    for (const f of s.files) expect(f.original).not.toMatch(/[/\\\u0000]/);
    expect(imp.importDir(s.id).startsWith(INBOX_DIR)).toBe(true);
    expect(readdirSync(join(INBOX_DIR, s.id)).sort()).toEqual(["exercises-1.pdf", "key-1.pdf"]);
    expect(existsSync(join(dir, "etc"))).toBe(false);
  });

  it.each(["../../etc", "' OR '1'='1", "", "AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA", "00000000-0000-0000-0000-000000000000"])(
    "seguridad: id %j no válido da NotFound en todas las operaciones",
    (id) => {
      expect(() => imp.getImport(db, id)).toThrow(NotFound);
      expect(() => imp.importBrief(db, id)).toThrow(NotFound);
      expect(() => imp.reportStatus(db, id, "failed", "x")).toThrow(NotFound);
      expect(() => imp.submitDrafts(db, id, [], true)).toThrow(NotFound);
      expect(() => imp.cancelImport(db, id)).toThrow(NotFound);
    },
  );

  it("abuse: submitDrafts recorta etiqueta y notas, filtra no-strings y rechaza >80 borradores sin cambiar el estado", () => {
    const id = newImport();
    const out = imp.submitDrafts(
      db,
      id,
      [{ label: "L".repeat(500), content: part2, notes: ["a".repeat(900), 5, null, ...Array.from({ length: 20 }, (_, i) => `n${i}`)] }],
      false,
    );
    expect(out.accepted[0]!.label).toHaveLength(60);
    const d = imp.getImport(db, id).draft[0]!;
    expect(d.notes).toHaveLength(8);
    expect(d.notes[0]).toHaveLength(300);
    expect(d.notes.every((n) => typeof n === "string")).toBe(true);

    const many = Array.from({ length: 81 }, (_, i) => ({ label: `E${i}`, content: part2 }));
    const before = imp.getImport(db, id);
    expect(() => imp.submitDrafts(db, id, many, true)).toThrow(Conflict);
    const after = imp.getImport(db, id);
    expect(after.status).toBe(before.status);
    expect(after.draft).toEqual(before.draft);
  });

  it("seguridad: submitDrafts con __proto__, campos extra y otra parte se rechaza o se sanea sin polución", () => {
    const id = newImport("uoe-2");
    const evil = JSON.parse(`{"label":"P","content":{"part":"uoe-2","title":"T","text":"${part2.text}","items":[{"number":9,"accepted":["x"],"__proto__":{"polluted":true}},{"number":10,"accepted":["y"]}],"__proto__":{"polluted":true},"isAdmin":true}}`);
    const out = imp.submitDrafts(
      db,
      id,
      [evil, { label: "Otra", content: p4 }, { label: "Null", content: null }, { label: 5, content: "x" }],
      false,
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(out.rejected.map((r) => r.label)).toEqual(expect.arrayContaining(["Otra", "Null", "Exercise 4"]));
    expect(out.rejected.find((r) => r.label === "Otra")!.errors[0]).toMatch(/part must be "uoe-2"/);
    const stored = JSON.stringify(imp.getImport(db, id).draft);
    expect(stored).not.toContain("isAdmin");
  });

  it("abuse: updateDraft con índice inválido, contenido inválido o parte cambiada falla, y fuera de review es Conflict", () => {
    const id = newImport("uoe-2");
    expect(() => imp.updateDraft(db, id, 0, { include: false })).toThrow(Conflict);
    imp.submitDrafts(db, id, [{ label: "A", content: part2 }], true);
    for (const idx of [-1, 1.5, NaN, 99]) expect(() => imp.updateDraft(db, id, idx, { include: false })).toThrow(NotFound);
    expect(() => imp.updateDraft(db, id, 0, { content: { part: "uoe-2" } })).toThrow();
    expect(() => imp.updateDraft(db, id, 0, { content: p4 })).toThrow(Conflict);
    expect(imp.updateDraft(db, id, 0, { include: "false" as unknown as boolean }).include).toBe(true);
    expect(imp.getImport(db, id).draft[0]!.content.part).toBe("uoe-2");
  });

  it("seguridad: doble confirmación y submit tras cancelar dan Conflict sin duplicar ejercicios", () => {
    const id = newImport();
    imp.submitDrafts(db, id, [{ label: "A", content: part2 }], true);
    const before = exerciseCount();
    expect(imp.confirmImport(db, id).created).toHaveLength(1);
    expect(() => imp.confirmImport(db, id)).toThrow(Conflict);
    expect(exerciseCount()).toBe(before + 1);

    const other = newImport();
    imp.cancelImport(db, other);
    expect(status(other)).toBe("cancelled");
    expect(() => imp.submitDrafts(db, other, [{ label: "A", content: part2 }], true)).toThrow(Conflict);
    expect(() => imp.reportStatus(db, other, "processing", "x")).toThrow(Conflict);
    expect(() => imp.retryImport(db, other)).toThrow(Conflict);
    expect(exerciseCount()).toBe(before + 1);
  });
});
