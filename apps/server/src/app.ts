import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { ZodError } from "zod";
import { PART_IDS, isPartId, vocabTopic, type HealthResponse, type PartSummary } from "@roadtoc1/shared";
import type { DB } from "./db.ts";
import * as channel from "./channel.ts";
import * as repo from "./repo.ts";
import * as imports from "./imports.ts";
import * as tutor from "./tutor.ts";
import { getStats } from "./stats.ts";
import * as mocks from "./mocks.ts";
import * as notes from "./notes.ts";
import * as vault from "./vault.ts";
import * as drills from "./drills.ts";
import * as vocab from "./vocab.ts";

export interface AppOptions {
  /** Hosts extra aceptados además de los locales (modo móvil: IPs de la red de casa). */
  allowHost?: (host: string) => boolean;
}

export function createApp(db: DB, opts: AppOptions = {}) {
  const app = new Hono().basePath("/api");
  notes.ensureBuiltins(db);

  const small = bodyLimit({ maxSize: 512 * 1024, onError: (c) => c.json({ error: "body too large" }, 413) });
  const big = bodyLimit({
    maxSize: imports.MAX_FILES * imports.MAX_FILE_BYTES + 1024 * 1024,
    onError: (c) => c.json({ error: "Files too large (max 32 MB each)." }, 413),
  });
  app.use("*", (c, next) => (c.req.method === "POST" && (c.req.path === "/api/imports" || c.req.path === "/api/notes/upload") ? big(c, next) : small(c, next)));

  // Solo peticiones locales: bloquea DNS rebinding comprobando el Host.
  app.use("*", async (c, next) => {
    const host = (c.req.header("host") ?? "").replace(/:\d+$/, "");
    if (!["127.0.0.1", "localhost", "[::1]"].includes(host) && !opts.allowHost?.(host)) return c.json({ error: "forbidden host" }, 403);
    await next();
  });

  app.get("/health", (c) => c.json<HealthResponse>({ ok: true, version: "0.1.0" }));

  app.get("/parts", (c) => {
    const rows = db
      .prepare(
        `SELECT e.part,
                COUNT(DISTINCT e.id) AS exercises,
                COUNT(DISTINCT CASE WHEN a.submitted_at IS NOT NULL THEN e.id END) AS attempted,
                AVG(CASE WHEN a.graded = 1 THEN 100.0 * a.points / a.max_points END) AS accuracy
           FROM exercises e LEFT JOIN attempts a ON a.exercise_id = e.id
          WHERE e.archived_at IS NULL
          GROUP BY e.part`,
      )
      .all() as { part: string; exercises: number; attempted: number; accuracy: number | null }[];
    const byPart = new Map(rows.map((r) => [r.part, r]));
    const out: PartSummary[] = PART_IDS.map((p) => {
      const r = byPart.get(p);
      return {
        part: p,
        exercises: r?.exercises ?? 0,
        attempted: r?.attempted ?? 0,
        accuracy: r?.accuracy == null ? null : Math.round(r.accuracy),
      };
    });
    return c.json(out);
  });

  app.get("/parts/:part/exercises", (c) => {
    const part = c.req.param("part");
    if (!isPartId(part)) return c.json({ error: "unknown part" }, 404);
    const rows = db
      .prepare(
        `SELECT e.id, e.number, e.title, e.has_key AS hasKey, e.is_sample AS isSample, e.created_at AS createdAt,
                (SELECT COUNT(*) FROM attempts a WHERE a.exercise_id = e.id AND a.submitted_at IS NOT NULL) AS attempts,
                (SELECT MAX(100 * a.points / a.max_points) FROM attempts a WHERE a.exercise_id = e.id AND a.graded = 1) AS best
           FROM exercises e
          WHERE e.part = ? AND e.archived_at IS NULL
          ORDER BY e.number`,
      )
      .all(part);
    return c.json(rows);
  });

  app.get("/channel/status", (c) => c.json(channel.status(db)));

  /** Prueba de conexión: encola un ping; Claude responde con channel_ack. */
  app.post("/channel/ping", (c) => {
    const id = channel.enqueue(db, "ping", {});
    return c.json({ id });
  });

  app.get("/channel/events/:id", (c) => {
    const ev = channel.eventState(db, Number(c.req.param("id")));
    return ev ? c.json(ev) : c.json({ error: "not found" }, 404);
  });

  // ── Ejercicios e intentos ────────────────────────────────────────────────────

  const idParam = (v: string) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1) throw new repo.NotFound("bad id");
    return n;
  };

  app.get("/exercises/:id", (c) => {
    const ex = repo.getExercise(db, idParam(c.req.param("id")));
    return c.json({ ...ex, ...repo.neighbours(db, ex) });
  });

  /** Alta manual de un ejercicio (JSON). El importador usará la misma función vía MCP. */
  app.post("/exercises", async (c) => c.json(repo.createExercise(db, await c.req.json()), 201));

  app.post("/exercises/:id/attempts", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { fresh?: boolean };
    return c.json(repo.openAttempt(db, idParam(c.req.param("id")), body.fresh === true));
  });

  app.get("/attempts/:id", (c) => c.json(repo.getAttempt(db, idParam(c.req.param("id")))));

  app.put("/attempts/:id", async (c) => {
    repo.saveProgress(db, idParam(c.req.param("id")), await c.req.json());
    return c.json({ ok: true });
  });

  app.post("/attempts/:id/submit", async (c) =>
    c.json(repo.submitAttempt(db, idParam(c.req.param("id")), await c.req.json())),
  );

  app.get("/stats", (c) => c.json(getStats(db)));

  // ── Simulacros ──────────────────────────────────────────────────────────────

  app.get("/mocks", (c) => c.json({ mocks: mocks.listMocks(db), available: mocks.availability(db) }));
  app.post("/mocks", async (c) => c.json(mocks.createMock(db, await c.req.json().catch(() => ({}))), 201));
  app.get("/mocks/:id", (c) => c.json(mocks.getMock(db, idParam(c.req.param("id")))));
  app.post("/mocks/:id/submit", async (c) => c.json(mocks.submitMock(db, idParam(c.req.param("id")), await c.req.json())));
  app.patch("/mocks/:id", async (c) => c.json(mocks.setManualScores(db, idParam(c.req.param("id")), await c.req.json())));
  app.delete("/mocks/:id", (c) => {
    mocks.abandonMock(db, idParam(c.req.param("id")));
    return c.json({ ok: true });
  });

  // ── Tutor ───────────────────────────────────────────────────────────────────

  app.get("/exercises/:id/chat", (c) => c.json(tutor.listChat(db, idParam(c.req.param("id")))));
  app.post("/exercises/:id/chat", async (c) => c.json(tutor.ask(db, idParam(c.req.param("id")), await c.req.json()), 201));
  app.delete("/exercises/:id/chat", (c) => {
    tutor.clearChat(db, idParam(c.req.param("id")));
    return c.json({ ok: true });
  });

  // ── Importaciones ───────────────────────────────────────────────────────────

  app.get("/imports", (c) => c.json(imports.listImports(db)));

  /** multipart: files[] (PDF), roles[] ('exercises'|'key'|'both', mismo orden), part ('' = detectar). */
  app.post("/imports", async (c) => {
    const body = await c.req.parseBody({ all: true });
    const files = ([] as unknown[]).concat(body["files"] ?? []).filter((f): f is File => f instanceof File);
    const roles = ([] as unknown[]).concat(body["roles"] ?? []).map(String);
    const uploads: imports.Upload[] = await Promise.all(
      files.map(async (f, i) => ({
        name: f.name,
        role: roles[i] === "key" || roles[i] === "both" ? (roles[i] as "key" | "both") : ("exercises" as const),
        bytes: new Uint8Array(await f.arrayBuffer()),
      })),
    );
    const part = typeof body["part"] === "string" && body["part"] ? body["part"] : null;
    return c.json(imports.createImport(db, uploads, part), 201);
  });

  app.get("/imports/:id", (c) => c.json(imports.getImport(db, c.req.param("id"))));

  app.patch("/imports/:id/drafts/:index", async (c) =>
    c.json(imports.updateDraft(db, c.req.param("id"), Number(c.req.param("index")), await c.req.json())),
  );

  app.post("/imports/:id/confirm", (c) => c.json(imports.confirmImport(db, c.req.param("id"))));
  app.post("/imports/:id/cancel", (c) => {
    imports.cancelImport(db, c.req.param("id"));
    return c.json({ ok: true });
  });
  app.post("/imports/:id/retry", (c) => {
    imports.retryImport(db, c.req.param("id"));
    return c.json({ ok: true });
  });

  // ── Apuntes ─────────────────────────────────────────────────────────────────

  app.get("/notes", (c) => c.json(notes.listNotes(db)));
  app.post("/notes", async (c) => c.json(notes.createNote(db, await c.req.json()), 201));
  /** multipart: file, kind ('writing-template'|'note'), genre, title. */
  app.post("/notes/upload", async (c) => {
    const body = await c.req.parseBody();
    const f = body["file"];
    if (!(f instanceof File)) throw new imports.BadUpload("Attach a file.");
    const str = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : null);
    const note = notes.uploadNote(db, {
      name: f.name,
      bytes: new Uint8Array(await f.arrayBuffer()),
      kind: str("kind") === "writing-template" ? "writing-template" : "note",
      genre: str("genre"),
      title: str("title"),
    });
    return c.json(note, 201);
  });
  app.get("/notes/:id", (c) => c.json(notes.getNote(db, idParam(c.req.param("id")))));
  app.patch("/notes/:id", async (c) => c.json(notes.updateNote(db, idParam(c.req.param("id")), await c.req.json())));
  app.delete("/notes/:id", (c) => {
    notes.deleteNote(db, idParam(c.req.param("id")));
    return c.json({ ok: true });
  });
  app.post("/notes/:id/convert", (c) => c.json(notes.requestConversion(db, idParam(c.req.param("id")))));

  // ── Repasos de fallos ───────────────────────────────────────────────────────

  app.get("/drills", (c) => c.json({ drills: drills.listDrills(db), weak: drills.weakSpots(db) }));
  app.post("/drills", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { kind?: string };
    if (body.kind === "generated") return c.json(drills.requestGenerated(db, body), 201);
    const { kind: _k, ...rest } = body;
    return c.json(drills.createMistakesDrill(db, rest), 201);
  });
  app.get("/drills/:id", (c) => c.json(drills.getDrill(db, idParam(c.req.param("id")))));
  app.post("/drills/:id/answers/:idx", async (c) =>
    c.json(drills.answer(db, idParam(c.req.param("id")), Number(c.req.param("idx")), await c.req.json())),
  );
  app.delete("/drills/:id", (c) => {
    drills.deleteDrill(db, idParam(c.req.param("id")));
    return c.json({ ok: true });
  });

  // ── Vocabulario ────────────────────────────────────────────────────────────

  app.get("/vocab/progress", (c) => c.json(vocab.getProgress(db)));
  app.post("/vocab/progress", async (c) => c.json(vocab.record(db, await c.req.json())));
  app.delete("/vocab/progress", (c) => {
    const topic = c.req.query("topic");
    if (topic !== undefined && !vocabTopic(topic)) return c.json({ error: "unknown topic" }, 404);
    vocab.reset(db, topic);
    return c.json({ ok: true });
  });

  // ── Vault de Obsidian ───────────────────────────────────────────────────────

  app.get("/vault", (c) => c.json(vault.vaultInfo()));
  app.get("/vault/note", (c) => c.json(vault.readVaultNote(c.req.query("path"))));
  app.get("/vault/for-tags", (c) => c.json(vault.notesForTags((c.req.query("tags") ?? "").split(",").slice(0, 40))));
  app.post("/vault/mistakes", async (c) => {
    const b = (await c.req.json()) as { attemptId?: unknown; number?: unknown };
    return c.json(vault.saveMistake(db, idParam(String(b.attemptId)), idParam(String(b.number))));
  });

  app.notFound((c) => c.json({ error: "not found" }, 404));
  app.onError((err, c) => {
    if (err instanceof imports.BadUpload) return c.json({ error: err.message }, 400);
    if (err instanceof vault.BadPath) return c.json({ error: err.message }, 400);
    if (err instanceof repo.NotFound) return c.json({ error: "not found" }, 404);
    if (err instanceof repo.Conflict) return c.json({ error: err.message }, 409);
    if (err instanceof ZodError) return c.json({ error: "invalid data", issues: err.issues.slice(0, 20) }, 400);
    if (err instanceof SyntaxError) return c.json({ error: "invalid JSON" }, 400);
    console.error(err);
    return c.json({ error: "internal error" }, 500);
  });

  return app;
}
