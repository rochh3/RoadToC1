import type { ExerciseContent, Responses } from "./schema.ts";
import { PARTS } from "./parts.ts";

export interface ItemResult {
  number: number;
  given: string;
  correct: boolean;
  points: number;
  maxPoints: number;
  /** Respuestas aceptadas, para enseñarlas tras corregir. */
  expected: string[];
  tags: string[];
  /** Por qué se puntuó así cuando no es obvio (Part 4: nº de palabras, keyword cambiada…). */
  note?: string;
}

export interface GradeResult {
  graded: boolean;
  points: number;
  maxPoints: number;
  items: ItemResult[];
}

const APOSTROPHES = /[‘’ʼ`´]/g;

/** Normaliza para comparar: minúsculas, apóstrofos rectos, espacios simples, sin puntuación final. */
export function normalize(s: string): string {
  return s
    .normalize("NFKC")
    .replace(APOSTROPHES, "'")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;:!?]+$/, "")
    .trim();
}

/** Cuenta palabras como en el examen: las contracciones cuentan como dos (don't = do not). */
export function countWords(s: string): number {
  const n = normalize(s);
  if (!n) return 0;
  return n.split(" ").reduce((acc, w) => acc + (/[a-z]'(s|t|re|ve|ll|d|m)$/.test(w) ? 2 : 1), 0);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Busca `needle` como palabras completas a partir de `from`; devuelve dónde termina o -1. */
function findPhrase(haystack: string, needle: string, from: number): number {
  const re = new RegExp(`(^|\\s)${escapeRe(normalize(needle))}(?=\\s|$)`, "g");
  re.lastIndex = from;
  const m = re.exec(haystack);
  return m ? m.index + m[0].length : -1;
}

export function gradeExercise(ex: ExerciseContent, responses: Responses): GradeResult {
  const marks = PARTS[ex.part].marksPerItem;
  const items: ItemResult[] = [];

  for (const item of ex.items) {
    const given = responses[String(item.number)] ?? "";
    const base = { number: item.number, given, maxPoints: marks, tags: item.tags };

    if (ex.part === "uoe-1" || ex.part.startsWith("reading-")) {
      const it = item as { answer?: string };
      const expected = it.answer ? [it.answer] : [];
      const correct = !!it.answer && given.trim().toUpperCase() === it.answer;
      items.push({ ...base, expected, correct, points: correct ? marks : 0 });
    } else if (ex.part === "uoe-2" || ex.part === "uoe-3") {
      const it = item as { accepted?: string[] };
      const expected = it.accepted ?? [];
      const g = normalize(given);
      const correct = g !== "" && expected.some((a) => normalize(a) === g);
      items.push({ ...base, expected, correct, points: correct ? marks : 0 });
    } else {
      const it = item as (typeof ex.items)[number] & { keyword: string; halves?: [string[], string[]] };
      const halves = it.halves;
      const expected = halves ? combine(halves) : [];
      const g = normalize(given);
      const words = countWords(given);
      let points = 0;
      let note: string | undefined;
      if (!halves || !g) {
        points = 0;
      } else if (words < 3 || words > 6) {
        note = `Has usado ${words} palabras (deben ser entre 3 y 6).`;
      } else if (findPhrase(g, it.keyword, 0) === -1) {
        note = `Falta la palabra clave "${it.keyword.toUpperCase()}" sin cambiar.`;
      } else {
        let end1 = -1;
        for (const v of halves[0]) {
          end1 = findPhrase(g, v, 0);
          if (end1 !== -1) break;
        }
        const firstOk = end1 !== -1;
        const secondOk = halves[1].some((v) => findPhrase(g, v, firstOk ? end1 : 0) !== -1);
        points = (firstOk ? 1 : 0) + (secondOk ? 1 : 0);
        if (points === 1) note = firstOk ? "Primera mitad correcta; la segunda no." : "Segunda mitad correcta; la primera no.";
      }
      items.push({ ...base, expected, correct: points === marks, points, note });
    }
  }

  const graded = items.every((i) => i.expected.length > 0);
  return {
    graded,
    points: items.reduce((a, i) => a + i.points, 0),
    maxPoints: items.reduce((a, i) => a + i.maxPoints, 0),
    items,
  };
}

function combine([a, b]: [string[], string[]]): string[] {
  const out: string[] = [];
  for (const x of a) for (const y of b) out.push(`${x} ${y}`);
  return out.slice(0, 8);
}
