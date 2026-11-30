import { describe, expect, it } from "vitest";
import { bandOf, overallScore, projectSection, toScale } from "./cambridge.ts";

describe("Cambridge English Scale (tablas oficiales C1 Advanced)", () => {
  it("coincide con los puntos de la tabla", () => {
    expect(toScale("reading", 43)).toBe(200);
    expect(toScale("reading", 32)).toBe(180);
    expect(toScale("useOfEnglish", 16)).toBe(180);
    expect(toScale("useOfEnglish", 11)).toBe(160);
    expect(toScale("writing", 24)).toBe(180);
    expect(toScale("listening", 26)).toBe(200);
    expect(toScale("speaking", 30)).toBe(160);
    expect(toScale("reading", 50)).toBe(210);
  });

  it("interpola entre puntos y no reporta por debajo de 142", () => {
    expect(toScale("useOfEnglish", 19.5)).toBe(190);
    expect(toScale("reading", 16)).toBeNull();
  });

  it("bandas y nota global", () => {
    expect(bandOf(200).label).toBe("Grade A");
    expect(bandOf(193).label).toBe("Grade B");
    expect(bandOf(185)).toMatchObject({ label: "Grade C", cefr: "C1" });
    expect(bandOf(170).cefr).toBe("B2");
    expect(overallScore([180, 190, 185, 175, 200])).toBe(186);
  });

  it("proyecta una sección desde las partes practicadas", () => {
    // 75 % en Part 2 y 50 % en Part 4 → (6 + 6) / 20 = 60 % de 28 = 16.8
    const p = projectSection("useOfEnglish", { "uoe-2": 75, "uoe-4": 50 })!;
    expect(p.raw).toBe(16.8);
    expect(p.score).toBe(182);
    expect(p.partsMissing).toEqual(["uoe-3"]);
  });
});

import { estimateOverall, rawFromParts } from "./cambridge.ts";

describe("calculadora por partes", () => {
  it("suma las partes y proyecta si faltan", () => {
    expect(rawFromParts("useOfEnglish", { p2: 6, p3: 5, p4: 9 })).toMatchObject({ raw: 20, partial: false });
    // Solo Part 4: 9/12 = 75 % de 28 = 21
    expect(rawFromParts("useOfEnglish", { p4: 9 })).toMatchObject({ raw: 21, partial: true, done: ["Part 4"] });
    expect(rawFromParts("writing", { t1: 14 })?.raw).toBe(28);
    expect(rawFromParts("speaking", {})).toBeNull();
  });

  it("estima la nota global con las secciones que haya", () => {
    expect(estimateOverall([])).toBeNull();
    expect(estimateOverall([185])).toEqual({ score: 185, count: 1 });
    expect(estimateOverall([185, 176])).toEqual({ score: 181, count: 2 });
  });
});
