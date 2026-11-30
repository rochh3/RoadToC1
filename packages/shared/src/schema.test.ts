import { describe, expect, it } from "vitest";
import { ExerciseContent, Responses, hasAnswerKey } from "./schema.ts";

const text2 = "Some words [[9]] and more words [[10]] to reach the minimum length of the text field.";
const uoe2 = (over: Record<string, unknown> = {}) => ({
  part: "uoe-2",
  title: "T",
  text: text2,
  items: [
    { number: 9, accepted: ["which"], tags: ["relative-pronouns"] },
    { number: 10, accepted: ["although"] },
  ],
  ...over,
});
const long = "x".repeat(30);
const sections = (keys: string[]) => keys.map((key) => ({ key, text: long }));
const issues = (v: unknown) => {
  const r = ExerciseContent.safeParse(v);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("ExerciseContent", () => {
  it("valid: uoe-2 correcto, tags por defecto []", () => {
    const r = ExerciseContent.parse(uoe2());

    expect(r.items[1]).toMatchObject({ number: 10, tags: [] });
  });

  it("valid: recorta espacios del título", () => {
    expect(ExerciseContent.parse(uoe2({ title: "  Hola  " })).title).toBe("Hola");
  });

  it("valid: cada parte válida mínima pasa", () => {
    const ok = [
      { part: "uoe-1", title: "t", text: text2, items: [{ number: 9, options: { A: "a", B: "b", C: "c", D: "d" } }, { number: 10, options: { A: "a", B: "b", C: "c", D: "d" } }] },
      { part: "uoe-3", title: "t", text: text2, items: [{ number: 9, stem: "WORK" }, { number: 10, stem: "HAPPY" }] },
      { part: "uoe-4", title: "t", items: [{ number: 1, sentence: "Hello there", keyword: "k", before: "a", after: "b" }] },
      { part: "reading-5", title: "t", text: long, items: [{ number: 1, question: "Why?", options: { A: "a", B: "b", C: "c", D: "d" } }] },
      { part: "reading-6", title: "t", sections: sections(["A", "B"]), items: [{ number: 1, question: "Who?", answer: "A" }] },
      { part: "reading-7", title: "t", text: "Texto largo con hueco [[41]] para cumplir el mínimo de cuarenta.", paragraphs: sections(["A", "B"]), items: [{ number: 41, answer: "B" }] },
      { part: "reading-8", title: "t", sections: sections(["A", "B"]), items: [{ number: 1, question: "Who?" }] },
    ];

    for (const v of ok) expect(issues(v), v.part).toEqual([]);
  });

  it.each([
    ["parte desconocida", uoe2({ part: "uoe-9" })],
    ["título vacío", uoe2({ title: "   " })],
    ["título de 141 caracteres", uoe2({ title: "a".repeat(141) })],
    ["texto corto (<40)", uoe2({ text: "[[9]] [[10]]" })],
    ["texto sin huecos", uoe2({ text: "a".repeat(60) })],
    ["sin ítems", uoe2({ items: [] })],
    ["13 ítems", uoe2({ items: Array.from({ length: 13 }, (_, i) => ({ number: i + 1 })) })],
    ["número 0", uoe2({ items: [{ number: 0 }, { number: 10 }] })],
    ["número 100", uoe2({ items: [{ number: 100 }, { number: 10 }] })],
    ["más de 3 tags", uoe2({ items: [{ number: 9, tags: ["prepositions", "auxiliaries", "articles-determiners", "relative-pronouns"] }, { number: 10 }] })],
    ["tag fuera de la taxonomía", uoe2({ items: [{ number: 9, tags: ["inventado"] }, { number: 10 }] })],
    ["respuesta vacía", uoe2({ items: [{ number: 9, accepted: [""] }, { number: 10 }] })],
    ["respuesta de 81 caracteres", uoe2({ items: [{ number: 9, accepted: ["a".repeat(81)] }, { number: 10 }] })],
    ["explicación de 1201 caracteres", uoe2({ items: [{ number: 9, explanation: "a".repeat(1201) }, { number: 10 }] })],
    ["null", null],
    ["string", "uoe-2"],
  ])("error: rechaza %s", (_n, v) => {
    expect(ExerciseContent.safeParse(v).success).toBe(false);
  });

  it("edge: límites exactos válidos (título 140, 12 ítems con sus huecos)", () => {
    const nums = Array.from({ length: 12 }, (_, i) => i + 1);
    const text = nums.map((n) => `[[${n}]]`).join(" ") + " relleno suficiente para el mínimo";

    expect(issues(uoe2({ title: "a".repeat(140), text, items: nums.map((number) => ({ number })) }))).toEqual([]);
  });

  it("negocio: números de pregunta repetidos se rechazan", () => {
    expect(issues(uoe2({ items: [{ number: 9 }, { number: 9 }] }))).toContain("Números de pregunta repetidos");
  });

  it("negocio: falta un hueco para un ítem y sobra un hueco sin pregunta", () => {
    const m = issues(uoe2({ items: [{ number: 9 }, { number: 11 }] }));

    expect(m).toContain("Faltan huecos en el texto: 11");
    expect(m).toContain("Huecos sin pregunta: 10");
  });

  it("edge: el hueco de ejemplo [[0]] no cuenta como sobrante", () => {
    const text = "Ejemplo [[0]] texto con [[9]] y [[10]] para cumplir el mínimo requerido.";

    expect(issues(uoe2({ text }))).toEqual([]);
  });

  it("negocio: la respuesta de matching debe apuntar a una sección existente", () => {
    const v = { part: "reading-6", title: "t", sections: sections(["A", "B"]), items: [{ number: 1, question: "Who?", answer: "D" }] };

    expect(issues(v)).toContain("La respuesta D de la pregunta 1 no es una sección");
  });

  it("negocio: letras de sección repetidas se rechazan", () => {
    const v = { part: "reading-8", title: "t", sections: sections(["A", "A"]), items: [{ number: 1, question: "Who?" }] };

    expect(issues(v)).toContain("Letras de sección repetidas");
  });

  it("edge: reading-5 no exige huecos en el texto", () => {
    const v = { part: "reading-5", title: "t", text: long, items: [{ number: 1, question: "Why?", options: { A: "a", B: "b", C: "c", D: "d" } }] };

    expect(issues(v)).toEqual([]);
  });

  it("edge: reading-6 con 1 sección o 7 se rechaza", () => {
    const mk = (keys: string[]) => ({ part: "reading-6", title: "t", sections: sections(keys), items: [{ number: 1, question: "Who?" }] });

    expect(issues(mk(["A"])).length).toBeGreaterThan(0);
    expect(issues(mk(["A", "B", "C", "D", "E", "F", "G"])).length).toBeGreaterThan(0);
  });

  it("seguridad: campos de más se descartan y el HTML se conserva como texto", () => {
    const r = ExerciseContent.parse(uoe2({ title: "<img src=x onerror=1>", isAdmin: true })) as Record<string, unknown>;

    expect(r.isAdmin).toBeUndefined();
    expect(r.title).toBe("<img src=x onerror=1>");
  });

  it("valid: uoe-4 con halves de dos mitades", () => {
    const v = { part: "uoe-4", title: "t", items: [{ number: 1, sentence: "Hello there", keyword: "k", before: "a", after: "b", halves: [["so much"], ["that"]] }] };

    expect(issues(v)).toEqual([]);
    expect(issues({ ...v, items: [{ ...v.items[0], halves: [["so much"]] }] }).length).toBeGreaterThan(0);
  });
});

describe("Responses", () => {
  it("valid: acepta claves numéricas de 1-2 dígitos", () => {
    expect(Responses.parse({ "1": "a", "42": "b" })).toEqual({ "1": "a", "42": "b" });
  });

  it.each([["clave no numérica", { x: "a" }], ["clave de 3 dígitos", { "123": "a" }], ["valor de 201 caracteres", { "1": "a".repeat(201) }], ["valor no string", { "1": 5 }]])(
    "error: rechaza %s",
    (_n, v) => {
      expect(Responses.safeParse(v).success).toBe(false);
    },
  );
});

describe("hasAnswerKey", () => {
  it("negocio: true cuando todos los ítems tienen clave, false si falta alguna", () => {
    expect(hasAnswerKey(ExerciseContent.parse(uoe2()))).toBe(true);
    expect(hasAnswerKey(ExerciseContent.parse(uoe2({ items: [{ number: 9, accepted: ["which"] }, { number: 10 }] })))).toBe(false);
  });
});
