import { describe, expect, it } from "vitest";
import { GENRES, GENRE_LABEL, NOTE_KINDS, PLACEHOLDER_RE, isGenre } from "./notes.ts";

const find = (s: string) => s.match(PLACEHOLDER_RE) ?? [];

describe("notes", () => {
  it.each(GENRES.map((g) => [g]))("valid: isGenre acepta %s y tiene etiqueta", (g) => {
    expect(isGenre(g)).toBe(true);
    expect(GENRE_LABEL[g]).toBeTruthy();
  });

  it.each([[null], [undefined], [42], [{}], ["Essay"], [""], ["essay "], [["essay"]]])("error: isGenre rechaza %j", (v) => {
    expect(isGenre(v)).toBe(false);
  });

  it("valid: tipos de nota conocidos", () => {
    expect([...NOTE_KINDS]).toEqual(["writing-template", "note"]);
  });

  it("valid: detecta huecos que empiezan por mayúscula, con tildes y Ñ", () => {
    const t = "Dear [NAME], I write about [ÁREA DEL PROBLEMA, ej: noise] and [Ñandú] [Úrsula]";

    expect(find(t)).toEqual(["[NAME]", "[ÁREA DEL PROBLEMA, ej: noise]", "[Ñandú]", "[Úrsula]"]);
  });

  it.each([
    ["minúscula", "see [lowercase] here"],
    ["vacío", "see [] here"],
    ["dígito", "see [1] here"],
    ["enlace markdown", "[text](http://x)"],
    ["sin cerrar", "see [OPEN here"],
  ])("edge: no es hueco: %s", (_n, s) => {
    expect(find(s)).toEqual([]);
  });

  it("edge: un hueco no cruza saltos de línea", () => {
    expect(find("[START\nEND]")).toEqual([]);
  });

  it("seguridad: texto con HTML dentro del hueco se captura como texto, sin interpretarlo", () => {
    expect(find("x [A<script>alert(1)</script>] y")).toEqual(["[A<script>alert(1)</script>]"]);
  });

  it("edge: entrada larga sin cierre termina rápido (sin ReDoS)", () => {
    const s = "[A" + "b".repeat(100000);
    const t0 = Date.now();

    expect(find(s)).toEqual([]);
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});
