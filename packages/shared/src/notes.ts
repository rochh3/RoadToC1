/**
 * Apuntes: notas libres y plantillas de Writing.
 *
 * Una plantilla de Writing es un texto modelo seguido, de referencia, con los huecos entre corchetes:
 * `[QUÉ VA AQUÍ, ej: …]`. La app resalta esos huecos al mostrarla.
 */
export const GENRES = ["essay", "review", "report", "proposal", "letter", "other"] as const;
export type Genre = (typeof GENRES)[number];
export const GENRE_LABEL: Record<Genre, string> = {
  essay: "Essay",
  review: "Review",
  report: "Report",
  proposal: "Proposal",
  letter: "Letter / email",
  other: "Other",
};
export const isGenre = (g: unknown): g is Genre => typeof g === "string" && (GENRES as readonly string[]).includes(g);

export const NOTE_KINDS = ["writing-template", "note"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export type NoteStatus = "ready" | "processing" | "failed";

export interface NoteSummary {
  id: number;
  kind: NoteKind;
  genre: Genre | null;
  title: string;
  builtin: boolean;
  status: NoteStatus;
  message: string | null;
  updatedAt: string;
}

export interface NoteDTO extends NoteSummary {
  /** Markdown; en las plantillas, el texto modelo con [HUECOS]. */
  body: string;
  /** Nombre del fichero subido, si lo hay. */
  file: string | null;
}

/** Hueco de una plantilla: `[TEXTO]` que empieza por mayúscula (admite tildes y Ñ). */
export const PLACEHOLDER_RE = /\[[A-ZÁÉÍÓÚÜÑ][^\]\n]*\]/g;
