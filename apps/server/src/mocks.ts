/**
 * Simulacros: una selección de partes del Reading & Use of English hechas seguidas con cuenta atrás.
 * Cada parte es un intento normal (attempts.mock_id), así que cuenta también en las estadísticas.
 */
import {
  PARTS,
  PART_IDS,
  PART_MAX_MARKS,
  SECTIONS,
  isPartId,
  sectionOfPart,
  toScale,
  type MockDTO,
  type MockSummary,
  type PartId,
} from "@roadtoc1/shared";
import type { DB } from "./db.ts";
import { Conflict, NotFound, getAttempt, getExercise, submitAttempt } from "./repo.ts";

/** El paper completo dura 90 minutos; con menos partes, se suman los minutos orientativos de cada una. */
export const FULL_PAPER_S = 90 * 60;
/** Margen tras agotarse el tiempo para aceptar la entrega automática. */
const GRACE_S = 120;

type Row = {
  id: number;
  created_at: string;
  submitted_at: string | null;
  time_limit_s: number;
  duration_s: number | null;
  parts: string;
  reading_raw: number | null;
  uoe_raw: number | null;
  reading_scale: number | null;
  uoe_scale: number | null;
  writing_raw: number | null;
  listening_raw: number | null;
  speaking_raw: number | null;
};

type PartRef = { part: PartId; exerciseId: number; attemptId: number };

function row(db: DB, id: number): Row {
  const r = db.prepare("SELECT * FROM mocks WHERE id = ?").get(id) as Row | undefined;
  if (!r) throw new NotFound(`mock ${id}`);
  return r;
}

const summary = (r: Row): MockSummary => ({
  id: r.id,
  createdAt: r.created_at,
  submittedAt: r.submitted_at,
  timeLimitS: r.time_limit_s,
  durationS: r.duration_s,
  parts: (JSON.parse(r.parts) as PartRef[]).map((p) => p.part),
  readingRaw: r.reading_raw,
  uoeRaw: r.uoe_raw,
  readingScale: r.reading_scale,
  uoeScale: r.uoe_scale,
  writingRaw: r.writing_raw,
  listeningRaw: r.listening_raw,
  speakingRaw: r.speaking_raw,
});

export function listMocks(db: DB): MockSummary[] {
  return (db.prepare("SELECT * FROM mocks ORDER BY id DESC LIMIT 50").all() as Row[]).map(summary);
}

export function getMock(db: DB, id: number): MockDTO {
  const r = row(db, id);
  const refs = JSON.parse(r.parts) as PartRef[];
  return {
    ...summary(r),
    sections: refs.map((p) => ({ ...p, exercise: getExercise(db, p.exerciseId), attempt: getAttempt(db, p.attemptId) })),
  };
}

export function availability(db: DB): Record<PartId, number> {
  const rows = db.prepare("SELECT part, COUNT(*) AS n FROM exercises WHERE archived_at IS NULL AND has_key = 1 GROUP BY part").all() as {
    part: PartId;
    n: number;
  }[];
  const out = Object.fromEntries(PART_IDS.map((p) => [p, 0])) as Record<PartId, number>;
  for (const r of rows) out[r.part] = r.n;
  return out;
}

/** Crea un simulacro: por cada parte elige el ejercicio con clave que menos veces se ha hecho (y el más antiguo). */
export function createMock(db: DB, input: { parts?: unknown }): MockDTO {
  const open = db.prepare("SELECT id FROM mocks WHERE submitted_at IS NULL").get() as { id: number } | undefined;
  if (open) throw new Conflict(`mock ${open.id} is still in progress`);

  const wanted = Array.isArray(input.parts) ? input.parts.filter(isPartId) : [...PART_IDS];
  const parts = PART_IDS.filter((p) => wanted.includes(p)); // orden del examen
  if (parts.length === 0) throw new Conflict("choose at least one part");

  const pick = db.prepare(
    `SELECT e.id FROM exercises e
      WHERE e.part = ? AND e.archived_at IS NULL AND e.has_key = 1
      ORDER BY (SELECT COUNT(*) FROM attempts a WHERE a.exercise_id = e.id AND a.submitted_at IS NOT NULL), RANDOM()
      LIMIT 1`,
  );
  const chosen: { part: PartId; exerciseId: number }[] = [];
  for (const p of parts) {
    const r = pick.get(p) as { id: number } | undefined;
    if (!r) throw new Conflict(`There are no exercises with an answer key for Part ${PARTS[p].number} yet.`);
    chosen.push({ part: p, exerciseId: r.id });
  }

  const limit = parts.length === PART_IDS.length ? FULL_PAPER_S : parts.reduce((a, p) => a + PARTS[p].suggestedMinutes * 60, 0);

  db.exec("BEGIN IMMEDIATE");
  try {
    const mockId = Number(db.prepare("INSERT INTO mocks(time_limit_s, parts) VALUES (?, '[]')").run(limit).lastInsertRowid);
    const ins = db.prepare("INSERT INTO attempts(exercise_id, mock_id) VALUES (?, ?)");
    const refs: PartRef[] = chosen.map((c) => ({ ...c, attemptId: Number(ins.run(c.exerciseId, mockId).lastInsertRowid) }));
    db.prepare("UPDATE mocks SET parts = ? WHERE id = ?").run(JSON.stringify(refs), mockId);
    db.exec("COMMIT");
    return getMock(db, mockId);
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/**
 * Nota bruta de cada sección. Cada parte se normaliza a su peso real en el examen (p. ej. una Part 4 con
 * 4 preguntas en vez de 6 sigue valiendo 12 puntos) y, si faltan partes, se proyecta desde las hechas.
 */
export function sectionRaw(results: { part: PartId; points: number; maxPoints: number }[], section: "reading" | "useOfEnglish") {
  const mine = results.filter((r) => sectionOfPart(r.part) === section && r.maxPoints > 0);
  if (mine.length === 0) return null;
  const marks = mine.reduce((a, r) => a + (r.points / r.maxPoints) * PART_MAX_MARKS[r.part], 0);
  const max = mine.reduce((a, r) => a + PART_MAX_MARKS[r.part], 0);
  return Math.round((marks / max) * SECTIONS[section].max * 10) / 10;
}

/** Entrega todas las partes (también las vacías) y calcula las notas. */
export function submitMock(db: DB, id: number, input: { responses?: unknown; durationS?: unknown }): MockDTO {
  const r = row(db, id);
  if (r.submitted_at) throw new Conflict("mock already submitted");
  const refs = JSON.parse(r.parts) as PartRef[];
  const all = (input.responses && typeof input.responses === "object" ? input.responses : {}) as Record<string, unknown>;
  const elapsed = Math.round((Date.now() - Date.parse(r.created_at.replace(" ", "T") + "Z")) / 1000);
  const claimed = typeof input.durationS === "number" && Number.isFinite(input.durationS) ? input.durationS : elapsed;
  const duration = Math.max(0, Math.min(Math.round(claimed), r.time_limit_s + GRACE_S));

  const results: { part: PartId; points: number; maxPoints: number }[] = [];
  for (const ref of refs) {
    const att = getAttempt(db, ref.attemptId);
    const done = att.submittedAt
      ? att
      : submitAttempt(db, ref.attemptId, { responses: all[String(ref.attemptId)] ?? att.responses, durationS: undefined });
    if (done.result) results.push({ part: ref.part, points: done.result.points, maxPoints: done.result.maxPoints });
  }

  const reading = sectionRaw(results, "reading");
  const uoe = sectionRaw(results, "useOfEnglish");
  db.prepare(
    `UPDATE mocks SET submitted_at = datetime('now'), duration_s = ?, reading_raw = ?, uoe_raw = ?, reading_scale = ?, uoe_scale = ?
      WHERE id = ?`,
  ).run(duration, reading, uoe, reading === null ? null : toScale("reading", reading), uoe === null ? null : toScale("useOfEnglish", uoe), id);
  return getMock(db, id);
}

/** Notas a mano de Writing, Listening y Speaking para simular el examen completo. */
export function setManualScores(db: DB, id: number, input: Record<string, unknown>) {
  row(db, id);
  const val = (k: "writing" | "listening" | "speaking") => {
    const v = input[k];
    if (v === null || v === "" || v === undefined) return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > SECTIONS[k].max) throw new Conflict(`${k} must be between 0 and ${SECTIONS[k].max}`);
    return n;
  };
  db.prepare("UPDATE mocks SET writing_raw = ?, listening_raw = ?, speaking_raw = ? WHERE id = ?").run(
    val("writing"),
    val("listening"),
    val("speaking"),
    id,
  );
  return getMock(db, id);
}

/** Abandona un simulacro sin entregar (borra sus intentos vacíos). */
export function abandonMock(db: DB, id: number) {
  const r = row(db, id);
  if (r.submitted_at) throw new Conflict("mock already submitted");
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("DELETE FROM attempts WHERE mock_id = ? AND submitted_at IS NULL").run(id);
    db.prepare("DELETE FROM mocks WHERE id = ?").run(id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
