/**
 * Catálogo de partes del examen. Es la única fuente de verdad para nombres, número de preguntas y puntuación:
 * la usan el front (navegación, cabeceras), el servidor (validación) y las herramientas MCP (get_schema).
 */

export const PART_IDS = [
  "uoe-1",
  "uoe-2",
  "uoe-3",
  "uoe-4",
  "reading-5",
  "reading-6",
  "reading-7",
  "reading-8",
] as const;

export type PartId = (typeof PART_IDS)[number];

export interface PartInfo {
  id: PartId;
  paper: "Reading and Use of English";
  section: "Use of English" | "Reading";
  number: number;
  name: string;
  /** Qué se evalúa, en una línea, para la portada de la parte. */
  focus: string;
  /** Primera y última pregunta en el examen real (Part 2 = 9–16). */
  questions: [number, number];
  marksPerItem: number;
  /** Minutos orientativos dentro de los 90 del paper. */
  suggestedMinutes: number;
  /** Disponible en la app (el resto se activa en fases posteriores). */
  enabled: boolean;
}

export const PARTS: Record<PartId, PartInfo> = {
  "uoe-1": {
    id: "uoe-1",
    paper: "Reading and Use of English",
    section: "Use of English",
    number: 1,
    name: "Multiple-choice cloze",
    focus: "Vocabulary: collocations, fixed phrases, phrasal verbs and shades of meaning.",
    questions: [1, 8],
    marksPerItem: 1,
    suggestedMinutes: 8,
    enabled: true,
  },
  "uoe-2": {
    id: "uoe-2",
    paper: "Reading and Use of English",
    section: "Use of English",
    number: 2,
    name: "Open cloze",
    focus: "Grammar and structure: one word per gap, no options given.",
    questions: [9, 16],
    marksPerItem: 1,
    suggestedMinutes: 8,
    enabled: true,
  },
  "uoe-3": {
    id: "uoe-3",
    paper: "Reading and Use of English",
    section: "Use of English",
    number: 3,
    name: "Word formation",
    focus: "Affixes, compounds and changes of word class from a given stem.",
    questions: [17, 24],
    marksPerItem: 1,
    suggestedMinutes: 8,
    enabled: true,
  },
  "uoe-4": {
    id: "uoe-4",
    paper: "Reading and Use of English",
    section: "Use of English",
    number: 4,
    name: "Key word transformation",
    focus: "Rephrase a sentence in three to six words using a given key word.",
    questions: [25, 30],
    marksPerItem: 2,
    suggestedMinutes: 10,
    enabled: true,
  },
  "reading-5": {
    id: "reading-5",
    paper: "Reading and Use of English",
    section: "Reading",
    number: 5,
    name: "Multiple choice",
    focus: "Detail, opinion, attitude and implication in a long text.",
    questions: [31, 36],
    marksPerItem: 2,
    suggestedMinutes: 14,
    enabled: true,
  },
  "reading-6": {
    id: "reading-6",
    paper: "Reading and Use of English",
    section: "Reading",
    number: 6,
    name: "Cross-text multiple matching",
    focus: "Compare opinions and attitudes across four short texts.",
    questions: [37, 40],
    marksPerItem: 2,
    suggestedMinutes: 12,
    enabled: true,
  },
  "reading-7": {
    id: "reading-7",
    paper: "Reading and Use of English",
    section: "Reading",
    number: 7,
    name: "Gapped text",
    focus: "Text structure, cohesion and coherence: place the missing paragraphs.",
    questions: [41, 46],
    marksPerItem: 2,
    suggestedMinutes: 14,
    enabled: true,
  },
  "reading-8": {
    id: "reading-8",
    paper: "Reading and Use of English",
    section: "Reading",
    number: 8,
    name: "Multiple matching",
    focus: "Locate specific information and detail across sections of a text.",
    questions: [47, 56],
    marksPerItem: 1,
    suggestedMinutes: 16,
    enabled: true,
  },
};

export const isPartId = (v: unknown): v is PartId =>
  typeof v === "string" && (PART_IDS as readonly string[]).includes(v);
