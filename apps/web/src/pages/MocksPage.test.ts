import { describe, expect, it } from "vitest";
import { PART_IDS, type MockSummary } from "@roadtoc1/shared";
import { minutes, mockOverall, partsLabel, shortDate } from "./MocksPage.tsx";

const base: MockSummary = {
  id: 1,
  createdAt: "2025-03-05 10:00:00",
  submittedAt: null,
  timeLimitS: 5400,
  durationS: null,
  parts: [],
  readingRaw: null,
  uoeRaw: null,
  readingScale: null,
  uoeScale: null,
  writingRaw: null,
  listeningRaw: null,
  speakingRaw: null,
};

describe("MocksPage helpers", () => {
  it("partsLabel: devuelve la etiqueta cuando son todas las partes, UoE, Reading o sueltas", () => {
    // Arrange
    const casos: [typeof PART_IDS[number][], string][] = [
      [[...PART_IDS], "Full paper"],
      [["uoe-1", "uoe-2", "uoe-3", "uoe-4"], "Use of English (Parts 1–4)"],
      [["reading-5", "reading-6", "reading-7", "reading-8"], "Reading (Parts 5–8)"],
      [["uoe-2", "reading-6"], "Parts 2, 6"],
    ];

    // Act
    const out = casos.map(([p]) => partsLabel(p));

    // Assert
    expect(out).toEqual(casos.map(([, l]) => l));
  });

  it("minutes: redondea los segundos a minutos, incluido el borde de 0", () => {
    // Arrange
    const entradas = [0, 89, 90, 5400];

    // Act
    const out = entradas.map(minutes);

    // Assert
    expect(out).toEqual(["0 min", "1 min", "2 min", "90 min"]);
  });

  it("shortDate: formatea una fecha SQLite (UTC) en en-GB", () => {
    // Arrange
    const iso = "2025-03-05 10:00:00";

    // Act
    const out = shortDate(iso);

    // Assert
    expect(out).toBe("5 Mar 2025");
  });

  it("mockOverall: devuelve null cuando el simulacro no tiene ninguna sección", () => {
    // Arrange
    const m = { ...base };

    // Act
    const out = mockOverall(m);

    // Assert
    expect(out).toBeNull();
  });

  it("mockOverall: cuenta solo las secciones presentes y promedia sus notas", () => {
    // Arrange
    const m = { ...base, readingRaw: 20, readingScale: 180, uoeRaw: 10, uoeScale: 190 };

    // Act
    const out = mockOverall(m);

    // Assert
    expect(out?.count).toBe(2);
    expect(out?.score).toBe(185);
  });

  it("mockOverall: ignora la escala de una sección si su raw es null", () => {
    // Arrange
    const m = { ...base, readingRaw: null, readingScale: 200, uoeRaw: 10, uoeScale: 190 };

    // Act
    const out = mockOverall(m);

    // Assert
    expect(out?.count).toBe(1);
    expect(out?.score).toBe(190);
  });
});
