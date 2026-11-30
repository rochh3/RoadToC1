/**
 * Acceso a datos de ejercicios e intentos. Lo usan la API HTTP y, más adelante, las herramientas MCP.
 */
import {
  ExerciseContent,
  PARTS,
  Responses,
  gradeExercise,
  hasAnswerKey,
  type AttemptDTO,
  type ExerciseDTO,
  type PartId,
} from "@roadtoc1/shared";
import { z } from "zod";
import type { DB } from "./db.ts";

export type ExerciseRecord = ExerciseDTO;
export type AttemptRecord = AttemptDTO;

export class NotFound extends Error {}
export class Conflict extends Error {}

type ExerciseRow = { id: number; part: PartId; number: number; title: string; content: string; has_key: number; is_sample: number };

const toExercise = (r: ExerciseRow): ExerciseRecord => ({
  id: r.id,
  part: r.part,
  number: r.number,
  title: r.title,
  content: ExerciseContent.parse(JSON.parse(r.content)),
  hasKey: !!r.has_key,
  isSample: !!r.is_sample,
});

/** Crea un ejercicio validado y le asigna el siguiente número de su parte (estable: cuenta también archivados). */
export function createExercise(db: DB, input: unknown, opts: { importId?: string; sample?: boolean } = {}): ExerciseRecord {
  const content = ExerciseContent.parse(input);
  db.exec("BEGIN IMMEDIATE");
  try {
    const { next } = db
      .prepare("SELECT COALESCE(MAX(number), 0) + 1 AS next FROM exercises WHERE part = ?")
      .get(content.part) as { next: number };
    const r = db
      .prepare(
        "INSERT INTO exercises(part, number, title, content, has_key, import_id, is_sample) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .run(content.part, next, content.title, JSON.stringify(content), hasAnswerKey(content) ? 1 : 0, opts.importId ?? null, opts.sample ? 1 : 0);
    db.exec("COMMIT");
    return getExercise(db, Number(r.lastInsertRowid));
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function getExercise(db: DB, id: number): ExerciseRecord {
  const r = db
    .prepare("SELECT id, part, number, title, content, has_key, is_sample FROM exercises WHERE id = ? AND archived_at IS NULL")
    .get(id) as ExerciseRow | undefined;
  if (!r) throw new NotFound(`exercise ${id}`);
  return toExercise(r);
}

/** Ejercicio anterior/siguiente dentro de la misma parte (para navegar sin volver a la lista). */
export function neighbours(db: DB, ex: ExerciseRecord) {
  const q = (op: "<" | ">", dir: "DESC" | "ASC") =>
    (db
      .prepare(`SELECT id FROM exercises WHERE part = ? AND archived_at IS NULL AND number ${op} ? ORDER BY number ${dir} LIMIT 1`)
      .get(ex.part, ex.number) as { id: number } | undefined)?.id ?? null;
  return { prev: q("<", "DESC"), next: q(">", "ASC") };
}

type AttemptRow = {
  id: number;
  exercise_id: number;
  started_at: string;
  submitted_at: string | null;
  duration_s: number | null;
  responses: string;
  flagged: string;
  highlights: string;
};

const Highlights = z.array(z.object({ b: z.string().max(40), s: z.number().int().min(0), e: z.number().int().min(0) })).max(300);

function toAttempt(db: DB, r: AttemptRow): AttemptRecord {
  const responses = Responses.parse(JSON.parse(r.responses));
  let result: AttemptDTO["result"] = null;
  if (r.submitted_at) result = gradeExercise(getExercise(db, r.exercise_id).content, responses);
  return {
    id: r.id,
    exerciseId: r.exercise_id,
    startedAt: r.started_at,
    submittedAt: r.submitted_at,
    durationS: r.duration_s,
    responses,
    flagged: JSON.parse(r.flagged) as number[],
    highlights: Highlights.catch([]).parse(JSON.parse(r.highlights)),
    result,
  };
}

export function getAttempt(db: DB, id: number): AttemptRecord {
  const r = db.prepare("SELECT * FROM attempts WHERE id = ?").get(id) as AttemptRow | undefined;
  if (!r) throw new NotFound(`attempt ${id}`);
  return toAttempt(db, r);
}

/** Retoma el intento sin entregar de ese ejercicio o abre uno nuevo. `fresh` fuerza uno nuevo (Try again). */
export function openAttempt(db: DB, exerciseId: number, fresh = false): AttemptRecord {
  getExercise(db, exerciseId);
  if (!fresh) {
    const open = db
      .prepare("SELECT * FROM attempts WHERE exercise_id = ? AND submitted_at IS NULL AND mock_id IS NULL ORDER BY id DESC LIMIT 1")
      .get(exerciseId) as AttemptRow | undefined;
    if (open) return toAttempt(db, open);
  } else {
    // Un intento abierto y vacío no sirve de nada: se descarta antes de abrir otro.
    db.prepare("DELETE FROM attempts WHERE exercise_id = ? AND submitted_at IS NULL AND mock_id IS NULL").run(exerciseId);
  }
  const r = db.prepare("INSERT INTO attempts(exercise_id) VALUES (?)").run(exerciseId);
  return getAttempt(db, Number(r.lastInsertRowid));
}

export function saveProgress(
  db: DB,
  id: number,
  input: { responses?: unknown; flagged?: unknown; durationS?: unknown; highlights?: unknown },
) {
  const a = getAttempt(db, id);
  if (input.highlights !== undefined) {
    db.prepare("UPDATE attempts SET highlights = ? WHERE id = ?").run(JSON.stringify(Highlights.parse(input.highlights)), id);
  }
  // Tras entregar solo se pueden cambiar los subrayados.
  if (a.submittedAt) {
    if (input.responses !== undefined) throw new Conflict("attempt already submitted");
    return;
  }
  if (input.responses === undefined) return;
  const responses = Responses.parse(input.responses);
  const flagged = Array.isArray(input.flagged) ? input.flagged.filter((n) => Number.isInteger(n)).slice(0, 60) : a.flagged;
  const duration = clampDuration(input.durationS) ?? a.durationS;
  db.prepare("UPDATE attempts SET responses = ?, flagged = ?, duration_s = ? WHERE id = ?").run(
    JSON.stringify(responses),
    JSON.stringify(flagged),
    duration,
    id,
  );
}

const clampDuration = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(Math.round(v), 6 * 3600)) : null;

/** Entrega: corrige, guarda una fila por pregunta (base de las estadísticas) y cierra el intento. */
export function submitAttempt(db: DB, id: number, input: { responses: unknown; durationS?: unknown }): AttemptRecord {
  const a = getAttempt(db, id);
  if (a.submittedAt) throw new Conflict("attempt already submitted");
  const ex = getExercise(db, a.exerciseId);
  const responses = Responses.parse(input.responses);
  const result = gradeExercise(ex.content, responses);
  const duration = clampDuration(input.durationS) ?? a.durationS;

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      "UPDATE attempts SET responses = ?, submitted_at = datetime('now'), duration_s = ?, points = ?, max_points = ?, graded = ? WHERE id = ?",
    ).run(JSON.stringify(responses), duration, result.points, result.maxPoints, result.graded ? 1 : 0, id);
    if (result.graded) {
      const ins = db.prepare(
        "INSERT INTO attempt_items(attempt_id, number, given, correct, points, max_points, tags) VALUES (?, ?, ?, ?, ?, ?, ?)",
      );
      for (const it of result.items) {
        ins.run(id, it.number, it.given, it.correct ? 1 : 0, it.points, it.maxPoints, JSON.stringify(it.tags));
      }
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return getAttempt(db, id);
}

export const partOf = (ex: ExerciseRecord) => PARTS[ex.part];
