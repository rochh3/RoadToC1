import { describe, expect, it } from "vitest";
import {
  QUIZ_MODES,
  VOCAB_TOPICS,
  VOCAB_WORDS,
  VocabResultsBody,
  buildQuiz,
  checkTyped,
  exampleParts,
  hint,
  makeQuestion,
  nextBox,
  struggling,
  studyOrder,
  tooSimilar,
  vocabTopic,
  type VocabProgressMap,
} from "./vocab.ts";

/** Generador repetible para que los tests no dependan del azar. */
function seeded(seed = 42) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32;
    return s / 2 ** 32;
  };
}

const words = [...VOCAB_WORDS.values()];

describe("contenido del vocabulario", () => {
  it("[unit] los ids son únicos (el progreso se guarda con ellos)", () => {
    const total = VOCAB_TOPICS.reduce((a, t) => a + t.words.length, 0);
    expect(VOCAB_WORDS.size).toBe(total);
  });

  it("[unit] los temas destacados (salud, aeropuertos, sociedad, moda) van primero y con más palabras", () => {
    const featured = VOCAB_TOPICS.filter((t) => t.featured);
    expect(featured.map((t) => t.id)).toEqual(["health", "airport", "society", "fashion"]);
    expect(VOCAB_TOPICS.slice(0, 4)).toEqual(featured);
    for (const t of featured) expect(t.words.length).toBeGreaterThanOrEqual(40);
    for (const t of VOCAB_TOPICS.filter((x) => !x.featured)) expect(t.words.length).toBeGreaterThanOrEqual(15);
  });

  it.each(words.map((w) => [w.id, w] as const))("[unit] %s: ejemplo con la palabra marcada una sola vez y campos completos", (_id, w) => {
    expect(w.example.match(/\{/g)?.length).toBe(1);
    expect(w.example.match(/\}/g)?.length).toBe(1);
    const { target, before, after } = exampleParts(w.example);
    expect(target.trim()).toBe(target);
    expect(target.length).toBeGreaterThan(0);
    expect(`${before}${target}${after}`).not.toMatch(/[{}]/);
    expect(w.def).toMatch(/^[A-Z(].*\.$/);
    expect(w.es.trim()).not.toBe("");
    expect(w.pos).toMatch(/^(n|v|adj|adv|phr v|idiom|phrase|collocation)$/);
    // La respuesta escrita del hueco tiene que darse por buena.
    expect(checkTyped(w, target)).toBe(true);
  });

  it("[unit] cada tema tiene bastantes palabras distintas para inventar 3 trampas", () => {
    for (const t of VOCAB_TOPICS) {
      for (const w of t.words) expect(t.words.filter((x) => !tooSimilar(w, x)).length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("corrección del hueco", () => {
  const w = VOCAB_WORDS.get("health/diagnose")!;

  it("[unit] vale la forma de la frase y la del diccionario, sin mirar mayúsculas ni espacios", () => {
    expect(checkTyped(w, "diagnosed")).toBe(true);
    expect(checkTyped(w, "  DIAGNOSED ")).toBe(true);
    expect(checkTyped(w, "diagnose")).toBe(true);
  });

  it("[edge] vacío o parecido no vale", () => {
    expect(checkTyped(w, "")).toBe(false);
    expect(checkTyped(w, "   ")).toBe(false);
    expect(checkTyped(w, "diagnosis")).toBe(false);
  });

  it("[unit] los guiones cuentan como espacios", () => {
    const ot = VOCAB_WORDS.get("health/over-the-counter")!;
    expect(checkTyped(ot, "over the counter")).toBe(true);
  });

  it("[unit] la pista da la primera letra y la longitud de cada palabra", () => {
    expect(hint("diagnosed")).toBe("d________");
    expect(hint("jet lag")).toBe("j__ l__");
    expect(hint("over-the-counter")).toBe("o___-t__-c______");
  });
});

describe("ejercicios", () => {
  const health = vocabTopic("health")!.words;

  it.each(QUIZ_MODES)("[unit] modo %s: la respuesta correcta está entre las opciones y no hay repetidas", (mode) => {
    for (const w of health) {
      const q = makeQuestion(w, mode, health, seeded());
      if (mode === "gap") {
        expect(q.prompt.match(/___/g)?.length).toBe(1);
        expect(q.options).toBeUndefined();
        expect(q.hint).toBeTruthy();
        continue;
      }
      expect(q.options).toHaveLength(4);
      expect(q.options).toContain(q.answer);
      expect(new Set(q.options).size).toBe(4);
    }
  });

  it("[unit] el modo español no pone como trampa una palabra con la misma traducción", () => {
    const recover = VOCAB_WORDS.get("health/recover")!;
    for (let i = 0; i < 30; i++) {
      const q = makeQuestion(recover, "spanish", health, seeded(i));
      expect(q.options).not.toContain("get over");
    }
  });

  it("[unit] una tanda tiene 10 preguntas de palabras distintas; «mixed» alterna los modos", () => {
    const quiz = buildQuiz(health, "mixed", {}, { rng: seeded() });
    expect(quiz).toHaveLength(10);
    expect(new Set(quiz.map((q) => q.wordId)).size).toBe(10);
    expect(quiz.slice(0, 4).map((q) => q.mode)).toEqual([...QUIZ_MODES]);
  });

  it("[edge] un repaso con pocas palabras usa trampas de otros temas", () => {
    const few = health.slice(0, 2);
    const quiz = buildQuiz(few, "meaning", {}, { rng: seeded() });
    expect(quiz).toHaveLength(2);
    for (const q of quiz) expect(q.options).toHaveLength(4);
  });

  it("[unit] primero las que fallas, luego las nuevas, al final las dominadas", () => {
    const [a, b, c] = health;
    const progress: VocabProgressMap = {
      [a!.id]: { box: 3, seen: 5, correct: 5, wrong: 0, lastSeen: "" },
      [b!.id]: { box: 0, seen: 2, correct: 0, wrong: 2, lastSeen: "" },
    };
    const order = studyOrder([a!, b!, c!], progress, seeded());
    expect(order.map((w) => w.id)).toEqual([b!.id, c!.id, a!.id]);
    expect(struggling(progress).map((w) => w.id)).toEqual([b!.id]);
  });
});

describe("progreso", () => {
  it("[unit] acertar sube una caja (hasta 3); fallar vuelve a 0", () => {
    expect(nextBox(0, true)).toBe(1);
    expect(nextBox(3, true)).toBe(3);
    expect(nextBox(2, false)).toBe(0);
  });

  it("[security] solo acepta palabras que existen y nada de campos de más", () => {
    expect(VocabResultsBody.safeParse({ results: [{ id: "health/diagnose", ok: true, source: "card" }] }).success).toBe(true);
    expect(VocabResultsBody.safeParse({ results: [{ id: "health/nope", ok: true, source: "card" }] }).success).toBe(false);
    expect(VocabResultsBody.safeParse({ results: [{ id: "health/diagnose", ok: true, source: "card", box: 3 }] }).success).toBe(false);
    expect(VocabResultsBody.safeParse({ results: [] }).success).toBe(false);
    expect(VocabResultsBody.safeParse({ results: Array(201).fill({ id: "health/diagnose", ok: true, source: "quiz" }) }).success).toBe(false);
  });
});
