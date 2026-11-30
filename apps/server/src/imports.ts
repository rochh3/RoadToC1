/**
 * Importaciones: PDF adjuntados en la app → Claude Code (por el canal) → borradores → revisión → biblioteca.
 */
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ExerciseContent,
  isPartId,
  type DraftExercise,
  type FileRole,
  type ImportDetail,
  type ImportFile,
  type ImportStatus,
  type ImportSummary,
  type PartId,
} from "@roadtoc1/shared";
import { INBOX_DIR, PROCESSED_DIR, type DB } from "./db.ts";
import * as channel from "./channel.ts";
import { Conflict, NotFound, createExercise } from "./repo.ts";

export const MAX_FILE_BYTES = 32 * 1024 * 1024;
export const MAX_FILES = 4;
const MAX_DRAFTS = 80;

export class BadUpload extends Error {}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Row = {
  id: string;
  status: ImportStatus;
  part: string | null;
  files: string;
  draft: string | null;
  message: string | null;
  created: number;
  created_at: string;
  updated_at: string;
};

function row(db: DB, id: string): Row {
  if (!UUID_RE.test(id)) throw new NotFound("import");
  const r = db.prepare("SELECT * FROM imports WHERE id = ?").get(id) as Row | undefined;
  if (!r) throw new NotFound("import");
  return r;
}

const drafts = (r: Row): DraftExercise[] => (r.draft ? (JSON.parse(r.draft) as DraftExercise[]) : []);

function summary(r: Row): ImportSummary {
  return {
    id: r.id,
    status: r.status,
    part: isPartId(r.part) ? r.part : null,
    files: JSON.parse(r.files) as ImportFile[],
    message: r.message,
    drafts: drafts(r).length,
    created: r.created,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export const getImport = (db: DB, id: string): ImportDetail => {
  const r = row(db, id);
  return { ...summary(r), draft: drafts(r) };
};

export const listImports = (db: DB): ImportSummary[] =>
  (db.prepare("SELECT * FROM imports ORDER BY created_at DESC, rowid DESC LIMIT 30").all() as Row[]).map(summary);

/** Carpeta de una importación: en inbox mientras está viva, en processed cuando se cierra. */
export function importDir(id: string): string {
  const inbox = join(INBOX_DIR, id);
  return existsSync(inbox) ? inbox : join(PROCESSED_DIR, id);
}

function pageCount(file: string): number | null {
  try {
    const out = execFileSync("pdfinfo", [file], { encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "ignore"] });
    const m = /^Pages:\s+(\d+)/m.exec(out);
    return m ? Number(m[1]) : null;
  } catch {
    return null;
  }
}

const safeOriginal = (name: string) =>
  name.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, "_").slice(0, 120) || "document.pdf";

export interface Upload {
  name: string;
  role: FileRole;
  bytes: Uint8Array;
}

/** Guarda los PDF (con nombre generado por el servidor) y avisa a Claude Code. */
export function createImport(db: DB, uploads: Upload[], part: string | null): ImportSummary {
  if (uploads.length === 0) throw new BadUpload("Attach at least one PDF.");
  if (uploads.length > MAX_FILES) throw new BadUpload(`At most ${MAX_FILES} files per import.`);
  if (!uploads.some((u) => u.role === "exercises" || u.role === "both")) throw new BadUpload("One of the files must contain the exercises.");
  if (part !== null && !isPartId(part)) throw new BadUpload("Unknown part.");

  for (const u of uploads) {
    if (u.bytes.byteLength > MAX_FILE_BYTES) throw new BadUpload(`${u.name} is larger than 32 MB.`);
    // Comprueba la cabecera real del fichero, no la extensión.
    if (Buffer.from(u.bytes.subarray(0, 5)).toString("latin1") !== "%PDF-") throw new BadUpload(`${u.name} is not a PDF.`);
  }

  const id = randomUUID();
  const dir = join(INBOX_DIR, id);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const counters: Record<FileRole, number> = { exercises: 0, key: 0, both: 0 };
  const files: ImportFile[] = uploads.map((u) => {
    const stored = `${u.role}-${++counters[u.role]}.pdf`;
    const path = join(dir, stored);
    writeFileSync(path, u.bytes, { mode: 0o600 });
    return {
      stored,
      original: safeOriginal(u.name),
      role: u.role,
      sha256: createHash("sha256").update(u.bytes).digest("hex"),
      bytes: u.bytes.byteLength,
      pages: pageCount(path),
    };
  });

  db.prepare("INSERT INTO imports(id, status, part, files, message) VALUES (?, 'queued', ?, ?, ?)").run(
    id,
    part,
    JSON.stringify(files),
    "Waiting for Claude Code",
  );
  channel.enqueue(db, "import_requested", { import_id: id });
  return summary(row(db, id));
}

function setStatus(db: DB, id: string, status: ImportStatus, message: string | null) {
  db.prepare("UPDATE imports SET status = ?, message = ?, updated_at = datetime('now') WHERE id = ?").run(status, message, id);
}

const OPEN: ImportStatus[] = ["queued", "processing", "review"];

/** Claude informa del progreso o de un fallo. */
export function reportStatus(db: DB, id: string, status: "processing" | "failed", message: string) {
  const r = row(db, id);
  if (!OPEN.includes(r.status)) throw new Conflict(`import is ${r.status}`);
  setStatus(db, id, status, message.slice(0, 300));
}

export interface SubmitOutcome {
  accepted: { label: string; title: string }[];
  rejected: { label: string; errors: string[] }[];
  totalDrafts: number;
}

/**
 * Claude entrega ejercicios (por tandas). Los válidos se añaden al borrador; los inválidos se devuelven con sus
 * errores para que los corrija y los vuelva a enviar. `done` pasa la importación a revisión.
 */
export function submitDrafts(
  db: DB,
  id: string,
  input: { label?: unknown; content?: unknown; notes?: unknown }[],
  done: boolean,
): SubmitOutcome {
  const r = row(db, id);
  if (!OPEN.includes(r.status)) throw new Conflict(`import is ${r.status}`);
  const current = drafts(r);
  const files = JSON.parse(r.files) as ImportFile[];
  const hasKeyFile = files.some((f) => f.role === "key" || f.role === "both");
  const out: SubmitOutcome = { accepted: [], rejected: [], totalDrafts: 0 };

  input.forEach((raw, i) => {
    const label = typeof raw.label === "string" && raw.label.trim() ? raw.label.trim().slice(0, 60) : `Exercise ${i + 1}`;
    const parsed = ExerciseContent.safeParse(raw.content);
    if (!parsed.success) {
      out.rejected.push({
        label,
        errors: parsed.error.issues.slice(0, 12).map((iss) => `${iss.path.join(".") || "(root)"}: ${iss.message}`),
      });
      return;
    }
    if (r.part && parsed.data.part !== r.part) {
      out.rejected.push({ label, errors: [`part must be "${r.part}" (chosen by the user), got "${parsed.data.part}"`] });
      return;
    }
    const notes = Array.isArray(raw.notes) ? raw.notes.filter((n): n is string => typeof n === "string").map((n) => n.slice(0, 300)).slice(0, 8) : [];
    const missingKey = parsed.data.items.filter((it) => !("answer" in it && it.answer) && !("accepted" in it && it.accepted) && !("halves" in it && it.halves));
    if (hasKeyFile && missingKey.length) notes.push(`No answer for question(s) ${missingKey.map((m) => m.number).join(", ")}.`);
    // Reenviar la misma etiqueta sustituye la versión anterior (correcciones).
    const at = current.findIndex((d) => d.label === label);
    const d: DraftExercise = { label, content: parsed.data, notes, include: true };
    if (at >= 0) current[at] = d;
    else current.push(d);
    out.accepted.push({ label, title: parsed.data.title });
  });

  if (current.length > MAX_DRAFTS) throw new Conflict(`too many exercises in one import (max ${MAX_DRAFTS})`);
  out.totalDrafts = current.length;
  const status: ImportStatus = done ? "review" : "processing";
  const message = done ? `${current.length} exercises ready to review` : `Extracted ${current.length} so far…`;
  db.prepare("UPDATE imports SET draft = ?, status = ?, message = ?, updated_at = datetime('now') WHERE id = ?").run(
    JSON.stringify(current),
    status,
    message,
    id,
  );
  return out;
}

/** El usuario corrige un borrador (JSON) o lo marca para incluir/excluir. */
export function updateDraft(db: DB, id: string, index: number, patch: { content?: unknown; include?: unknown }): DraftExercise {
  const r = row(db, id);
  if (r.status !== "review") throw new Conflict("only imports in review can be edited");
  const list = drafts(r);
  const d = list[index];
  if (!d) throw new NotFound("draft");
  if (patch.content !== undefined) {
    const c = ExerciseContent.parse(patch.content);
    if (r.part && c.part !== r.part) throw new Conflict(`part must stay "${r.part}"`);
    d.content = c;
  }
  if (typeof patch.include === "boolean") d.include = patch.include;
  db.prepare("UPDATE imports SET draft = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(list), id);
  return d;
}

function archiveFiles(id: string) {
  const from = join(INBOX_DIR, id);
  if (existsSync(from)) {
    mkdirSync(PROCESSED_DIR, { recursive: true });
    renameSync(from, join(PROCESSED_DIR, id));
  }
}

/** Pasa a la biblioteca los borradores incluidos, en orden; cada uno recibe su número dentro de su parte. */
export function confirmImport(db: DB, id: string): { created: { id: number; part: PartId; number: number }[] } {
  const r = row(db, id);
  if (r.status !== "review") throw new Conflict("import is not ready for review");
  const created = drafts(r)
    .filter((d) => d.include)
    .map((d) => {
      const ex = createExercise(db, d.content, { importId: id });
      return { id: ex.id, part: ex.part, number: ex.number };
    });
  db.prepare("UPDATE imports SET status = 'done', created = ?, message = ?, updated_at = datetime('now') WHERE id = ?").run(
    created.length,
    `${created.length} exercises added to the library`,
    id,
  );
  archiveFiles(id);
  return { created };
}

export function cancelImport(db: DB, id: string) {
  const r = row(db, id);
  if (!OPEN.includes(r.status) && r.status !== "failed") throw new Conflict(`import is ${r.status}`);
  setStatus(db, id, "cancelled", "Cancelled");
  archiveFiles(id);
}

/** Vuelve a pedir a Claude que procese la importación (p. ej. tras un fallo o si la sesión estaba cerrada). */
export function retryImport(db: DB, id: string) {
  const r = row(db, id);
  if (!["queued", "processing", "failed"].includes(r.status)) throw new Conflict(`import is ${r.status}`);
  setStatus(db, id, "queued", "Waiting for Claude Code");
  channel.enqueue(db, "import_requested", { import_id: id });
}

/** Lo que Claude necesita para trabajar: rutas absolutas de los PDF y contexto. */
export function importBrief(db: DB, id: string) {
  const r = row(db, id);
  const dir = importDir(id);
  const files = (JSON.parse(r.files) as ImportFile[]).map((f) => ({
    path: join(dir, f.stored),
    role: f.role,
    original_name: f.original,
    pages: f.pages,
  }));
  return {
    import_id: id,
    status: r.status,
    part: r.part ?? "auto-detect",
    files,
    already_submitted: drafts(r).map((d) => d.label),
  };
}
