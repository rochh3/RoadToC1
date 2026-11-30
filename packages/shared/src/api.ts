import type { PartId } from "./parts.ts";
import type { ExerciseContent, Responses } from "./schema.ts";
import type { GradeResult } from "./grading.ts";

export interface ExerciseDTO {
  id: number;
  part: PartId;
  number: number;
  title: string;
  content: ExerciseContent;
  hasKey: boolean;
  isSample: boolean;
  prev?: number | null;
  next?: number | null;
}

export interface AttemptDTO {
  id: number;
  exerciseId: number;
  startedAt: string;
  submittedAt: string | null;
  durationS: number | null;
  responses: Responses;
  flagged: number[];
  highlights: { b: string; s: number; e: number }[];
  result: GradeResult | null;
}

/** Tipos de las respuestas de la API HTTP (servidor ↔ front). */

export interface PartSummary {
  part: PartId;
  exercises: number;
  attempted: number;
  /** % de acierto medio en los intentos corregidos (null si no hay). */
  accuracy: number | null;
}

export interface ChannelStatus {
  /** Hay una sesión de Claude Code con el canal de RoadToC1 viva. */
  connected: boolean;
  lastSeen: string | null;
}

export type ImportStatus = "queued" | "processing" | "review" | "done" | "failed" | "cancelled";
/** "both" = ejercicios y soluciones en el mismo PDF. */
export type FileRole = "exercises" | "key" | "both";

export interface ImportFile {
  stored: string;
  original: string;
  role: FileRole;
  sha256: string;
  bytes: number;
  pages: number | null;
}

/** Un ejercicio extraído por Claude, pendiente de revisión. `content` ya está validado. */
export interface DraftExercise {
  label: string;
  content: ExerciseContent;
  notes: string[];
  include: boolean;
}

export interface ImportSummary {
  id: string;
  status: ImportStatus;
  part: PartId | null;
  files: ImportFile[];
  message: string | null;
  drafts: number;
  created: number;
  createdAt: string;
  updatedAt: string;
}

export interface ImportDetail extends ImportSummary {
  draft: DraftExercise[];
}

export interface ChatMessage {
  id: number;
  attemptId: number | null;
  role: "user" | "assistant";
  content: string;
  status: "pending" | "streaming" | "done" | "error";
  createdAt: string;
}

export interface Stats {
  /** Acierto medio de los últimos 5 intentos corregidos de cada parte. */
  recentAccuracy: Partial<Record<PartId, { accuracy: number; attempts: number }>>;
  totals: {
    library: number;
    attempts: number;
    exercisesDone: number;
    minutes: number;
    avgScore: number | null;
    questions: number;
    correct: number;
    streak: number;
  };
  byPart: { part: PartId; library: number; attempts: number; accuracy: number | null }[];
  byTag: { tag: string; total: number; correct: number; accuracy: number }[];
  daily: { day: string; attempts: number; questions: number; score: number | null }[];
  recent: {
    id: number;
    exerciseId: number;
    part: PartId;
    number: number;
    title: string;
    points: number | null;
    maxPoints: number | null;
    graded: boolean;
    durationS: number | null;
    submittedAt: string;
  }[];
  missed: { exerciseId: number; part: PartId; exerciseNumber: number; question: number; misses: number; last: string }[];
}

export interface MockSummary {
  id: number;
  createdAt: string;
  submittedAt: string | null;
  timeLimitS: number;
  durationS: number | null;
  parts: PartId[];
  readingRaw: number | null;
  uoeRaw: number | null;
  readingScale: number | null;
  uoeScale: number | null;
  writingRaw: number | null;
  listeningRaw: number | null;
  speakingRaw: number | null;
}

export interface MockDTO extends MockSummary {
  sections: { part: PartId; exerciseId: number; attemptId: number; exercise: ExerciseDTO; attempt: AttemptDTO }[];
}

export interface HealthResponse {
  ok: true;
  version: string;
}
