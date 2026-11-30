/**
 * Repasos de fallos («drills»).
 *
 * - Un fallo «abierto» es una pregunta de Use of English cuya última respuesta tuya (en un ejercicio o en un
 *   repaso) está mal. Cuando la aciertas en un repaso, deja de estar abierto.
 * - Un repaso de fallos junta tus fallos abiertos (los temas más flojos primero) y preguntas de tu biblioteca del
 *   mismo tema que aún no has hecho.
 * - Un repaso «nuevo» lo escribe Claude por el canal, con frases originales sobre tus temas flojos.
 */
import { z } from "zod";
import {
  DrillItem,
  PARTS,
  TAGS,
  gradeDrillItem,
  isTag,
  type DrillDTO,
  type DrillOrigin,
  type DrillQuestion,
  type DrillSummary,
  type ExerciseContent,
  type Tag,
  type WeakSpot,
} from "@roadtoc1/shared";
import type { DB } from "./db.ts";
import * as channel from "./channel.ts";
import { Conflict, NotFound } from "./repo.ts";
import { notesForTags } from "./vault.ts";

const UOE = ["uoe-1", "uoe-2", "uoe-3", "uoe-4"];
const MAX_MISTAKES = 10;
const TARGET = 12;

type Stored = DrillItem & { origin: DrillOrigin };
type Row = {
  id: number;
  kind: "mistakes" | "generated";
  title: string;
  tags: string;
  items: string;
  status: "ready" | "processing" | "failed";
  message: string | null;
  created_at: string;
  finished_at: string | null;
};
type ExRow = { id: number; part: string; number: number; content: string; has_key: number };

// ── Del ejercicio a una pregunta suelta ──────────────────────────────────────

/** La frase del texto donde está el hueco `n`, con `___` en su lugar y «…» en los demás huecos. */
export function sentenceAround(text: string, n: number): string {
  const marker = `[[${n}]]`;
  const at = text.indexOf(marker);
  if (at < 0) return "";
  const isEnd = (i: number) => /[.!?]/.test(text[i] ?? "") && /\s/.test(text[i + 1] ?? " ");
  let from = at;
  while (from > 0 && at - from < 300 && !isEnd(from - 1) && text[from - 1] !== "\n") from--;
  let to = at + marker.length;
  while (to < text.length && to - at < 300 && !isEnd(to) && text[to] !== "\n") to++;
  if (isEnd(to)) to++;
  return text
    .slice(from, to)
    .replace(marker, "___")
    .replace(/\[\[\d+\]\]/g, "…")
    .replace(/\s+/g, " ")
    .trim();
}

/** Convierte el ítem `n` de un ejercicio en una pregunta de repaso (o null si no se puede: sin clave, Reading…). */
export function itemFromExercise(ex: { id: number; part: string; content: ExerciseContent }, n: number, origin: DrillOrigin): Stored | null {
  if (!UOE.includes(ex.part)) return null;
  const item = ex.content.items.find((i) => i.number === n) as Record<string, unknown> | undefined;
  if (!item) return null;
  const prompt = ex.part === "uoe-4" ? "" : sentenceAround((ex.content as { text?: string }).text ?? "", n);
  const parsed = DrillItem.safeParse({ part: ex.part, prompt, item, source: { exerciseId: ex.id, number: n } });
  return parsed.success ? { ...parsed.data, origin } : null;
}

// ── Fallos abiertos y temas flojos ──────────────────────────────────────────

interface Answered {
  ex: number;
  n: number;
  correct: boolean;
  tags: Tag[];
  at: string;
}

/** Última respuesta de cada pregunta de Use of English (ejercicios y repasos), en orden. */
function lastAnswers(db: DB): Map<string, Answered> {
  const out = new Map<string, Answered>();
  const rows = db
    .prepare(
      `SELECT a.exercise_id AS ex, ai.number AS n, ai.correct, ai.tags, a.submitted_at AS at
         FROM attempt_items ai
         JOIN attempts a ON a.id = ai.attempt_id
         JOIN exercises e ON e.id = a.exercise_id
        WHERE a.submitted_at IS NOT NULL AND e.has_key = 1 AND e.archived_at IS NULL
          AND e.part IN ('uoe-1', 'uoe-2', 'uoe-3', 'uoe-4')
        ORDER BY a.submitted_at, a.id`,
    )
    .all() as { ex: number; n: number; correct: number; tags: string; at: string }[];
  for (const r of rows)
    out.set(`${r.ex}:${r.n}`, { ex: r.ex, n: r.n, correct: !!r.correct, tags: (JSON.parse(r.tags) as string[]).filter(isTag), at: r.at });
  const drills = db
    .prepare("SELECT source_ex AS ex, source_num AS n, correct, answered_at AS at FROM drill_answers WHERE source_ex IS NOT NULL ORDER BY answered_at, rowid")
    .all() as { ex: number; n: number; correct: number; at: string }[];
  for (const d of drills) {
    const k = `${d.ex}:${d.n}`;
    const prev = out.get(k);
    if (prev && d.at >= prev.at) out.set(k, { ...prev, correct: !!d.correct, at: d.at });
  }
  return out;
}

/** Preguntas de la biblioteca (con clave) que nunca has contestado, por tema. */
function unseenItems(db: DB, answered: Map<string, Answered>) {
  const exs = db
    .prepare("SELECT id, part, number, content, has_key FROM exercises WHERE has_key = 1 AND archived_at IS NULL AND part IN ('uoe-1','uoe-2','uoe-3','uoe-4') ORDER BY id")
    .all() as ExRow[];
  const out: { ex: ExRow; n: number; tags: Tag[] }[] = [];
  for (const ex of exs) {
    const content = JSON.parse(ex.content) as ExerciseContent;
    for (const it of content.items) if (!answered.has(`${ex.id}:${it.number}`)) out.push({ ex, n: it.number, tags: ((it as { tags?: string[] }).tags ?? []).filter(isTag) });
  }
  return out;
}

export function weakSpots(db: DB): WeakSpot[] {
  const last = lastAnswers(db);
  const unseen = unseenItems(db, last);
  const acc = db
    .prepare(
      `SELECT j.value AS tag, COUNT(*) AS total, SUM(ai.correct) AS correct
         FROM attempt_items ai, json_each(ai.tags) j GROUP BY j.value`,
    )
    .all() as { tag: string; total: number; correct: number }[];
  const spots = new Map<Tag, WeakSpot>();
  const get = (t: Tag) => spots.get(t) ?? spots.set(t, { tag: t, open: 0, answered: 0, accuracy: 0, unseen: 0 }).get(t)!;
  for (const a of last.values())
    for (const t of a.tags) {
      const s = get(t);
      s.answered++;
      if (!a.correct) s.open++;
    }
  for (const u of unseen) for (const t of u.tags) if (spots.has(t)) get(t).unseen++;
  for (const r of acc) if (isTag(r.tag) && spots.has(r.tag)) get(r.tag).accuracy = Math.round((100 * r.correct) / r.total);
  return [...spots.values()].filter((s) => s.open > 0).sort((a, b) => b.open - a.open || a.accuracy - b.accuracy);
}

// ── Repasos ─────────────────────────────────────────────────────────────────

function exercise(db: DB, id: number) {
  const r = db.prepare("SELECT id, part, number, content, has_key FROM exercises WHERE id = ?").get(id) as ExRow | undefined;
  return r ? { id: r.id, part: r.part, number: r.number, content: JSON.parse(r.content) as ExerciseContent } : null;
}

/** Crea un repaso con tus fallos abiertos (de un tema o de todos) y preguntas nuevas del mismo tema. */
export function createMistakesDrill(db: DB, input: unknown): DrillDTO {
  const { tag } = z.object({ tag: z.string().refine(isTag, "unknown tag").optional() }).parse(input ?? {});
  const last = lastAnswers(db);
  const spots = weakSpots(db);
  const rank = new Map(spots.map((s, i) => [s.tag, i]));
  const tagRank = (tags: Tag[]) => Math.min(...tags.map((t) => rank.get(t) ?? 99), 99);

  const open = [...last.values()]
    .filter((a) => !a.correct && (!tag || a.tags.includes(tag as Tag)))
    .sort((a, b) => tagRank(a.tags) - tagRank(b.tags) || b.at.localeCompare(a.at));

  const items: Stored[] = [];
  const cache = new Map<number, ReturnType<typeof exercise>>();
  const ex = (id: number) => (cache.has(id) ? cache.get(id)! : cache.set(id, exercise(db, id)).get(id)!);
  // Repaso general: se reparte por turnos entre tus 4 temas más flojos (no todo del mismo).
  const groups = new Map<number, Answered[]>();
  for (const a of open) {
    const r = tag ? 0 : tagRank(a.tags);
    groups.set(r, [...(groups.get(r) ?? []), a]);
  }
  const queues = [...groups.entries()].sort((x, y) => x[0] - y[0]).slice(0, tag ? 1 : 4).map(([, v]) => v);
  while (items.length < MAX_MISTAKES && queues.some((q) => q.length)) {
    for (const q of queues) {
      if (items.length >= MAX_MISTAKES) break;
      const a = q.shift();
      const e = a && ex(a.ex);
      const it = e && itemFromExercise(e, a.n, "mistake");
      if (it) items.push(it);
    }
  }

  // Del mismo tema, preguntas de la biblioteca que aún no has hecho (al menos 2 si las hay).
  const topics = new Set<Tag>(tag ? [tag as Tag] : items.flatMap((i) => i.item.tags as Tag[]));
  const room = Math.max(TARGET - items.length, Math.min(2, TARGET));
  for (const u of unseenItems(db, last)) {
    if (items.filter((i) => i.origin === "similar").length >= room) break;
    if (!u.tags.some((t) => topics.has(t))) continue;
    const it = itemFromExercise({ id: u.ex.id, part: u.ex.part, content: JSON.parse(u.ex.content) as ExerciseContent }, u.n, "similar");
    if (it) items.push(it);
  }

  if (!items.length) throw new Conflict(tag ? "No open mistakes on this topic." : "No mistakes to review yet — check a few exercises first.");
  const tags = [...new Set(items.flatMap((i) => i.item.tags as Tag[]))].slice(0, 12);
  const r = db
    .prepare("INSERT INTO drills(kind, title, tags, items) VALUES ('mistakes', ?, ?, ?)")
    .run(tag ? `Review · ${TAGS[tag as Tag]}` : "Review · your mistakes", JSON.stringify(tag ? [tag] : tags), JSON.stringify(items));
  return getDrill(db, Number(r.lastInsertRowid));
}

/** Pide a Claude frases nuevas sobre 1–3 temas flojos. */
export function requestGenerated(db: DB, input: unknown): DrillDTO {
  const { tags } = z.object({ tags: z.array(z.string().refine(isTag, "unknown tag")).min(1).max(3) }).parse(input);
  if (db.prepare("SELECT 1 FROM drills WHERE status = 'processing' AND created_at > datetime('now', '-30 minutes')").get())
    throw new Conflict("Claude is already writing a drill; wait for it to finish.");
  const r = db
    .prepare("INSERT INTO drills(kind, title, tags, status, message) VALUES ('generated', ?, ?, 'processing', 'Waiting for Claude…')")
    .run(`New practice · ${tags.map((t) => TAGS[t as Tag]).join(", ")}`, JSON.stringify(tags));
  const id = Number(r.lastInsertRowid);
  channel.enqueue(db, "drill_requested", { drill_id: id });
  return getDrill(db, id);
}

function row(db: DB, id: number): Row {
  if (!Number.isInteger(id) || id < 1) throw new NotFound("drill");
  const r = db.prepare("SELECT * FROM drills WHERE id = ?").get(id) as Row | undefined;
  if (!r) throw new NotFound("drill");
  return r;
}

type AnswerRow = { idx: number; given: string; correct: number; points: number; max_points: number };

function summary(db: DB, r: Row): DrillSummary {
  const items = JSON.parse(r.items) as Stored[];
  const a = db.prepare("SELECT COUNT(*) AS answered, COALESCE(SUM(correct), 0) AS correct FROM drill_answers WHERE drill_id = ?").get(r.id) as {
    answered: number;
    correct: number;
  };
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    tags: (JSON.parse(r.tags) as string[]).filter(isTag),
    status: r.status,
    message: r.message,
    createdAt: r.created_at,
    finishedAt: r.finished_at,
    total: items.length,
    answered: a.answered,
    correct: a.correct,
  };
}

function question(db: DB, s: Stored, index: number, ans: AnswerRow | undefined): DrillQuestion {
  const it = s.item as Record<string, unknown>;
  const q: DrillQuestion = { index, part: s.part, origin: s.origin, prompt: s.prompt, tags: (s.item.tags as string[]).filter(isTag) };
  if (s.part === "uoe-1") q.options = it.options as DrillQuestion["options"];
  if (s.part === "uoe-3") q.stem = String(it.stem);
  if (s.part === "uoe-4") Object.assign(q, { sentence: it.sentence, keyword: it.keyword, before: it.before, after: it.after });
  if (s.source) {
    const e = db.prepare("SELECT part, number FROM exercises WHERE id = ?").get(s.source.exerciseId) as { part: string; number: number } | undefined;
    if (e) q.source = { ...s.source, label: `Part ${PARTS[e.part as keyof typeof PARTS]?.number ?? "?"} · Exercise ${e.number} · Q${s.source.number}` };
  }
  if (ans) q.answer = { given: ans.given, result: gradeDrillItem(s, ans.given), explanation: (it.explanation as string | undefined) ?? null };
  return q;
}

export function getDrill(db: DB, id: number): DrillDTO {
  const r = row(db, id);
  const items = JSON.parse(r.items) as Stored[];
  const answers = new Map((db.prepare("SELECT * FROM drill_answers WHERE drill_id = ?").all(id) as AnswerRow[]).map((a) => [a.idx, a]));
  return { ...summary(db, r), questions: items.map((s, i) => question(db, s, i, answers.get(i))) };
}

export const listDrills = (db: DB): DrillSummary[] =>
  (db.prepare("SELECT * FROM drills ORDER BY id DESC LIMIT 30").all() as Row[]).map((r) => summary(db, r));

/** Contesta una pregunta (solo cuenta la primera respuesta). Devuelve la pregunta ya corregida. */
export function answer(db: DB, id: number, idx: number, input: unknown): DrillQuestion {
  const r = row(db, id);
  if (r.status !== "ready") throw new Conflict("This drill is not ready.");
  const items = JSON.parse(r.items) as Stored[];
  const s = items[idx];
  if (!Number.isInteger(idx) || !s) throw new NotFound("question");
  const { given } = z.object({ given: z.string().max(200) }).parse(input);
  const prev = db.prepare("SELECT * FROM drill_answers WHERE drill_id = ? AND idx = ?").get(id, idx) as AnswerRow | undefined;
  if (prev) return question(db, s, idx, prev);
  const res = gradeDrillItem(s, given);
  db.prepare(
    "INSERT INTO drill_answers(drill_id, idx, given, correct, points, max_points, tags, source_ex, source_num) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(id, idx, given, res.correct ? 1 : 0, res.points, res.maxPoints, JSON.stringify(s.item.tags), s.source?.exerciseId ?? null, s.source?.number ?? null);
  const done = (db.prepare("SELECT COUNT(*) AS c FROM drill_answers WHERE drill_id = ?").get(id) as { c: number }).c;
  if (done >= items.length) db.prepare("UPDATE drills SET finished_at = datetime('now') WHERE id = ? AND finished_at IS NULL").run(id);
  return question(db, s, idx, db.prepare("SELECT * FROM drill_answers WHERE drill_id = ? AND idx = ?").get(id, idx) as AnswerRow);
}

export function deleteDrill(db: DB, id: number) {
  row(db, id);
  db.prepare("DELETE FROM drills WHERE id = ?").run(id);
}

// ── Lado de Claude ───────────────────────────────────────────────────────────

/** Lo que Claude necesita para escribir el repaso: temas, tus fallos reales en ellos y tus notas. */
export function drillBrief(db: DB, id: number) {
  const r = row(db, id);
  if (r.kind !== "generated") throw new Conflict("This drill is not written by Claude.");
  const tags = (JSON.parse(r.tags) as string[]).filter(isTag);
  const last = lastAnswers(db);
  const examples: { part: string; prompt: string; your_answer: string; correct: string[] }[] = [];
  for (const a of last.values()) {
    if (examples.length >= 10) break;
    if (a.correct || !a.tags.some((t) => tags.includes(t))) continue;
    const e = exercise(db, a.ex);
    const it = e && itemFromExercise(e, a.n, "mistake");
    if (!it) continue;
    const given =
      (db.prepare("SELECT ai.given FROM attempt_items ai JOIN attempts t ON t.id = ai.attempt_id WHERE t.exercise_id = ? AND ai.number = ? ORDER BY t.submitted_at DESC LIMIT 1").get(a.ex, a.n) as { given: string } | undefined)?.given ?? "";
    examples.push({ part: it.part, prompt: it.prompt || String((it.item as { sentence?: string }).sentence ?? ""), your_answer: given, correct: gradeDrillItem(it, "").expected });
  }
  let notes: { tag: string; title: string; tip: string | null }[] = [];
  try {
    const found = notesForTags(tags);
    notes = tags.filter((t) => found[t]).map((t) => ({ tag: t, title: found[t]!.title, tip: found[t]!.tip }));
  } catch {
    /* sin vault */
  }
  return {
    drill_id: r.id,
    status: r.status,
    topics: tags.map((t) => ({ tag: t, label: TAGS[t] })),
    student_mistakes: examples,
    student_notes: notes,
    guide: drillGuide(),
  };
}

export function drillGuide(): string {
  return [
    "Write 8–12 ORIGINAL C1 practice questions on the given topics (never copy the student's exercises).",
    "Mix formats as fits the topic: uoe-2 open cloze (one word), uoe-1 multiple choice (4 options), uoe-3 word formation",
    "(stem in capitals, answer is a form of it), uoe-4 key word transformation (3–6 words, keyword unchanged, scored in two halves).",
    "Target exactly the pattern behind the student's mistakes (student_mistakes) and build on their notes' «Remember» tip.",
    "Each item: { part, prompt, item } where prompt is ONE natural sentence (or two) with exactly one ___ (uoe-4: prompt \"\",",
    "the sentence goes in item.sentence / item.before / item.after / item.keyword).",
    "item fields: number 1; tags from the taxonomy (1–3, include the topic); explanation: 1–2 sentences on WHY, in Spanish or",
    "English, short; uoe-1: options {A,B,C,D} + answer; uoe-2/uoe-3: accepted (all valid answers); uoe-3: stem;",
    "uoe-4: halves [[first-half variants], [second-half variants]].",
    "Example: {\"part\":\"uoe-2\",\"prompt\":\"The candidate, ___ experience was impressive, got the job.\",",
    "\"item\":{\"number\":1,\"accepted\":[\"whose\"],\"tags\":[\"relative-pronouns\"],\"explanation\":\"Posesión → whose.\"}}",
  ].join("\n");
}

export function reportDrillStatus(db: DB, id: number, status: "processing" | "failed", message: string) {
  const r = row(db, id);
  if (r.kind !== "generated") throw new Conflict("This drill is not written by Claude.");
  db.prepare("UPDATE drills SET status = ?, message = ? WHERE id = ?").run(status, message.slice(0, 300), id);
}

/** Guarda las preguntas que escribe Claude (todas válidas o ninguna). */
export function submitDrill(db: DB, id: number, input: unknown): { ok: true; count: number } | { ok: false; errors: string[] } {
  const r = row(db, id);
  if (r.kind !== "generated") throw new Conflict("This drill is not written by Claude.");
  if (r.status === "ready") throw new Conflict("This drill already has its questions.");
  const list = Array.isArray(input) ? input : [];
  if (list.length < 6 || list.length > 15) return { ok: false, errors: [`Send between 6 and 15 items (got ${list.length}).`] };
  const items: Stored[] = [];
  const errors: string[] = [];
  list.forEach((raw, i) => {
    const p = DrillItem.safeParse({ ...(raw as object), source: undefined });
    if (!p.success) errors.push(`item ${i + 1}: ${p.error.issues.slice(0, 3).map((x) => `${x.path.join(".")}: ${x.message}`).join("; ")}`);
    else if (!gradeDrillItem(p.data, "").expected.length) errors.push(`item ${i + 1}: missing answer key`);
    else items.push({ ...p.data, item: { ...p.data.item, number: 1 }, origin: "new" } as Stored);
  });
  if (errors.length) return { ok: false, errors };
  db.prepare("UPDATE drills SET items = ?, status = 'ready', message = NULL WHERE id = ?").run(JSON.stringify(items), id);
  return { ok: true, count: items.length };
}
