import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link, useSearchParams } from "react-router";
import {
  PARTS,
  PART_IDS,
  isPartId,
  type ChannelStatus,
  type FileRole,
  type ImportStatus,
  type ImportSummary,
} from "@roadtoc1/shared";
import { api, useQuery } from "../lib/api.ts";
import { Icon } from "../components/Icon.tsx";

type PingState = "idle" | "waiting" | "delivered" | "acked" | "timeout";

const ENABLED_PARTS = PART_IDS.filter((p) => PARTS[p].enabled);
const ACTIVE: ImportStatus[] = ["queued", "processing"];

export function ImportPage() {
  const { data: status } = useQuery<ChannelStatus>("/channel/status", 3000);
  const list = useQuery<ImportSummary[]>("/imports", 2500);

  return (
    <div className="container narrow">
      <header className="page-header">
        <p className="eyebrow">Library</p>
        <h1>Import exercises</h1>
        <p className="lede">
          Attach a PDF with exercises and, if you have it, its answer key. Claude reads them, turns every exercise into
          an interactive one and sends them back here for you to review before they join your library.
        </p>
      </header>

      <ConnectionCard status={status} />
      <UploadForm connected={!!status?.connected} onCreated={list.reload} />
      <ImportList items={list.data ?? []} reload={list.reload} />
    </div>
  );
}

// ── Formulario ───────────────────────────────────────────────────────────────

interface Picked {
  file: File;
  role: FileRole;
}

const guessRole = (name: string): FileRole => (/(answer|key|solution|clave|respuesta)/i.test(name) ? "key" : "exercises");

const fmtBytes = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

function UploadForm({ connected, onCreated }: { connected: boolean; onCreated: () => void }) {
  const [params] = useSearchParams();
  const initialPart = params.get("part");
  const [files, setFiles] = useState<Picked[]>([]);
  const [part, setPart] = useState<string>(isPartId(initialPart) ? initialPart : "");
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);

  const add = (list: FileList | null) => {
    if (!list) return;
    setError(undefined);
    const pdfs = [...list].filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    if (pdfs.length < list.length) setError("Only PDF files can be imported.");
    setFiles((cur) => [...cur, ...pdfs.map((file) => ({ file, role: guessRole(file.name) }))].slice(0, 4));
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    add(e.dataTransfer.files);
  };

  const send = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const form = new FormData();
      for (const f of files) {
        form.append("files", f.file);
        form.append("roles", f.role);
      }
      form.append("part", part);
      const res = await fetch("/api/imports", { method: "POST", body: form });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? res.statusText);
      setFiles([]);
      onCreated();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const hasExercises = files.some((f) => f.role === "exercises" || f.role === "both");

  return (
    <section className="panel upload">
      <div
        className={`dropzone ${over ? "is-over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        onClick={() => input.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
      >
        <Icon name="upload" size={26} />
        <p className="dropzone-title">Drop PDFs here or click to choose</p>
        <p className="muted">Exercises and answer key · up to 4 files · 32 MB each</p>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {files.length > 0 && (
        <ul className="file-list">
          {files.map((f, i) => (
            <li key={i}>
              <Icon name="file" />
              <span className="file-name" title={f.file.name}>
                {f.file.name}
              </span>
              <span className="file-size num">{fmtBytes(f.file.size)}</span>
              <div className="seg" role="group" aria-label={`Contents of ${f.file.name}`}>
                {(["exercises", "both", "key"] as const).map((r) => (
                  <button
                    key={r}
                    className={f.role === r ? "is-on" : ""}
                    aria-pressed={f.role === r}
                    onClick={() => setFiles((cur) => cur.map((x, j) => (j === i ? { ...x, role: r } : x)))}
                  >
                    {r === "exercises" ? "Exercises" : r === "both" ? "Exercises + key" : "Answer key"}
                  </button>
                ))}
              </div>
              <button
                className="btn btn-ghost icon-btn"
                aria-label={`Remove ${f.file.name}`}
                onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="upload-foot">
        <label className="field">
          <span>Part</span>
          <select value={part} onChange={(e) => setPart(e.target.value)}>
            <option value="">Detect automatically</option>
            {ENABLED_PARTS.map((p) => (
              <option key={p} value={p}>
                {PARTS[p].section} · Part {PARTS[p].number} — {PARTS[p].name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn btn-primary" disabled={!hasExercises || busy} onClick={send}>
          {busy ? "Sending…" : "Send to Claude"}
        </button>
      </div>
      {files.length > 0 && !hasExercises && <p className="form-hint">Mark at least one file as “Exercises” or “Exercises + key”.</p>}
      {!connected && files.length > 0 && (
        <p className="form-hint">Claude Code is not connected: the import will wait in the queue until you start it.</p>
      )}
      {error && <p className="form-error">{error}</p>}
    </section>
  );
}

// ── Lista de importaciones ──────────────────────────────────────────────────

const STATUS_LABEL: Record<ImportStatus, string> = {
  queued: "Queued",
  processing: "Reading",
  review: "Ready to review",
  done: "Added",
  failed: "Failed",
  cancelled: "Cancelled",
};

function ImportList({ items, reload }: { items: ImportSummary[]; reload: () => void }) {
  if (!items.length) return null;
  const act = async (id: string, what: "cancel" | "retry") => {
    await api(`/imports/${id}/${what}`, { method: "POST" });
    reload();
  };
  return (
    <section className="imports">
      <h2 className="section-title">Recent imports</h2>
      <ol className="import-list">
        {items.map((im) => {
          const names = im.files.map((f) => f.original).join(", ");
          return (
            <li key={im.id} className={`import-row st-${im.status}`}>
              <span className={`pill pill-${im.status}`}>
                {ACTIVE.includes(im.status) && <span className="spinner" aria-hidden />}
                {STATUS_LABEL[im.status]}
              </span>
              <div className="import-main">
                <span className="import-files" title={names}>
                  {names}
                </span>
                <span className="import-msg">
                  {im.part ? `Part ${PARTS[im.part].number} · ` : ""}
                  {im.message}
                </span>
              </div>
              <div className="import-actions">
                {im.status === "review" && (
                  <Link to={`/import/${im.id}`} className="btn btn-primary">
                    Review {im.drafts}
                  </Link>
                )}
                {im.status === "failed" && (
                  <button className="btn" onClick={() => act(im.id, "retry")}>
                    Try again
                  </button>
                )}
                {(ACTIVE.includes(im.status) || im.status === "failed") && (
                  <button className="btn btn-ghost" onClick={() => act(im.id, "cancel")}>
                    Cancel
                  </button>
                )}
                {im.status === "queued" && (
                  <button className="btn btn-ghost" onClick={() => act(im.id, "retry")} title="Send the request to Claude again">
                    Resend
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ── Conexión ────────────────────────────────────────────────────────────────

function ConnectionCard({ status }: { status: ChannelStatus | undefined }) {
  const [ping, setPing] = useState<{ id: number; state: PingState } | null>(null);

  useEffect(() => {
    if (!ping || ping.state === "acked" || ping.state === "timeout") return;
    const started = Date.now();
    const id = setInterval(async () => {
      const ev = await api<{ delivered_at: string | null; acked_at: string | null }>(`/channel/events/${ping.id}`);
      if (ev.acked_at) setPing({ id: ping.id, state: "acked" });
      else if (Date.now() - started > 90_000) setPing({ id: ping.id, state: "timeout" });
      else if (ev.delivered_at) setPing({ id: ping.id, state: "delivered" });
    }, 1000);
    return () => clearInterval(id);
  }, [ping]);

  const connected = !!status?.connected;
  const test = async () => {
    const { id } = await api<{ id: number }>("/channel/ping", { method: "POST" });
    setPing({ id, state: "waiting" });
  };

  const pingText: Record<PingState, string> = {
    idle: "",
    waiting: "Sending to Claude Code…",
    delivered: "Delivered. Waiting for Claude to reply…",
    acked: "Claude replied. The connection works.",
    timeout: "No reply after 90 seconds. Is the session idle and started with the channel enabled?",
  };

  return (
    <section className="panel conn">
      <div className="conn-head">
        <span className={`status ${connected ? "status-on" : "status-off"}`}>
          <span className="status-dot" aria-hidden />
          {connected ? "Claude Code connected" : "Claude Code not connected"}
        </span>
        <button className="btn" onClick={test} disabled={!connected || ping?.state === "waiting" || ping?.state === "delivered"}>
          <Icon name="plug" /> Test connection
        </button>
      </div>
      {ping && ping.state !== "idle" && (
        <p className={`conn-ping ${ping.state === "acked" ? "ok" : ping.state === "timeout" ? "bad" : ""}`}>
          {ping.state === "acked" && <Icon name="check" />} {pingText[ping.state]}
        </p>
      )}
      {!connected && (
        <div className="conn-help">
          <p>Importing and the tutor use your own Claude Code session. In a terminal, from the project folder, run:</p>
          <pre>
            <code>npm run claude</code>
          </pre>
          <p className="muted">
            Keep that session open while you study. Everything else — practising, scoring, statistics — works without it.
          </p>
        </div>
      )}
    </section>
  );
}
