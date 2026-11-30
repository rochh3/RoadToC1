import { describe, expect, it } from "vitest";
import { BUILTINS } from "./notes-builtin.ts";

describe("BUILTINS", () => {
  it("contiene la chuleta y una plantilla por cada genero de Writing", () => {
    const templates = BUILTINS.filter((b) => b.kind === "writing-template");

    expect(BUILTINS.find((b) => b.key === "c1-connectors")).toMatchObject({ kind: "note", genre: null });
    expect(templates.map((t) => t.genre).sort()).toEqual(["essay", "letter", "proposal", "report", "review"]);
  });

  it("tiene claves unicas y titulo y cuerpo no vacios", () => {
    const keys = BUILTINS.map((b) => b.key);

    expect(new Set(keys).size).toBe(keys.length);
    for (const b of BUILTINS) {
      expect(b.title.trim()).not.toBe("");
      expect(b.body.trim()).not.toBe("");
    }
  });

  it("negocio: cada plantilla lleva cabecera de palabras, huecos y pie de estructuras C1", () => {
    const templates = BUILTINS.filter((b) => b.kind === "writing-template");

    for (const t of templates) {
      expect(t.body).toMatch(/^\*220–260 words · /);
      expect(t.body).toContain("[");
      expect(t.body).toContain("**C1 structures in this template:**");
    }
  });
});
