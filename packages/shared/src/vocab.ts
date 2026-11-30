/**
 * Vocabulario por temas del C1: tarjetas para memorizar y ejercicios de significado.
 *
 * Las palabras vienen de `vocab/` (contenido fijo, escrito a mano). Cada ejemplo marca entre llaves la forma
 * exacta de la palabra que aparece en la frase («She was {diagnosed} with…»): es la respuesta del ejercicio de
 * completar huecos.
 */
import { z } from "zod";
import { normalize } from "./grading.ts";
import { VOCAB_SOURCES, type RawWord } from "./vocab/index.ts";

export interface VocabWord {
  /** `<tema>/<palabra-en-slug>`, estable entre versiones (el progreso se guarda con él). */
  id: string;
  topic: string;
  term: string;
  /** Categoría gramatical abreviada: n, v, adj, adv, phr v, idiom, phrase, collocation. */
  pos: string;
  /** Definición en inglés sencillo. */
  def: string;
  /** Traducción al español. */
  es: string;
  /** Frase de ejemplo con la palabra entre llaves. */
  example: string;
}

export interface VocabTopic {
  id: string;
  name: string;
  /** Nombre en español. */
  es: string;
  blurb: string;
  /** Los temas destacados salen primero y con más palabras. */
  featured: boolean;
  words: VocabWord[];
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const toWord = (topic: string) => ([term, pos, def, es, example]: RawWord): VocabWord => ({
  id: `${topic}/${slug(term)}`,
  topic,
  term,
  pos,
  def,
  es,
  example,
});

export const VOCAB_TOPICS: VocabTopic[] = VOCAB_SOURCES.map((s) => ({
  id: s.id,
  name: s.name,
  es: s.es,
  blurb: s.blurb,
  featured: s.featured,
  words: s.words.map(toWord(s.id)),
}));

export const VOCAB_WORDS: ReadonlyMap<string, VocabWord> = new Map(VOCAB_TOPICS.flatMap((t) => t.words.map((w) => [w.id, w])));

export function vocabTopic(id: string): VocabTopic | undefined {
  return VOCAB_TOPICS.find((t) => t.id === id);
}

/** Parte la frase de ejemplo en lo que va antes, la palabra y lo que va después. */
export function exampleParts(example: string): { before: string; target: string; after: string } {
  const m = /^(.*?)\{([^{}]+)\}(.*)$/s.exec(example);
  if (!m) return { before: example, target: "", after: "" };
  return { before: m[1]!, target: m[2]!, after: m[3]! };
}

/** Respuesta escrita: vale la forma de la frase o la palabra del diccionario, sin mirar mayúsculas ni guiones. */
export function checkTyped(word: VocabWord, given: string): boolean {
  const norm = (s: string) => normalize(s.replace(/[-‐–]/g, " ")).replace(/\s+/g, " ");
  const g = norm(given);
  if (!g) return false;
  return [exampleParts(word.example).target, word.term].some((a) => norm(a) === g);
}

/** Pista para el hueco: primera letra y longitud de cada palabra («d_______ w___»). */
export function hint(target: string): string {
  return target
    .split(/(\s+|-)/)
    .map((p) => (/^\s+$|^-$/.test(p) || !p ? p : p[0] + "_".repeat(Math.max(0, p.length - 1))))
    .join("");
}

// ── Progreso ──────────────────────────────────────────────────────────────────

/**
 * Caja de Leitner: 0 = aprendiendo, 1 = la sabes una vez, 2 = aprendida, 3 = dominada.
 * «La sé» en una tarjeta o un acierto suben una caja; «Aún no» o un fallo la devuelven a 0.
 */
export const LEARNED_BOX = 2;
export const MAX_BOX = 3;

export interface VocabProgress {
  box: number;
  seen: number;
  correct: number;
  wrong: number;
  lastSeen: string;
}
export type VocabProgressMap = Partial<Record<string, VocabProgress>>;

export const VocabResult = z
  .object({
    id: z.string().max(120).refine((id) => VOCAB_WORDS.has(id), "unknown word"),
    /** Tarjeta: true = «la sé», false = «aún no». Ejercicio: acierto o fallo. */
    ok: z.boolean(),
    source: z.enum(["card", "quiz"]),
  })
  .strict();
export type VocabResult = z.infer<typeof VocabResult>;

export const VocabResultsBody = z.object({ results: z.array(VocabResult).min(1).max(200) }).strict();
export type VocabResultsBody = z.infer<typeof VocabResultsBody>;

export function nextBox(box: number, ok: boolean): number {
  return ok ? Math.min(MAX_BOX, box + 1) : 0;
}

export function isLearned(p: VocabProgress | undefined): boolean {
  return !!p && p.box >= LEARNED_BOX;
}

/** Palabras que conviene repasar: las que has fallado o marcado «aún no» y no has vuelto a acertar. */
export function struggling(progress: VocabProgressMap): VocabWord[] {
  return [...VOCAB_WORDS.values()].filter((w) => {
    const p = progress[w.id];
    return !!p && p.box === 0 && p.wrong > 0;
  });
}

// ── Ejercicios ────────────────────────────────────────────────────────────────

export const QUIZ_MODES = ["meaning", "word", "gap", "spanish"] as const;
export type QuizMode = (typeof QUIZ_MODES)[number];

export const QUIZ_MODE_INFO: Record<QuizMode, { name: string; instruction: string; blurb: string }> = {
  meaning: {
    name: "Meaning",
    instruction: "Choose the definition that matches the word.",
    blurb: "See a word, pick its definition.",
  },
  word: {
    name: "Word from definition",
    instruction: "Choose the word that matches the definition.",
    blurb: "See a definition, pick the word.",
  },
  gap: {
    name: "Complete the sentence",
    instruction: "Write the missing word or phrase. The first letter of each word is given.",
    blurb: "Write the word in context — the hardest one.",
  },
  spanish: {
    name: "From Spanish",
    instruction: "Choose the English word or phrase for the Spanish.",
    blurb: "See it in Spanish, pick the English.",
  },
};

export interface QuizQuestion {
  wordId: string;
  mode: QuizMode;
  /** Lo que se enseña: la palabra, la definición, la frase con ___ o el español. */
  prompt: string;
  /** Opciones de respuesta (las de elección múltiple). */
  options?: string[];
  /** Respuesta correcta tal como aparece en las opciones (o la forma de la frase en «gap»). */
  answer: string;
  /** Solo en «gap»: la pista de letras. */
  hint?: string;
}

export type Rng = () => number;

export function shuffle<T>(xs: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * Orden de estudio: primero las que fallas, luego las que nunca has visto, luego las que aún no tienes aprendidas
 * y al final las dominadas. Dentro de cada grupo, al azar.
 */
export function studyOrder(words: readonly VocabWord[], progress: VocabProgressMap, rng: Rng = Math.random): VocabWord[] {
  const rank = (w: VocabWord) => {
    const p = progress[w.id];
    if (!p) return 1;
    if (p.box === 0 && p.wrong > 0) return 0;
    if (p.box < LEARNED_BOX) return 2;
    return 3 + p.box;
  };
  return shuffle(words, rng)
    .map((w, i) => ({ w, i, r: rank(w) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.w);
}

/** Las traducciones de una entrada, sin los paréntesis: «recuperarse, superar (algo)» → [recuperarse, superar]. */
function esParts(es: string): string[] {
  return es
    .replace(/\([^)]*\)/g, "")
    .split(/[,/]/)
    .map((p) => normalize(p))
    .filter(Boolean);
}

/** Dos palabras que comparten traducción (recover / get over → «recuperarse») no pueden ser una la trampa de la otra. */
export function tooSimilar(a: VocabWord, b: VocabWord): boolean {
  if (a.id === b.id || normalize(a.term) === normalize(b.term) || a.def === b.def) return true;
  const ea = esParts(a.es);
  return esParts(b.es).some((p) => ea.some((q) => q === p || q.split(" ").includes(p) || p.split(" ").includes(q)));
}

function distractors(word: VocabWord, pool: readonly VocabWord[], n: number, rng: Rng): VocabWord[] {
  const others = pool.filter((w) => !tooSimilar(word, w));
  // Mejor de la misma categoría gramatical: así no se adivina por la forma.
  const same = shuffle(others.filter((w) => w.pos === word.pos), rng);
  const rest = shuffle(others.filter((w) => w.pos !== word.pos), rng);
  return [...same, ...rest].slice(0, n);
}

export function makeQuestion(word: VocabWord, mode: QuizMode, pool: readonly VocabWord[], rng: Rng = Math.random): QuizQuestion {
  if (mode === "gap") {
    const { before, target, after } = exampleParts(word.example);
    return { wordId: word.id, mode, prompt: `${before}___${after}`, answer: target, hint: hint(target) };
  }
  const wrong = distractors(word, pool, 3, rng);
  const field = mode === "meaning" ? "def" : "term";
  const options = shuffle([word, ...wrong], rng).map((w) => w[field]);
  const prompt = mode === "meaning" ? word.term : mode === "word" ? word.def : word.es;
  return { wordId: word.id, mode, prompt, options, answer: word[field] };
}

export const QUIZ_LENGTH = 10;

/**
 * Una tanda de ejercicios de un modo («mixed» alterna los cuatro). Las opciones falsas salen del mismo tema;
 * si el tema es pequeño, se completan con palabras de otros temas.
 */
export function buildQuiz(
  words: readonly VocabWord[],
  mode: QuizMode | "mixed",
  progress: VocabProgressMap = {},
  { count = QUIZ_LENGTH, rng = Math.random }: { count?: number; rng?: Rng } = {},
): QuizQuestion[] {
  const chosen = studyOrder(words, progress, rng).slice(0, count);
  const all = [...VOCAB_WORDS.values()];
  return chosen.map((w, i) => {
    const sameTopic = words.filter((x) => x.topic === w.topic);
    const pool = sameTopic.length >= 8 ? sameTopic : [...sameTopic, ...all.filter((x) => x.topic !== w.topic)];
    const m = mode === "mixed" ? QUIZ_MODES[i % QUIZ_MODES.length]! : mode;
    return makeQuestion(w, m, pool, rng);
  });
}

export function isQuizMode(v: unknown): v is QuizMode {
  return typeof v === "string" && (QUIZ_MODES as readonly string[]).includes(v);
}
