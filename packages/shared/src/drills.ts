/**
 * Repasos («drills»): tandas de preguntas sueltas para practicar lo que más fallas.
 *
 * Cada pregunta es un ítem de Use of English (Parts 1–4) con su frase de contexto (`prompt`, con `___` donde va
 * la respuesta). Sale de tus fallos, de ejercicios de tu biblioteca del mismo tema o la escribe Claude.
 */
import { z } from "zod";
import { OptionKey, Uoe1Item, Uoe2Item, Uoe3Item, Uoe4Item, type ExerciseContent } from "./schema.ts";
import { gradeExercise, type ItemResult } from "./grading.ts";
import type { Tag } from "./tags.ts";

export const DRILL_PARTS = ["uoe-1", "uoe-2", "uoe-3", "uoe-4"] as const;
export type DrillPart = (typeof DRILL_PARTS)[number];

const Prompt = z
  .string()
  .trim()
  .min(8)
  .max(600)
  .refine((s) => (s.match(/___/g) ?? []).length === 1, "the prompt needs exactly one ___ where the answer goes");
const Source = z.object({ exerciseId: z.number().int().positive(), number: z.number().int().positive() });
const Answer = z.string().trim().min(1).max(80);

/** Las mismas formas que en los ejercicios, pero con la clave obligatoria. */
export const DrillItem = z.discriminatedUnion("part", [
  z.object({ part: z.literal("uoe-1"), prompt: Prompt, item: Uoe1Item.extend({ answer: OptionKey }), source: Source.optional() }),
  z.object({ part: z.literal("uoe-2"), prompt: Prompt, item: Uoe2Item.extend({ accepted: z.array(Answer).min(1).max(8) }), source: Source.optional() }),
  z.object({ part: z.literal("uoe-3"), prompt: Prompt, item: Uoe3Item.extend({ accepted: z.array(Answer).min(1).max(8) }), source: Source.optional() }),
  z.object({
    part: z.literal("uoe-4"),
    /** En Part 4 la frase va en el propio ítem (sentence / before ___ after). */
    prompt: z.string().max(0).default(""),
    item: Uoe4Item.extend({ halves: z.tuple([z.array(Answer).min(1).max(8), z.array(Answer).min(1).max(8)]) }),
    source: Source.optional(),
  }),
]);
export type DrillItem = z.infer<typeof DrillItem>;

/** Corrige un ítem suelto con las mismas reglas que el ejercicio completo. */
export function gradeDrillItem(d: DrillItem, given: string): ItemResult {
  const content = { part: d.part, items: [{ ...d.item, number: 1 }] } as unknown as ExerciseContent;
  return gradeExercise(content, { "1": given }).items[0]!;
}

export type DrillKind = "mistakes" | "generated";
export type DrillStatus = "ready" | "processing" | "failed";
/** De dónde sale cada pregunta: un fallo tuyo, otro ejercicio del mismo tema o una frase nueva de Claude. */
export type DrillOrigin = "mistake" | "similar" | "new";

export interface DrillQuestion {
  index: number;
  part: DrillPart;
  origin: DrillOrigin;
  prompt: string;
  tags: Tag[];
  /** Part 1: opciones. Part 3: palabra raíz. Part 4: frase, palabra clave y la frase partida. */
  options?: Record<"A" | "B" | "C" | "D", string>;
  stem?: string;
  sentence?: string;
  keyword?: string;
  before?: string;
  after?: string;
  /** Ejercicio de origen (para revisarlo entero). */
  source?: { exerciseId: number; number: number; label: string };
  /** Solo cuando ya está contestada (si no, la clave no sale del servidor). */
  answer?: { given: string; result: ItemResult; explanation: string | null };
}

export interface DrillSummary {
  id: number;
  kind: DrillKind;
  title: string;
  tags: Tag[];
  status: DrillStatus;
  message: string | null;
  createdAt: string;
  finishedAt: string | null;
  total: number;
  answered: number;
  correct: number;
}

export interface DrillDTO extends DrillSummary {
  questions: DrillQuestion[];
}

export interface WeakSpot {
  tag: Tag;
  /** Preguntas cuya última respuesta tuya sigue mal. */
  open: number;
  answered: number;
  accuracy: number;
  /** Preguntas de la biblioteca de ese tema que aún no has hecho. */
  unseen: number;
}
