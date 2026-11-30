/**
 * Tutor: chat por ejercicio. La app guarda la pregunta y avisa a Claude Code por el canal; Claude pide el
 * contexto (get_tutor_context) y responde (tutor_reply). Antes de entregar el intento, el contexto NO incluye
 * la clave: el tutor solo puede dar pistas.
 */
import { notesForTags, vaultInfo } from "./vault.ts";
import { PARTS, gradeExercise, type ChatMessage } from "@roadtoc1/shared";
import type { DB } from "./db.ts";
import * as channel from "./channel.ts";
import { Conflict, NotFound, getAttempt, getExercise } from "./repo.ts";

const MAX_QUESTION = 2000;
const MAX_REPLY = 8000;
/** Una respuesta sin contestar más de esto se da por perdida (sesión cerrada a medias). */
const STALE_MIN = 10;

type Row = { id: number; exercise_id: number; attempt_id: number | null; role: "user" | "assistant"; content: string; status: ChatMessage["status"]; created_at: string };

const toMsg = (r: Row): ChatMessage => ({
  id: r.id,
  attemptId: r.attempt_id,
  role: r.role,
  content: r.content,
  status: r.status,
  createdAt: r.created_at,
});

export function listChat(db: DB, exerciseId: number): ChatMessage[] {
  getExercise(db, exerciseId);
  db.prepare(
    `UPDATE chat_messages SET status = 'error', content = 'The tutor did not answer. Check that Claude Code is running and ask again.'
      WHERE exercise_id = ? AND status = 'pending' AND created_at < datetime('now', ?)`,
  ).run(exerciseId, `-${STALE_MIN} minutes`);
  return (db.prepare("SELECT * FROM chat_messages WHERE exercise_id = ? ORDER BY id DESC LIMIT 100").all(exerciseId) as Row[])
    .reverse()
    .map(toMsg);
}

export function ask(db: DB, exerciseId: number, input: { text?: unknown; attemptId?: unknown; focus?: unknown }) {
  getExercise(db, exerciseId);
  const text = typeof input.text === "string" ? input.text.trim().slice(0, MAX_QUESTION) : "";
  if (!text) throw new Conflict("empty question");
  const attemptId = Number.isInteger(input.attemptId) ? (input.attemptId as number) : null;
  if (attemptId !== null && getAttempt(db, attemptId).exerciseId !== exerciseId) throw new Conflict("attempt mismatch");
  const pending = db.prepare("SELECT 1 FROM chat_messages WHERE exercise_id = ? AND status = 'pending'").get(exerciseId);
  if (pending) throw new Conflict("The tutor is still answering the previous question.");

  const focus = Number.isInteger(input.focus) ? (input.focus as number) : null;
  const ins = db.prepare("INSERT INTO chat_messages(exercise_id, attempt_id, role, content, status) VALUES (?, ?, ?, ?, ?)");
  const user = Number(ins.run(exerciseId, attemptId, "user", text, "done").lastInsertRowid);
  const reply = Number(ins.run(exerciseId, attemptId, "assistant", "", "pending").lastInsertRowid);
  channel.enqueue(db, "tutor_message", { message_id: reply, focus });
  return { user, reply };
}

function pendingReply(db: DB, messageId: number): Row {
  const r = db.prepare("SELECT * FROM chat_messages WHERE id = ? AND role = 'assistant'").get(messageId) as Row | undefined;
  if (!r) throw new NotFound(`message ${messageId}`);
  if (r.status !== "pending") throw new Conflict(`message ${messageId} was already answered`);
  return r;
}

/** Todo lo que Claude necesita para contestar, sin la clave si el intento sigue abierto. */
export function tutorContext(db: DB, messageId: number) {
  const reply = pendingReply(db, messageId);
  const ex = getExercise(db, reply.exercise_id);
  const attempt = reply.attempt_id ? getAttempt(db, reply.attempt_id) : null;
  const submitted = !!attempt?.submittedAt;
  const info = PARTS[ex.part];

  const history = (db
    .prepare("SELECT * FROM chat_messages WHERE exercise_id = ? AND id < ? AND status = 'done' ORDER BY id DESC LIMIT 16")
    .all(ex.id, messageId) as Row[])
    .reverse()
    .map((m) => ({ role: m.role, text: m.content }));
  const question = history.pop();

  // Sin entregar: se quitan respuestas y explicaciones del ejercicio.
  const content = submitted
    ? ex.content
    : {
        ...ex.content,
        items: ex.content.items.map((it) => {
          const { explanation: _e, ...rest } = it as Record<string, unknown>;
          delete rest.answer;
          delete rest.accepted;
          delete rest.halves;
          return rest;
        }),
      };

  const results = submitted && attempt ? gradeExercise(ex.content, attempt.responses) : null;

  const weak = db
    .prepare(
      `SELECT j.value AS tag, SUM(1 - ai.correct) AS misses, COUNT(*) AS total
         FROM attempt_items ai, json_each(ai.tags) j
        GROUP BY j.value HAVING total >= 3 ORDER BY 1.0 * misses / total DESC LIMIT 5`,
    )
    .all() as { tag: string; misses: number; total: number }[];

  // Apuntes del alumno (vault de Obsidian) de lo que se está tratando: la pregunta en foco, sus fallos y sus puntos débiles.
  const focus = (JSON.parse(
    (db.prepare("SELECT payload FROM channel_events WHERE kind = 'tutor_message' AND json_extract(payload, '$.message_id') = ?").get(messageId) as
      | { payload: string }
      | undefined)?.payload ?? "{}",
  ) as { focus?: number | null }).focus ?? null;
  const itemTags = (n: number) => ((ex.content.items.find((i) => i.number === n) as { tags?: string[] } | undefined)?.tags ?? []);
  const wanted = [
    ...(focus !== null ? itemTags(focus) : []),
    ...(results ? results.items.filter((i) => i.points < i.maxPoints).flatMap((i) => i.tags) : []),
    ...weak.map((w) => w.tag),
  ];
  let notes: { tag: string; title: string; path: string; tip: string | null; my_mistakes: number }[] = [];
  let vaultName: string | null = null;
  try {
    const found = notesForTags(wanted);
    notes = [...new Set(wanted)]
      .filter((t) => found[t as keyof typeof found])
      .slice(0, 8)
      .map((t) => {
        const n = found[t as keyof typeof found]!;
        return { tag: t, title: n.title, path: n.path, tip: n.tip, my_mistakes: n.mistakes };
      });
    vaultName = vaultInfo().name;
  } catch {
    /* sin vault: el tutor funciona igual */
  }

  return {
    mode: submitted
      ? "REVIEW — the student has submitted. Explain freely, including the correct answers."
      : "PRACTICE — the student has NOT submitted yet. Do NOT reveal or confirm any answer, not even indirectly. Give hints: the grammar point, what kind of word is missing, a similar example sentence.",
    exercise: { part: `${info.section} Part ${info.number} (${info.name})`, number: ex.number, content },
    student_answers: attempt?.responses ?? {},
    results: results?.items.map((i) => ({ number: i.number, given: i.given, correct: i.correct, points: i.points, expected: i.expected })),
    focus_question: focus,
    weak_areas: weak,
    student_notes: notes.length ? { vault: vaultName, notes } : null,
    conversation_so_far: history,
    question: question?.text ?? "",
  };
}

export function reply(db: DB, messageId: number, text: string) {
  pendingReply(db, messageId);
  const clean = text.trim().slice(0, MAX_REPLY);
  if (!clean) throw new Conflict("empty reply");
  db.prepare("UPDATE chat_messages SET content = ?, status = 'done' WHERE id = ?").run(clean, messageId);
}

export function clearChat(db: DB, exerciseId: number) {
  db.prepare("DELETE FROM chat_messages WHERE exercise_id = ? AND status != 'pending'").run(exerciseId);
}
