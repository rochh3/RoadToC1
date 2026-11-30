import { PART_IDS, type PartId, type Stats } from "@roadtoc1/shared";
import type { DB } from "./db.ts";

/** Estadísticas agregadas a partir de `attempts` y `attempt_items` (solo intentos corregidos). */
export function getStats(db: DB): Stats {
  const totals = db
    .prepare(
      `SELECT COUNT(*) AS attempts,
              COUNT(DISTINCT exercise_id) AS exercisesDone,
              COALESCE(SUM(duration_s), 0) AS seconds,
              AVG(CASE WHEN graded = 1 THEN 100.0 * points / max_points END) AS avgScore
         FROM attempts WHERE submitted_at IS NOT NULL`,
    )
    .get() as { attempts: number; exercisesDone: number; seconds: number; avgScore: number | null };

  const q = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(correct), 0) AS c FROM attempt_items").get() as { n: number; c: number };
  const library = (db.prepare("SELECT COUNT(*) AS n FROM exercises WHERE archived_at IS NULL").get() as { n: number }).n;

  const partRows = db
    .prepare(
      `SELECT e.part, COUNT(*) AS attempts, AVG(100.0 * a.points / a.max_points) AS accuracy,
              (SELECT COUNT(*) FROM exercises x WHERE x.part = e.part AND x.archived_at IS NULL) AS library
         FROM attempts a JOIN exercises e ON e.id = a.exercise_id
        WHERE a.submitted_at IS NOT NULL AND a.graded = 1
        GROUP BY e.part`,
    )
    .all() as { part: PartId; attempts: number; accuracy: number; library: number }[];
  const libByPart = new Map(
    (db.prepare("SELECT part, COUNT(*) AS n FROM exercises WHERE archived_at IS NULL GROUP BY part").all() as { part: string; n: number }[]).map(
      (r) => [r.part, r.n],
    ),
  );
  const byPartMap = new Map(partRows.map((r) => [r.part, r]));
  const byPart = PART_IDS.map((p) => {
    const r = byPartMap.get(p);
    return { part: p, library: libByPart.get(p) ?? 0, attempts: r?.attempts ?? 0, accuracy: r ? Math.round(r.accuracy) : null };
  });

  const byTag = (db
    .prepare(
      `SELECT j.value AS tag, COUNT(*) AS total, SUM(ai.correct) AS correct
         FROM attempt_items ai, json_each(ai.tags) j
        GROUP BY j.value ORDER BY 1.0 * SUM(ai.correct) / COUNT(*) ASC, COUNT(*) DESC`,
    )
    .all() as { tag: string; total: number; correct: number }[]).map((r) => ({
    ...r,
    accuracy: Math.round((100 * r.correct) / r.total),
  }));

  const daily = (db
    .prepare(
      `SELECT date(a.submitted_at, 'localtime') AS day,
              COUNT(DISTINCT a.id) AS attempts,
              COUNT(ai.number) AS questions,
              AVG(CASE WHEN a.graded = 1 THEN 100.0 * a.points / a.max_points END) AS score
         FROM attempts a LEFT JOIN attempt_items ai ON ai.attempt_id = a.id
        WHERE a.submitted_at IS NOT NULL AND a.submitted_at >= datetime('now', '-60 days')
        GROUP BY day ORDER BY day`,
    )
    .all() as { day: string; attempts: number; questions: number; score: number | null }[]).map((d) => ({
    ...d,
    score: d.score === null ? null : Math.round(d.score),
  }));

  const recent = (db
    .prepare(
      `SELECT a.id, a.exercise_id AS exerciseId, e.part, e.number, e.title, a.points, a.max_points AS maxPoints,
              a.graded, a.duration_s AS durationS, a.submitted_at AS submittedAt
         FROM attempts a JOIN exercises e ON e.id = a.exercise_id
        WHERE a.submitted_at IS NOT NULL ORDER BY a.submitted_at DESC, a.id DESC LIMIT 12`,
    )
    .all() as unknown as Stats["recent"]).map((r) => ({ ...r, graded: !!r.graded }));

  // Preguntas que más se repiten falladas (para repasar).
  const missed = db
    .prepare(
      `SELECT e.id AS exerciseId, e.part, e.number AS exerciseNumber, ai.number AS question,
              COUNT(*) AS misses, MAX(a.submitted_at) AS last
         FROM attempt_items ai JOIN attempts a ON a.id = ai.attempt_id JOIN exercises e ON e.id = a.exercise_id
        WHERE ai.correct = 0
        GROUP BY e.id, ai.number ORDER BY misses DESC, last DESC LIMIT 8`,
    )
    .all() as unknown as Stats["missed"];

  // Acierto reciente por parte (últimos 5 intentos corregidos): base de la estimación en la escala.
  const recentRows = db
    .prepare(
      `SELECT part, AVG(pct) AS accuracy, COUNT(*) AS attempts FROM (
         SELECT e.part, 100.0 * a.points / a.max_points AS pct,
                ROW_NUMBER() OVER (PARTITION BY e.part ORDER BY a.submitted_at DESC, a.id DESC) AS rn
           FROM attempts a JOIN exercises e ON e.id = a.exercise_id
          WHERE a.submitted_at IS NOT NULL AND a.graded = 1)
        WHERE rn <= 5 GROUP BY part`,
    )
    .all() as { part: PartId; accuracy: number; attempts: number }[];
  const recentAccuracy: Stats["recentAccuracy"] = {};
  for (const r of recentRows) recentAccuracy[r.part] = { accuracy: Math.round(r.accuracy * 10) / 10, attempts: r.attempts };

  return {
    recentAccuracy,
    totals: {
      library,
      attempts: totals.attempts,
      exercisesDone: totals.exercisesDone,
      minutes: Math.round(totals.seconds / 60),
      avgScore: totals.avgScore === null ? null : Math.round(totals.avgScore),
      questions: q.n,
      correct: q.c,
      streak: streak(daily.map((d) => d.day)),
    },
    byPart,
    byTag,
    daily,
    recent,
    missed,
  };
}

/** Días seguidos con al menos un ejercicio, contando hasta hoy (o hasta ayer si hoy aún no hay). */
function streak(days: string[]): number {
  const set = new Set(days);
  const d = new Date();
  const key = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  if (!set.has(key(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(key(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
