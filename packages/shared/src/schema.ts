import { z } from "zod";
import { TAG_KEYS } from "./tags.ts";

/**
 * Esquema de los ejercicios. Valida lo que entrega Claude por MCP, lo que guarda el servidor y lo que pinta el
 * front. Las respuestas van dentro de cada ítem y son opcionales: un ejercicio sin clave se puede hacer igual.
 *
 * Textos con huecos: el hueco de la pregunta N se escribe `[[N]]` dentro de `text` (el ejemplo es `[[0]]`).
 * Párrafos separados por una línea en blanco.
 */

const Tags = z.array(z.enum(TAG_KEYS)).max(3).default([]);
const Explanation = z.string().trim().max(1200).optional();
const Answer = z.string().trim().min(1).max(80);

/** Varias respuestas válidas para un mismo hueco ("whereby" / "in which"). */
const Accepted = z.array(Answer).min(1).max(8);

const Example = z.object({
  answer: z.string().trim().min(1).max(80),
  /** Solo en Part 1: las opciones del ejemplo. */
  options: z.tuple([z.string(), z.string(), z.string(), z.string()]).optional(),
});

const Base = {
  title: z.string().trim().min(1).max(140),
  /** Instrucciones tal cual en el PDF; si faltan, el front usa las genéricas de la parte. */
  instructions: z.string().trim().max(600).optional(),
  source: z
    .object({
      file: z.string().max(200).optional(),
      page: z.number().int().positive().optional(),
    })
    .optional(),
};

const GapText = z
  .string()
  .min(40)
  .max(8000)
  .refine((t) => /\[\[\d{1,2}\]\]/.test(t), "El texto debe contener huecos [[N]]");

// ── Use of English ────────────────────────────────────────────────────────────

export const OptionKey = z.enum(["A", "B", "C", "D"]);
export type OptionKey = z.infer<typeof OptionKey>;

export const Uoe1Item = z.object({
  number: z.number().int().min(1).max(99),
  options: z.object({ A: Answer, B: Answer, C: Answer, D: Answer }),
  answer: OptionKey.optional(),
  tags: Tags,
  explanation: Explanation,
});

export const Uoe2Item = z.object({
  number: z.number().int().min(1).max(99),
  accepted: Accepted.optional(),
  tags: Tags,
  explanation: Explanation,
});

export const Uoe3Item = z.object({
  number: z.number().int().min(1).max(99),
  /** La palabra raíz que aparece a la derecha del texto, en mayúsculas en el examen. */
  stem: z.string().trim().min(2).max(30),
  accepted: Accepted.optional(),
  tags: Tags,
  explanation: Explanation,
});

export const Uoe4Item = z.object({
  number: z.number().int().min(1).max(99),
  sentence: z.string().trim().min(5).max(300),
  keyword: z.string().trim().min(1).max(20),
  /** Segunda frase partida por el hueco: `before ____ after`. */
  before: z.string().trim().max(300),
  after: z.string().trim().max(300),
  /**
   * La clave oficial puntúa por mitades (1 + 1). Cada mitad admite variantes.
   * Ej.: [["so much in demand"], ["that"]]
   */
  halves: z.tuple([Accepted, Accepted]).optional(),
  tags: Tags,
  explanation: Explanation,
});

export const Uoe1Content = z.object({
  part: z.literal("uoe-1"),
  ...Base,
  text: GapText,
  example: Example.optional(),
  items: z.array(Uoe1Item).min(1).max(12),
});

export const Uoe2Content = z.object({
  part: z.literal("uoe-2"),
  ...Base,
  text: GapText,
  example: Example.optional(),
  items: z.array(Uoe2Item).min(1).max(12),
});

export const Uoe3Content = z.object({
  part: z.literal("uoe-3"),
  ...Base,
  text: GapText,
  example: Example.extend({ stem: z.string().optional() }).optional(),
  items: z.array(Uoe3Item).min(1).max(12),
});

export const Uoe4Content = z.object({
  part: z.literal("uoe-4"),
  ...Base,
  example: Uoe4Item.omit({ number: true, tags: true, explanation: true, halves: true })
    .extend({ answer: z.string() })
    .optional(),
  items: z.array(Uoe4Item).min(1).max(10),
});

// ── Reading ───────────────────────────────────────────────────────────────────

const Letter = z.enum(["A", "B", "C", "D", "E", "F", "G", "H"]);
const Prose = z.string().trim().min(20).max(12000);

/** Texto o sección con letra (Parts 6 y 8: A–D/E; Part 7: párrafos A–G). */
export const Section = z.object({
  key: Letter,
  title: z.string().trim().max(160).optional(),
  text: Prose,
});

export const Reading5Item = z.object({
  number: z.number().int().min(1).max(99),
  question: z.string().trim().min(3).max(500),
  options: z.object({ A: z.string().trim().min(1).max(400), B: z.string().trim().min(1).max(400), C: z.string().trim().min(1).max(400), D: z.string().trim().min(1).max(400) }),
  answer: OptionKey.optional(),
  tags: Tags,
  explanation: Explanation,
});

export const MatchingItem = z.object({
  number: z.number().int().min(1).max(99),
  /** Part 6: "Which reviewer…"; Part 8: "In which section does the writer…". */
  question: z.string().trim().min(3).max(500),
  answer: Letter.optional(),
  tags: Tags,
  explanation: Explanation,
});

export const Reading7Item = z.object({
  number: z.number().int().min(1).max(99),
  answer: Letter.optional(),
  tags: Tags,
  explanation: Explanation,
});

export const Reading5Content = z.object({
  part: z.literal("reading-5"),
  ...Base,
  text: Prose,
  items: z.array(Reading5Item).min(1).max(10),
});

export const Reading6Content = z.object({
  part: z.literal("reading-6"),
  ...Base,
  /** Normalmente cuatro textos A–D sobre el mismo tema. */
  sections: z.array(Section).min(2).max(6),
  items: z.array(MatchingItem).min(1).max(10),
});

export const Reading7Content = z.object({
  part: z.literal("reading-7"),
  ...Base,
  /** Texto con huecos [[41]]…[[46]] donde van los párrafos. */
  text: GapText,
  /** Párrafos A–G (uno sobra). */
  paragraphs: z.array(Section).min(2).max(8),
  items: z.array(Reading7Item).min(1).max(8),
});

export const Reading8Content = z.object({
  part: z.literal("reading-8"),
  ...Base,
  sections: z.array(Section).min(2).max(8),
  items: z.array(MatchingItem).min(1).max(15),
});

export const ExerciseContent = z
  .discriminatedUnion("part", [
    Uoe1Content,
    Uoe2Content,
    Uoe3Content,
    Uoe4Content,
    Reading5Content,
    Reading6Content,
    Reading7Content,
    Reading8Content,
  ])
  .superRefine((ex, ctx) => {
    // Números de pregunta únicos.
    const nums = ex.items.map((i) => i.number);
    if (new Set(nums).size !== nums.length) {
      ctx.addIssue({ code: "custom", message: "Números de pregunta repetidos", path: ["items"] });
    }
    // Las respuestas de matching / gapped text deben apuntar a una sección o párrafo que exista.
    const keys = "sections" in ex ? ex.sections.map((x) => x.key) : "paragraphs" in ex ? ex.paragraphs.map((x) => x.key) : null;
    if (keys) {
      if (new Set(keys).size !== keys.length) ctx.addIssue({ code: "custom", message: "Letras de sección repetidas", path: [] });
      for (const it of ex.items) {
        const ans = (it as { answer?: string }).answer;
        if (ans && !keys.includes(ans as never)) {
          ctx.addIssue({ code: "custom", message: `La respuesta ${ans} de la pregunta ${it.number} no es una sección`, path: ["items"] });
        }
      }
    }
    // En los textos con huecos, cada ítem tiene su [[N]] y no sobran huecos (Part 5 no lleva huecos).
    if ("text" in ex && ex.part !== "reading-5") {
      const gaps = [...ex.text.matchAll(/\[\[(\d{1,2})\]\]/g)].map((m) => Number(m[1])).filter((n) => n !== 0);
      const missing = nums.filter((n) => !gaps.includes(n));
      const extra = gaps.filter((n) => !nums.includes(n));
      if (missing.length) {
        ctx.addIssue({ code: "custom", message: `Faltan huecos en el texto: ${missing.join(", ")}`, path: ["text"] });
      }
      if (extra.length) {
        ctx.addIssue({ code: "custom", message: `Huecos sin pregunta: ${extra.join(", ")}`, path: ["text"] });
      }
    }
  });

export type ExerciseContent = z.infer<typeof ExerciseContent>;
export type Uoe1Content = z.infer<typeof Uoe1Content>;
export type Uoe2Content = z.infer<typeof Uoe2Content>;
export type Uoe3Content = z.infer<typeof Uoe3Content>;
export type Uoe4Content = z.infer<typeof Uoe4Content>;
export type Reading5Content = z.infer<typeof Reading5Content>;
export type Reading6Content = z.infer<typeof Reading6Content>;
export type Reading7Content = z.infer<typeof Reading7Content>;
export type Reading8Content = z.infer<typeof Reading8Content>;
export type SectionT = z.infer<typeof Section>;

/** Respuestas del alumno: número de pregunta → texto (o letra en Part 1). */
export const Responses = z.record(z.string().regex(/^\d{1,2}$/), z.string().max(200));
export type Responses = z.infer<typeof Responses>;

export const hasAnswerKey = (ex: ExerciseContent): boolean =>
  ex.items.every((i) => ("answer" in i && i.answer) || ("accepted" in i && i.accepted) || ("halves" in i && i.halves));
