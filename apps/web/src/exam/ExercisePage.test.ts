import { describe, expect, it } from "vitest";
import type { ExerciseDTO } from "@roadtoc1/shared";
import { defaultInstructions } from "./ExercisePage.tsx";

const ex = (part: string, numbers: number[]) =>
  ({ part, content: { items: numbers.map((number) => ({ number })) } }) as unknown as ExerciseDTO;

describe("defaultInstructions", () => {
  it("uoe-1 incluye el rango de preguntas 1–8", () => {
    const t = defaultInstructions(ex("uoe-1", [3, 1, 2, 8, 5]));
    expect(t).toContain("questions 1–8");
    expect(t).toContain("A, B, C or D");
  });

  it("cada parte devuelve instrucciones distintas y no vacías", () => {
    const parts = ["uoe-1", "uoe-2", "uoe-3", "uoe-4", "reading-5", "reading-6", "reading-7", "reading-8"];
    const texts = parts.map((p) => defaultInstructions(ex(p, [1, 2])));
    for (const t of texts) expect(t.length).toBeGreaterThan(20);
    expect(new Set(texts).size).toBe(8);
  });

  it("un solo ítem produce el rango n–n", () => {
    expect(defaultInstructions(ex("uoe-2", [9]))).toContain("questions 9–9");
  });

  it("parte desconocida devuelve cadena vacía", () => {
    expect(defaultInstructions(ex("writing-1", [1]))).toBe("");
  });
});
