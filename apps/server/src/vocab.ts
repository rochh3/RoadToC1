/**
 * Progreso del vocabulario. Las palabras son contenido fijo del paquete compartido; aquí solo se apunta, por
 * palabra, la caja de Leitner y cuántas veces la has visto, acertado y fallado.
 */
import { VOCAB_WORDS, VocabResultsBody, nextBox, type VocabProgress, type VocabProgressMap } from "@roadtoc1/shared";
import type { DB } from "./db.ts";

type Row = { word_id: string; box: number; seen: number; correct: number; wrong: number; last_seen: string };

const toDto = (r: Row): VocabProgress => ({ box: r.box, seen: r.seen, correct: r.correct, wrong: r.wrong, lastSeen: r.last_seen });

export function getProgress(db: DB): VocabProgressMap {
  const rows = db.prepare("SELECT word_id, box, seen, correct, wrong, last_seen FROM vocab_progress").all() as Row[];
  // Si una palabra se quita del contenido, su fila se queda en la BD pero no se devuelve.
  return Object.fromEntries(rows.filter((r) => VOCAB_WORDS.has(r.word_id)).map((r) => [r.word_id, toDto(r)]));
}

/** Apunta una tanda de respuestas (en orden) y devuelve el progreso de las palabras afectadas. */
export function record(db: DB, body: unknown): VocabProgressMap {
  const { results } = VocabResultsBody.parse(body);
  const get = db.prepare("SELECT word_id, box, seen, correct, wrong, last_seen FROM vocab_progress WHERE word_id = ?");
  const put = db.prepare(
    `INSERT INTO vocab_progress (word_id, box, seen, correct, wrong, last_seen) VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(word_id) DO UPDATE SET box = excluded.box, seen = excluded.seen, correct = excluded.correct,
                                        wrong = excluded.wrong, last_seen = excluded.last_seen`,
  );
  const touched = new Set<string>();
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const r of results) {
      const cur = (get.get(r.id) as Row | undefined) ?? { word_id: r.id, box: 0, seen: 0, correct: 0, wrong: 0, last_seen: "" };
      put.run(r.id, nextBox(cur.box, r.ok), cur.seen + 1, cur.correct + (r.ok ? 1 : 0), cur.wrong + (r.ok ? 0 : 1));
      touched.add(r.id);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  const all = getProgress(db);
  return Object.fromEntries([...touched].map((id) => [id, all[id]]));
}

/** Borra el progreso de un tema (o de todo si no se indica). */
export function reset(db: DB, topic?: string): void {
  if (topic) db.prepare("DELETE FROM vocab_progress WHERE word_id LIKE ? ESCAPE '\\'").run(`${topic.replace(/[\\%_]/g, "\\$&")}/%`);
  else db.exec("DELETE FROM vocab_progress");
}
