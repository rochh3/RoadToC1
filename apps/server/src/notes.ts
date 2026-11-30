/**
 * Apuntes: notas y plantillas de Writing.
 * Las que trae la app se sincronizan con `ensureBuiltins`; las del usuario se crean a mano o subiendo un fichero,
 * y Claude (por el canal) puede transcribirlas y darles el formato de plantilla (texto modelo con [HUECOS]).
 */
import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { GENRES, NOTE_KINDS, isGenre, type NoteDTO, type NoteStatus, type NoteSummary } from "@roadtoc1/shared";
import { DATA_DIR, type DB } from "./db.ts";
import * as channel from "./channel.ts";
import { BadUpload } from "./imports.ts";
import { Conflict, NotFound } from "./repo.ts";
import { BUILTINS } from "./notes-builtin.ts";

export const NOTES_DIR = join(DATA_DIR, "notes");
export const MAX_NOTE_FILE = 32 * 1024 * 1024;
const MAX_TEXT = 200_000;

type Row = {
  id: number;
  kind: "writing-template" | "note";
  genre: string | null;
  title: string;
  body: string;
  builtin_key: string | null;
  status: NoteStatus;
  message: string | null;
  file: string | null;
  original: string | null;
  updated_at: string;
};

function summary(r: Row): NoteSummary {
  return {
    id: r.id,
    kind: r.kind,
    genre: isGenre(r.genre) ? r.genre : null,
    title: r.title,
    builtin: r.builtin_key !== null,
    status: r.status,
    message: r.message,
    updatedAt: r.updated_at,
  };
}

function row(db: DB, id: number): Row {
  if (!Number.isInteger(id) || id < 1) throw new NotFound("note");
  const r = db.prepare("SELECT * FROM notes WHERE id = ?").get(id) as Row | undefined;
  if (!r) throw new NotFound("note");
  return r;
}

export function getNote(db: DB, id: number): NoteDTO {
  const r = row(db, id);
  return { ...summary(r), body: r.body, file: r.original };
}

export const listNotes = (db: DB): NoteSummary[] =>
  (db.prepare("SELECT * FROM notes ORDER BY builtin_key IS NULL, id").all() as Row[]).map(summary);

/** Crea o actualiza los apuntes que trae la app (idempotente). */
export function ensureBuiltins(db: DB) {
  const up = db.prepare(
    `INSERT INTO notes(kind, genre, title, body, builtin_key) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(builtin_key) DO UPDATE SET kind = excluded.kind, genre = excluded.genre, title = excluded.title,
       body = excluded.body,
       updated_at = CASE WHEN notes.body IS excluded.body THEN notes.updated_at ELSE datetime('now') END`,
  );
  for (const b of BUILTINS) up.run(b.kind, b.genre, b.title, b.body, b.key);
}

const NoteInput = z.object({
  kind: z.enum(NOTE_KINDS),
  genre: z.enum(GENRES).nullable().optional(),
  title: z.string().trim().min(1).max(120),
  body: z.string().max(MAX_TEXT).default(""),
  /** Pedir a Claude que le dé formato de plantilla. */
  convert: z.boolean().optional(),
});

export function createNote(db: DB, input: unknown): NoteDTO {
  const n = NoteInput.parse(input);
  const genre = n.kind === "writing-template" ? (n.genre ?? "other") : null;
  const convert = n.kind === "writing-template" && n.convert === true;
  if (convert && !n.body.trim()) throw new BadUpload("Write or paste the template before asking Claude to convert it.");
  const r = db
    .prepare("INSERT INTO notes(kind, genre, title, body, status, message) VALUES (?, ?, ?, ?, ?, ?)")
    .run(n.kind, genre, n.title, n.body, convert ? "processing" : "ready", convert ? "Waiting for Claude…" : null);
  const id = Number(r.lastInsertRowid);
  if (convert) channel.enqueue(db, "note_requested", { note_id: id, task: "convert" });
  return getNote(db, id);
}

const ALLOWED: Record<string, { ext: string; magic?: (b: Buffer) => boolean; text?: boolean }> = {
  pdf: { ext: "pdf", magic: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  png: { ext: "png", magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  jpg: { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  jpeg: { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  md: { ext: "md", text: true },
  txt: { ext: "txt", text: true },
};

export interface NoteUpload {
  name: string;
  bytes: Uint8Array;
  kind: "writing-template" | "note";
  genre: string | null;
  title: string | null;
}

/**
 * Sube un apunte. Texto (.md/.txt) se guarda tal cual; PDF e imágenes se guardan en data/notes/ y se pide a
 * Claude que los transcriba (y, si es plantilla de Writing, con el formato de plantilla).
 */
export function uploadNote(db: DB, u: NoteUpload): NoteDTO {
  const ext = (u.name.split(".").pop() ?? "").toLowerCase();
  const spec = ALLOWED[ext];
  if (!spec) throw new BadUpload("Upload a PDF, an image (PNG/JPG) or a text file (.md, .txt).");
  if (u.bytes.byteLength === 0) throw new BadUpload("The file is empty.");
  if (u.bytes.byteLength > MAX_NOTE_FILE) throw new BadUpload("Files can be up to 32 MB.");
  if (!NOTE_KINDS.includes(u.kind)) throw new BadUpload("Unknown kind.");
  const buf = Buffer.from(u.bytes);
  const title = (u.title?.trim() || u.name.replace(/\.[^.]+$/, "")).replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 120) || "Notes";
  const genre = u.kind === "writing-template" ? (isGenre(u.genre) ? u.genre : "other") : null;
  const original = u.name.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, "_").slice(0, 120);

  if (spec.text) {
    if (buf.byteLength > MAX_TEXT) throw new BadUpload("Text files can be up to 200 KB.");
    let body: string;
    try {
      body = new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^﻿/, "");
    } catch {
      throw new BadUpload("The text file is not valid UTF-8.");
    }
    if (body.includes("\u0000")) throw new BadUpload("That does not look like a text file.");
    return createNote(db, { kind: u.kind, genre, title, body });
  }

  if (!spec.magic!(buf)) throw new BadUpload(`${original} is not a valid ${ext.toUpperCase()} file.`);
  const r = db
    .prepare("INSERT INTO notes(kind, genre, title, status, message, original) VALUES (?, ?, ?, 'processing', 'Waiting for Claude…', ?)")
    .run(u.kind, genre, title, original);
  const id = Number(r.lastInsertRowid);
  mkdirSync(NOTES_DIR, { recursive: true, mode: 0o700 });
  const stored = `note-${id}.${spec.ext}`;
  writeFileSync(join(NOTES_DIR, stored), buf, { mode: 0o600 });
  db.prepare("UPDATE notes SET file = ? WHERE id = ?").run(stored, id);
  channel.enqueue(db, "note_requested", { note_id: id, task: "transcribe" });
  return getNote(db, id);
}

const NotePatch = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  body: z.string().max(MAX_TEXT).optional(),
  genre: z.enum(GENRES).optional(),
  kind: z.enum(NOTE_KINDS).optional(),
});

function editable(r: Row) {
  if (r.builtin_key) throw new Conflict("Built-in notes cannot be changed.");
}

export function updateNote(db: DB, id: number, input: unknown): NoteDTO {
  const r = row(db, id);
  editable(r);
  const p = NotePatch.parse(input);
  const kind = p.kind ?? r.kind;
  db.prepare("UPDATE notes SET title = ?, body = ?, kind = ?, genre = ?, updated_at = datetime('now') WHERE id = ?").run(
    p.title ?? r.title,
    p.body ?? r.body,
    kind,
    kind === "writing-template" ? (p.genre ?? (isGenre(r.genre) ? r.genre : "other")) : null,
    id,
  );
  return getNote(db, id);
}

export function deleteNote(db: DB, id: number) {
  const r = row(db, id);
  editable(r);
  db.prepare("DELETE FROM notes WHERE id = ?").run(id);
  if (r.file) {
    try {
      unlinkSync(join(NOTES_DIR, r.file));
    } catch {
      /* ya no estaba */
    }
  }
}

/** Pide a Claude que dé (o vuelva a dar) formato de plantilla a un apunte. */
export function requestConversion(db: DB, id: number): NoteDTO {
  const r = row(db, id);
  editable(r);
  if (r.status === "processing") throw new Conflict("Claude is already working on this note.");
  if (!r.body.trim() && !r.file) throw new Conflict("This note is empty.");
  db.prepare("UPDATE notes SET kind = 'writing-template', genre = COALESCE(genre, 'other'), status = 'processing', message = 'Waiting for Claude…', updated_at = datetime('now') WHERE id = ?").run(id);
  channel.enqueue(db, "note_requested", { note_id: id, task: r.body.trim() ? "convert" : "transcribe" });
  return getNote(db, id);
}

// ── Lado de Claude (herramientas MCP) ────────────────────────────────────────

export function noteBrief(db: DB, id: number) {
  const r = row(db, id);
  if (r.builtin_key) throw new Conflict("Built-in notes are not processed by Claude.");
  return {
    note_id: r.id,
    kind: r.kind,
    genre: r.genre,
    title: r.title,
    status: r.status,
    file: r.file ? join(NOTES_DIR, r.file) : null,
    original_name: r.original,
    body: r.body || null,
  };
}

export function reportNoteStatus(db: DB, id: number, status: "processing" | "failed", message: string) {
  const r = row(db, id);
  editable(r);
  db.prepare("UPDATE notes SET status = ?, message = ?, updated_at = datetime('now') WHERE id = ?").run(status, message.slice(0, 300), id);
}

const Submit = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  genre: z.enum(GENRES).optional(),
  body: z.string().trim().min(1).max(MAX_TEXT),
});

/** Guarda lo que devuelve Claude. */
export function submitNote(db: DB, id: number, input: unknown): { ok: true } | { ok: false; errors: string[] } {
  const r = row(db, id);
  editable(r);
  const parsed = Submit.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.slice(0, 10).map((i) => `${i.path.join(".") || "input"}: ${i.message}`) };
  const s = parsed.data;
  const genre = r.kind === "writing-template" ? (s.genre ?? (isGenre(r.genre) ? r.genre : "other")) : null;
  db.prepare("UPDATE notes SET title = ?, body = ?, genre = ?, status = 'ready', message = NULL, updated_at = datetime('now') WHERE id = ?").run(
    s.title ?? r.title,
    s.body,
    genre,
    id,
  );
  return { ok: true };
}

/** Guía para Claude: el formato de las plantillas de Writing. */
export function templateGuide(): string {
  return [
    "Format of a RoadToC1 Writing template (send it as `body`, Markdown):",
    "- First line, in italics: the word range and register, e.g. *220–260 words · Formal*.",
    "- Then ONE continuous model text, paragraph by paragraph, exactly as the finished piece would read — not a list of tips.",
    "- Everything the student must supply goes in square brackets, in Spanish capitals, saying what goes there and, when useful,",
    "  the grammar pattern and an example: [OPCIÓN 1], [VENTAJA PRINCIPAL DE LA OPCIÓN 1],",
    "  [INVERSIÓN (Auxiliar + Sujeto + Verbo), ej: can we deliver an important message / do people improve their skills].",
    "  Brackets must start with a capital letter and stay on one line.",
    "- The fixed text around the brackets uses C1 connectors and grammar: negative inversion (Not only…), cleft sentences",
    "  (What… is), inverted conditionals (Were / Should / Had it not been for…), passive reporting (it is claimed that…),",
    "  concessive inversion (valuable though… may be), participle clauses (Having…), subjunctive (recommend that X + base form),",
    "  comparative correlatives (the more…, the more…).",
    "- Reports and proposals keep their section headings as ### Heading lines; a title goes first in **bold**.",
    "- Keep the student's own structure and wording; fix English mistakes and apply any teacher feedback in the source.",
    "- Optionally end with a line after --- : **C1 structures in this template:** a short list.",
    "Example paragraph:",
    "Regarding [OPCIÓN 1], it is well known that it is a fascinating way to [VENTAJA PRINCIPAL DE LA OPCIÓN 1]. Not only [INVERSIÓN (Auxiliar + Sujeto + Verbo), ej: can we deliver an important message], but we can also [SEGUNDA VENTAJA DE LA OPCIÓN 1].",
  ].join("\n");
}
