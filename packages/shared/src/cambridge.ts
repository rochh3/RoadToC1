/**
 * Conversión a la Cambridge English Scale para C1 Advanced.
 *
 * Fuente: Cambridge Assessment English, "Converting practice test scores to Cambridge English Scale scores"
 * (actualización de 2023; mismas cifras que la guía de 2015 para Advanced). Las tablas solo dan los puntos
 * 142/160/180/200; entre ellos se interpola linealmente y la puntuación máxima corresponde a 210, el techo que
 * se reporta para C1 Advanced. Es una ESTIMACIÓN orientativa, como advierte la propia guía.
 */
import type { PartId } from "./parts.ts";

export type SectionId = "reading" | "useOfEnglish" | "writing" | "listening" | "speaking";

export interface SectionInfo {
  id: SectionId;
  name: string;
  max: number;
  /** [nota bruta, escala] en orden creciente. */
  anchors: [number, number][];
  /** Partes del Reading & Use of English que suman a esta sección. */
  parts?: PartId[];
  note: string;
}

export const SECTIONS: Record<SectionId, SectionInfo> = {
  reading: {
    id: "reading",
    name: "Reading",
    max: 50,
    anchors: [
      [17, 142],
      [23, 160],
      [32, 180],
      [43, 200],
      [50, 210],
    ],
    parts: ["uoe-1", "reading-5", "reading-6", "reading-7", "reading-8"],
    note: "Parts 1, 5, 6, 7 and 8 of Reading and Use of English",
  },
  useOfEnglish: {
    id: "useOfEnglish",
    name: "Use of English",
    max: 28,
    anchors: [
      [8, 142],
      [11, 160],
      [16, 180],
      [23, 200],
      [28, 210],
    ],
    parts: ["uoe-2", "uoe-3", "uoe-4"],
    note: "Parts 2, 3 and 4 of Reading and Use of English",
  },
  writing: {
    id: "writing",
    name: "Writing",
    max: 40,
    anchors: [
      [10, 142],
      [16, 160],
      [24, 180],
      [34, 200],
      [40, 210],
    ],
    note: "Two tasks, up to 20 marks each",
  },
  listening: {
    id: "listening",
    name: "Listening",
    max: 30,
    anchors: [
      [11, 142],
      [13, 160],
      [18, 180],
      [26, 200],
      [30, 210],
    ],
    note: "30 questions, 1 mark each",
  },
  speaking: {
    id: "speaking",
    name: "Speaking",
    max: 75,
    anchors: [
      [17, 142],
      [30, 160],
      [45, 180],
      [66, 200],
      [75, 210],
    ],
    note: "Examiner marks out of 75",
  },
};

export const SECTION_IDS = Object.keys(SECTIONS) as SectionId[];

/** Puntos máximos de cada parte del Reading & Use of English en el examen real. */
export const PART_MAX_MARKS: Record<PartId, number> = {
  "uoe-1": 8,
  "uoe-2": 8,
  "uoe-3": 8,
  "uoe-4": 12,
  "reading-5": 12,
  "reading-6": 8,
  "reading-7": 12,
  "reading-8": 10,
};

export const sectionOfPart = (p: PartId): "reading" | "useOfEnglish" => (SECTIONS.reading.parts!.includes(p) ? "reading" : "useOfEnglish");

/** Nota bruta → escala. `null` si queda por debajo de 142 (Cambridge no la reporta para Advanced). */
export function toScale(section: SectionId, raw: number): number | null {
  const a = SECTIONS[section].anchors;
  const r = Math.max(0, Math.min(raw, SECTIONS[section].max));
  if (r < a[0]![0]) return null;
  for (let i = 1; i < a.length; i++) {
    const [r0, s0] = a[i - 1]!;
    const [r1, s1] = a[i]!;
    if (r <= r1) return Math.round(s0 + ((r - r0) / (r1 - r0)) * (s1 - s0));
  }
  return a[a.length - 1]![1];
}

export interface Band {
  label: string;
  cefr: string;
  /** Mínimo de la banda en la escala. */
  min: number;
  certificate: boolean;
}

export const BANDS: Band[] = [
  { label: "Grade A", cefr: "C2", min: 200, certificate: true },
  { label: "Grade B", cefr: "C1", min: 193, certificate: true },
  { label: "Grade C", cefr: "C1", min: 180, certificate: true },
  { label: "Level B2", cefr: "B2", min: 160, certificate: true },
  { label: "Below B2", cefr: "—", min: 142, certificate: false },
];

export function bandOf(score: number | null): Band {
  if (score === null) return { label: "Not reported", cefr: "—", min: 0, certificate: false };
  return BANDS.find((b) => score >= b.min) ?? BANDS[BANDS.length - 1]!;
}

/** Nota global: media de las cinco secciones, redondeada (las no reportadas cuentan como 142, el mínimo). */
export function overallScore(scores: (number | null)[]): number | null {
  if (scores.length === 0) return null;
  return Math.round(scores.reduce<number>((a, s) => a + (s ?? 142), 0) / scores.length);
}

/**
 * Proyección de una sección a partir de la práctica: con el acierto medio de cada parte hecha, se estima la nota
 * bruta de la sección completa (si faltan partes, se extrapola desde las que hay).
 */
export function projectSection(section: "reading" | "useOfEnglish", accuracyByPart: Partial<Record<PartId, number>>) {
  const parts = SECTIONS[section].parts!;
  const done = parts.filter((p) => accuracyByPart[p] !== undefined);
  if (done.length === 0) return null;
  const marks = done.reduce((a, p) => a + (accuracyByPart[p]! / 100) * PART_MAX_MARKS[p], 0);
  const max = done.reduce((a, p) => a + PART_MAX_MARKS[p], 0);
  const raw = (marks / max) * SECTIONS[section].max;
  return {
    raw: Math.round(raw * 10) / 10,
    score: toScale(section, raw),
    coverage: done.length / parts.length,
    partsDone: done,
    partsMissing: parts.filter((p) => !done.includes(p)),
  };
}

// ── Desglose por partes (para la calculadora) ────────────────────────────────

export interface SectionPart {
  key: string;
  label: string;
  detail: string;
  max: number;
}

/** Partes de cada sección y sus puntos máximos. Speaking no se puntúa por partes (nota global del examinador). */
export const SECTION_PARTS: Partial<Record<SectionId, SectionPart[]>> = {
  reading: [
    { key: "p1", label: "Part 1", detail: "Multiple-choice cloze · 8 × 1", max: 8 },
    { key: "p5", label: "Part 5", detail: "Multiple choice · 6 × 2", max: 12 },
    { key: "p6", label: "Part 6", detail: "Cross-text matching · 4 × 2", max: 8 },
    { key: "p7", label: "Part 7", detail: "Gapped text · 6 × 2", max: 12 },
    { key: "p8", label: "Part 8", detail: "Multiple matching · 10 × 1", max: 10 },
  ],
  useOfEnglish: [
    { key: "p2", label: "Part 2", detail: "Open cloze · 8 × 1", max: 8 },
    { key: "p3", label: "Part 3", detail: "Word formation · 8 × 1", max: 8 },
    { key: "p4", label: "Part 4", detail: "Key word transformation · 6 × 2", max: 12 },
  ],
  writing: [
    { key: "t1", label: "Part 1", detail: "Essay · up to 20", max: 20 },
    { key: "t2", label: "Part 2", detail: "Choice of task · up to 20", max: 20 },
  ],
  listening: [
    { key: "l1", label: "Part 1", detail: "Multiple choice · 6", max: 6 },
    { key: "l2", label: "Part 2", detail: "Sentence completion · 8", max: 8 },
    { key: "l3", label: "Part 3", detail: "Multiple choice · 6", max: 6 },
    { key: "l4", label: "Part 4", detail: "Multiple matching · 10", max: 10 },
  ],
};

/**
 * Nota bruta de una sección a partir de las partes rellenadas. Si faltan partes, se proyecta proporcionalmente
 * desde las que hay (misma idea que el examen: el peso de cada parte es su máximo).
 */
export function rawFromParts(section: SectionId, values: Record<string, number | undefined>) {
  const parts = SECTION_PARTS[section];
  if (!parts) return null;
  const done = parts.filter((p) => values[p.key] !== undefined);
  if (done.length === 0) return null;
  const marks = done.reduce((a, p) => a + Math.min(p.max, Math.max(0, values[p.key]!)), 0);
  const max = done.reduce((a, p) => a + p.max, 0);
  return {
    raw: Math.round((marks / max) * SECTIONS[section].max * 10) / 10,
    partial: done.length < parts.length,
    done: done.map((p) => p.label),
  };
}

/** Nota global estimada con las secciones que haya (media de las rellenadas). */
export function estimateOverall(scores: (number | null)[]): { score: number; count: number } | null {
  if (scores.length === 0) return null;
  return { score: overallScore(scores)!, count: scores.length };
}

/** Texto corto de la banda: "B2", "C1 · Grade C", "C2 · Grade A", "Below B2 (not reported)". */
export function bandLabel(score: number | null): string {
  const b = bandOf(score);
  if (b.cefr === "—") return score === null ? "Below B2 (not reported)" : "Below B2";
  return b.label === "Level B2" ? "B2" : `${b.cefr} · ${b.label}`;
}
