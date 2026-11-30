import { describe, expect, it } from "vitest";
import { countWords, gradeExercise, normalize } from "./grading.ts";
import { ExerciseContent } from "./schema.ts";

const text = "Intro [[0]] text [[9]] more [[10]] and more filler words to pass the minimum length.";

describe("normalize", () => {
  it("ignora mayúsculas, espacios y apóstrofos tipográficos", () => {
    expect(normalize("  Don’t   Worry. ")).toBe("don't worry");
  });
});

describe("countWords", () => {
  it("cuenta las contracciones como dos palabras", () => {
    expect(countWords("I don't know")).toBe(4);
    expect(countWords("it's been ages")).toBe(4);
  });
});

describe("Part 2 (open cloze)", () => {
  const ex = ExerciseContent.parse({
    part: "uoe-2",
    title: "Test",
    text,
    items: [
      { number: 9, accepted: ["whereby", "in which"], tags: ["relative-pronouns"] },
      { number: 10, accepted: ["Despite"] },
    ],
  });

  it("acepta cualquier variante sin importar mayúsculas", () => {
    const r = gradeExercise(ex, { "9": "In Which", "10": "despite" });
    expect(r.points).toBe(2);
    expect(r.graded).toBe(true);
  });

  it("vacío o incorrecto puntúa 0", () => {
    const r = gradeExercise(ex, { "9": "which" });
    expect(r.points).toBe(0);
    expect(r.items[1]?.given).toBe("");
  });
});

describe("Part 1 (multiple choice)", () => {
  it("compara la letra", () => {
    const ex = ExerciseContent.parse({
      part: "uoe-1",
      title: "T",
      text: text.replace("[[10]]", ""),
      items: [{ number: 9, options: { A: "a", B: "b", C: "c", D: "d" }, answer: "C" }],
    });
    expect(gradeExercise(ex, { "9": "c" }).points).toBe(1);
    expect(gradeExercise(ex, { "9": "A" }).points).toBe(0);
  });
});

describe("Part 4 (key word transformation)", () => {
  const ex = ExerciseContent.parse({
    part: "uoe-4",
    title: "T",
    items: [
      {
        number: 25,
        sentence: "The tickets sold out because so many people wanted them.",
        keyword: "demand",
        before: "The tickets were",
        after: "they sold out.",
        halves: [["so much in demand"], ["that"]],
      },
    ],
  });

  it("2 puntos con las dos mitades", () => {
    expect(gradeExercise(ex, { "25": "so much in demand that" }).items[0]?.points).toBe(2);
  });

  it("1 punto con una mitad", () => {
    const r = gradeExercise(ex, { "25": "so much in demand so" }).items[0];
    expect(r?.points).toBe(1);
    expect(r?.note).toMatch(/Primera mitad/);
  });

  it("0 si pasa de 6 palabras", () => {
    const r = gradeExercise(ex, { "25": "really so very much in demand that" }).items[0];
    expect(r?.points).toBe(0);
    expect(r?.note).toMatch(/7 palabras/);
  });

  it("0 si no usa la keyword", () => {
    expect(gradeExercise(ex, { "25": "so popular that" }).items[0]?.points).toBe(0);
  });
});

describe("validación del esquema", () => {
  it("rechaza ítems sin su hueco en el texto", () => {
    const r = ExerciseContent.safeParse({
      part: "uoe-2",
      title: "T",
      text,
      items: [{ number: 9, accepted: ["a"] }, { number: 11, accepted: ["b"] }],
    });
    expect(r.success).toBe(false);
  });

  it("rechaza etiquetas fuera de la taxonomía", () => {
    const r = ExerciseContent.safeParse({
      part: "uoe-2",
      title: "T",
      text,
      items: [{ number: 9, tags: ["inventada"] }, { number: 10 }],
    });
    expect(r.success).toBe(false);
  });
});

describe("Reading", () => {
  const sections = ["A", "B", "C"].map((key) => ({ key, text: `Section ${key} has enough words to be valid here.` }));

  it("Part 8: compara la letra y puntúa 1", () => {
    const ex = ExerciseContent.parse({
      part: "reading-8",
      title: "T",
      sections,
      items: [
        { number: 47, question: "mentions X", answer: "B" },
        { number: 48, question: "mentions Y", answer: "C" },
      ],
    });
    const r = gradeExercise(ex, { "47": "B", "48": "A" });
    expect([r.points, r.maxPoints]).toEqual([1, 2]);
  });

  it("Part 6: 2 puntos por pregunta", () => {
    const ex = ExerciseContent.parse({ part: "reading-6", title: "T", sections, items: [{ number: 37, question: "Which…?", answer: "A" }] });
    expect(gradeExercise(ex, { "37": "A" }).points).toBe(2);
  });

  it("rechaza respuestas que no son una sección existente", () => {
    const r = ExerciseContent.safeParse({ part: "reading-8", title: "T", sections, items: [{ number: 47, question: "x?", answer: "E" }] });
    expect(r.success).toBe(false);
  });

  it("Part 7: los huecos [[N]] deben coincidir con los ítems", () => {
    const base = {
      part: "reading-7",
      title: "T",
      paragraphs: sections,
      text: "Opening paragraph with plenty of words in it.\n\n[[41]]\n\nClosing paragraph that is also long enough.",
    };
    expect(ExerciseContent.safeParse({ ...base, items: [{ number: 41, answer: "A" }] }).success).toBe(true);
    expect(ExerciseContent.safeParse({ ...base, items: [{ number: 42, answer: "A" }] }).success).toBe(false);
  });
});
