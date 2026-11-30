import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

// Datos y vault en carpetas temporales: los tests nunca tocan el vault de verdad.
const dir = mkdtempSync(join(tmpdir(), "roadtoc1-vault-"));
process.env.ROADTOC1_DATA = dir;
process.env.ROADTOC1_VAULT = join(dir, "English");

const { openDb } = await import("./db.ts");
const { createApp } = await import("./app.ts");
const vault = await import("./vault.ts");
const { TAG_KEYS } = await import("@roadtoc1/shared");

const db = openDb(join(dir, "test.db"));
const app = createApp(db);
const H = { Host: "127.0.0.1", "Content-Type": "application/json" };
const call = (method: string, path: string, body?: unknown) =>
  app.request(`/api${path}`, { method, headers: H, body: body === undefined ? undefined : JSON.stringify(body) });

afterAll(() => rmSync(dir, { recursive: true, force: true }));

const ROOT = join(dir, "English");
const RELATIVES = "Grammar/Relative pronouns & clauses.md";

describe("vault: siembra", () => {
  it("[integration] crea Home y una nota por categoría, con su tip y su categoría", () => {
    const r = vault.ensureVault();
    expect(r.created).toContain("Home.md");
    expect(r.created.length).toBe(TAG_KEYS.length + 1);
    const notes = vault.listVault();
    expect(new Set(notes.flatMap((n) => n.tags))).toEqual(new Set(TAG_KEYS));
    const rel = notes.find((n) => n.path === RELATIVES)!;
    expect(rel).toMatchObject({ area: "Grammar", title: "Relative pronouns & clauses", tags: ["relative-pronouns"], mistakes: 0 });
    expect(rel.tip).toMatch(/which\/whom/);
    // Nombres válidos en Windows: los dos puntos de "Linkers: …" se sustituyen.
    expect(notes.some((n) => n.path === "Grammar/Linkers - contrast & concession.md")).toBe(true);
  });

  it("[business] no pisa lo que el alumno cambia ni resucita lo que borra", () => {
    const abs = join(ROOT, ...RELATIVES.split("/"));
    writeFileSync(abs, "# Mine\n\nmy own text\n");
    unlinkSync(join(ROOT, "Reading", "Inference.md".replace("Inference", "Implication & inference")));
    expect(vault.ensureVault().created).toEqual([]);
    expect(readFileSync(abs, "utf8")).toBe("# Mine\n\nmy own text\n");
    expect(existsSync(join(ROOT, "Reading", "Implication & inference.md"))).toBe(false);
    // La dejamos como estaba para los demás tests.
    rmSync(join(ROOT, ".roadtoc1.json"));
    unlinkSync(abs);
    vault.ensureVault();
  });
});

describe("vault: rutas", () => {
  it.each(["../x.md", "/etc/passwd.md", "C:/x.md", "Grammar/../../x.md", ".obsidian/app.md", "Grammar/note.txt", "", "a\0.md"])(
    "[security] rechaza la ruta %j",
    (p) => {
      expect(() => vault.safePath(p)).toThrow(vault.BadPath);
    },
  );

  it("[security] un symlink dentro del vault no deja leer fuera", () => {
    writeFileSync(join(dir, "secret.md"), "secret");
    symlinkSync(join(dir, "secret.md"), join(ROOT, "link.md"));
    expect(() => vault.readVaultNote("link.md")).toThrow(vault.BadPath);
    unlinkSync(join(ROOT, "link.md"));
  });

  it("[integration] la API lee notas y responde 400/404 con rutas malas", async () => {
    const ok = await call("GET", `/vault/note?path=${encodeURIComponent(RELATIVES)}`);
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { body: string }).body).toContain("## My mistakes");
    expect((await call("GET", "/vault/note?path=..%2F..%2Fetc%2Fpasswd")).status).toBe(400);
    expect((await call("GET", "/vault/note?path=Grammar%2FNope.md")).status).toBe(404);
    const info = (await (await call("GET", "/vault")).json()) as { name: string; notes: unknown[] };
    expect(info.name).toBe("English");
    expect(info.notes.length).toBe(TAG_KEYS.length + 1);
  });
});

describe("vault: fallos", () => {
  it("[integration] guarda un fallo en la nota de su categoría, una sola vez", async () => {
    const ex = (await (
      await call("POST", "/exercises", {
        part: "uoe-2",
        title: "Vault test",
        text: "The house [[9]] I grew up in was old, [[10]] surprised everyone who visited us there.",
        items: [
          { number: 9, accepted: ["which", "that"], tags: ["relative-pronouns"] },
          { number: 10, accepted: ["which"], tags: ["relative-pronouns"] },
        ],
      })
    ).json()) as { id: number };
    const a = (await (await call("POST", `/exercises/${ex.id}/attempts`, {})).json()) as { id: number };

    // Sin entregar no se puede.
    expect((await call("POST", "/vault/mistakes", { attemptId: a.id, number: 10 })).status).toBe(409);
    await call("POST", `/attempts/${a.id}/submit`, { responses: { "9": "which", "10": "that" } });

    const r = await call("POST", "/vault/mistakes", { attemptId: a.id, number: 10 });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { saved: { path: string; already: boolean }[] }).saved).toEqual([
      expect.objectContaining({ path: RELATIVES, already: false }),
    ]);
    const text = readFileSync(join(ROOT, ...RELATIVES.split("/")), "utf8");
    expect(text).toMatch(new RegExp(`wrote \\*that\\* → \\*\\*which\\*\\*.*___ surprised everyone.* \\^rtc-${a.id}-10`));
    expect(vault.listVault().find((n) => n.path === RELATIVES)!.mistakes).toBe(1);

    const again = (await (await call("POST", "/vault/mistakes", { attemptId: a.id, number: 10 })).json()) as { saved: { already: boolean }[] };
    expect(again.saved[0]!.already).toBe(true);
    expect(readFileSync(join(ROOT, ...RELATIVES.split("/")), "utf8").match(/\^rtc-/g)!.length).toBe(1);

    // Respuesta correcta, pregunta inexistente o id raro.
    expect((await call("POST", "/vault/mistakes", { attemptId: a.id, number: 9 })).status).toBe(409);
    expect((await call("POST", "/vault/mistakes", { attemptId: a.id, number: 77 })).status).toBe(404);
    expect((await call("POST", "/vault/mistakes", { attemptId: "x", number: 9 })).status).toBe(404);
  });

  it("[integration] el tutor recibe la nota de la categoría que se está tratando", async () => {
    const tutor = await import("./tutor.ts");
    const ex = db.prepare("SELECT id FROM exercises WHERE title = 'Vault test'").get() as { id: number };
    const { reply } = tutor.ask(db, ex.id, { text: "Why which?", focus: 10 });
    const ctx = tutor.tutorContext(db, reply);
    expect(ctx.student_notes?.notes[0]).toMatchObject({ tag: "relative-pronouns", path: RELATIVES, my_mistakes: 1 });
  });
});

describe("vault: herramientas de Claude", () => {
  it("[valid] añade a una sección y crea notas nuevas sin pisar", () => {
    vault.vaultAppend(RELATIVES, "Extra notes", "- *whom* after prepositions: *to whom*");
    const text = readFileSync(join(ROOT, ...RELATIVES.split("/")), "utf8");
    expect(text).toMatch(/## Extra notes\n\n?- \*whom\* after prepositions/);
    expect(vault.vaultCreate("Grammar/Wish.md", "# Wish\n")).toBe("Grammar/Wish.md");
    expect(() => vault.vaultCreate("Grammar/Wish.md", "# Again\n")).toThrow();
    expect(() => vault.vaultCreate("../escape.md", "x")).toThrow(vault.BadPath);
    expect(() => vault.vaultAppend(RELATIVES, "", "x")).toThrow(vault.BadPath);
    expect(vault.searchVault("whom").map((n) => n.path)).toContain(RELATIVES);
    expect(vault.searchVault("", "phrasal-verbs")[0]!.title).toBe("Phrasal verbs");
  });

  it("[edge] el frontmatter admite listas en bloque y comillas", () => {
    const p = vault.parseNote('---\nroadtoc1:\n  - modals\n  - "auxiliaries"\naliases: ["a, b", c]\n---\n# T\n');
    expect(p.meta).toEqual({ roadtoc1: ["modals", "auxiliaries"], aliases: ["a, b", "c"] });
    expect(p.body).toBe("# T\n");
  });
});
