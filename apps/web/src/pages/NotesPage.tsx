import { useRef, useState, type DragEvent } from "react";
import { Link, useNavigate } from "react-router";
import { GENRES, GENRE_LABEL, obsidianUrl, type ChannelStatus, type Genre, type NoteDTO, type NoteKind, type NoteSummary } from "@roadtoc1/shared";
import { api, useQuery } from "../lib/api.ts";
import { useVault, vaultHref } from "../lib/vault.ts";
import { Icon } from "../components/Icon.tsx";

export function NotesPage() {
  const list = useQuery<NoteSummary[]>("/notes", 3000);
  const notes = list.data ?? [];
  const templates = notes.filter((n) => n.kind === "writing-template");
  const others = notes.filter((n) => n.kind === "note");

  return (
    <div className="container">
      <header className="page-header">
        <p className="eyebrow">Study notes</p>
        <h1>Notes</h1>
        <p className="lede">
          Model texts for each type of writing with the gaps you fill in for your topic, the connectors and grammar
          that show C1 range, and any notes of your own. Upload a template from class and Claude formats it.
        </p>
      </header>

      {list.error && <p className="notice notice-error">Could not load your notes.</p>}

      <section className="notes-section">
        <h2 className="section-title">Writing templates</h2>
        <ul className="note-grid">
          {templates.map((n) => (
            <NoteCard key={n.id} n={n} />
          ))}
        </ul>
      </section>

      <VaultSection />

      <section className="notes-section">
        <h2 className="section-title">Reference & notes</h2>
        <ul className="note-grid">
          {others.map((n) => (
            <NoteCard key={n.id} n={n} />
          ))}
        </ul>
      </section>

      <AddNote onCreated={list.reload} />
    </div>
  );
}

/** Apuntes de inglés del vault de Obsidian, agrupados por carpeta. */
function VaultSection() {
  const { info, error } = useVault();
  if (error) return null;
  const notes = (info?.notes ?? []).filter((n) => n.path !== "Home.md");
  const areas = [...new Set(notes.map((n) => n.area || "Other"))];
  return (
    <section className="notes-section vault-section">
      <div className="vault-head">
        <h2 className="section-title">English notes · Obsidian</h2>
        {info && (
          <p className="vault-where muted">
            <span title="Vault folder">{info.location}</span>
            <a className="btn" href={obsidianUrl(info.name, "Home")}>
              Open in Obsidian
            </a>
          </p>
        )}
      </div>
      <p className="muted vault-intro">
        When you get a question wrong, the app shows the <strong>Remember</strong> box of the matching note, and the
        tutor uses your notes to explain your mistakes. Edit them in Obsidian — the app never overwrites them.
      </p>
      <div className="vault-areas">
        {areas.map((a) => (
          <div key={a} className="vault-area">
            <p className="eyebrow">{a}</p>
            <ul>
              {notes
                .filter((n) => (n.area || "Other") === a)
                .map((n) => (
                  <li key={n.path}>
                    <Link to={vaultHref(n.path)}>{n.title}</Link>
                    {n.mistakes > 0 && <span className="vault-count num" title="Saved mistakes">{n.mistakes}</span>}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function NoteCard({ n }: { n: NoteSummary }) {
  return (
    <li>
      <Link to={`/notes/${n.id}`} className="panel note-card">
        <span className="note-card-top">
          <span className="eyebrow">{n.kind === "writing-template" ? (n.genre ? GENRE_LABEL[n.genre] : "Template") : n.builtin ? "Reference" : "Note"}</span>
          {n.status === "processing" && <span className="tag tag-busy">Claude is working…</span>}
          {n.status === "failed" && <span className="tag tag-bad">Failed</span>}
        </span>
        <span className="note-card-title">{n.title}</span>
        <span className="note-card-meta muted">
          {n.builtin ? "Included" : "Yours"}
        </span>
      </Link>
    </li>
  );
}

// ── Añadir apuntes ──────────────────────────────────────────────────────────

const ACCEPT = ".pdf,.png,.jpg,.jpeg,.md,.txt,application/pdf,image/png,image/jpeg,text/markdown,text/plain";

function AddNote({ onCreated }: { onCreated: () => void }) {
  const { data: status } = useQuery<ChannelStatus>("/channel/status", 5000);
  const navigate = useNavigate();
  const [mode, setMode] = useState<"upload" | "write">("upload");
  const [kind, setKind] = useState<NoteKind>("writing-template");
  const [genre, setGenre] = useState<Genre>("essay");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [convert, setConvert] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);

  const isTemplate = kind === "writing-template";
  const needsClaude = mode === "upload" ? !!file && !/\.(md|txt)$/i.test(file.name) : false;
  const willUseClaude = needsClaude || (isTemplate && mode === "write" && convert);

  const pick = (f: File | undefined) => {
    setError(undefined);
    if (!f) return;
    if (!/\.(pdf|png|jpe?g|md|txt)$/i.test(f.name)) return setError("Upload a PDF, an image (PNG/JPG) or a text file (.md, .txt).");
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, ""));
  };

  const send = async () => {
    setBusy(true);
    setError(undefined);
    try {
      let note: NoteDTO;
      if (mode === "upload") {
        const form = new FormData();
        form.append("file", file!);
        form.append("kind", kind);
        form.append("genre", genre);
        form.append("title", title);
        const res = await fetch("/api/notes/upload", { method: "POST", body: form });
        if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? res.statusText);
        note = (await res.json()) as NoteDTO;
      } else {
        note = await api<NoteDTO>("/notes", {
          method: "POST",
          body: JSON.stringify({ kind, genre: isTemplate ? genre : null, title: title || "Untitled", body, convert: isTemplate && convert }),
        });
      }
      onCreated();
      navigate(`/notes/${note.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    pick(e.dataTransfer.files[0]);
  };

  const ready = mode === "upload" ? !!file : !!body.trim();

  return (
    <section className="panel stat-card add-note">
      <header className="card-head">
        <div>
          <h2>Add notes</h2>
          <p className="muted">Upload a file (PDF, photo, .md, .txt) or write it here.</p>
        </div>
        <div className="seg" role="group" aria-label="How">
          <button className={mode === "upload" ? "is-on" : ""} aria-pressed={mode === "upload"} onClick={() => setMode("upload")}>
            Upload a file
          </button>
          <button className={mode === "write" ? "is-on" : ""} aria-pressed={mode === "write"} onClick={() => setMode("write")}>
            Write or paste
          </button>
        </div>
      </header>

      <div className="add-note-fields">
        <div className="field">
          <span>This is a…</span>
          <div className="seg" role="group" aria-label="Kind">
            <button className={isTemplate ? "is-on" : ""} aria-pressed={isTemplate} onClick={() => setKind("writing-template")}>
              Writing template
            </button>
            <button className={!isTemplate ? "is-on" : ""} aria-pressed={!isTemplate} onClick={() => setKind("note")}>
              Note
            </button>
          </div>
        </div>
        {isTemplate && (
          <label className="field">
            <span>Type of writing</span>
            <select value={genre} onChange={(e) => setGenre(e.target.value as Genre)}>
              {GENRES.map((g) => (
                <option key={g} value={g}>
                  {GENRE_LABEL[g]}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field field-grow">
          <span>Title</span>
          <input className="text-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={isTemplate ? "e.g. Essay structure from class" : "e.g. Phrasal verbs with ‘put’"} />
        </label>
      </div>

      {mode === "upload" ? (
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
          <Icon name={file ? "file" : "upload"} size={24} />
          <p className="dropzone-title">{file ? file.name : "Drop a file here or click to choose"}</p>
          <p className="muted">PDF, PNG, JPG, Markdown or plain text · up to 32 MB</p>
          <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ""))} />
        </div>
      ) : (
        <textarea
          className="text-area"
          rows={10}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={isTemplate ? "Paste the model text, with the gaps in [CAPITALS, ej: an example]…" : "Markdown works: ## headings, - lists, **bold**, | tables |"}
        />
      )}

      {isTemplate && mode === "write" && (
        <label className="check">
          <input type="checkbox" checked={convert} onChange={(e) => setConvert(e.target.checked)} />
          Ask Claude to format it as a template: one continuous text with [GAPS], C1 connectors and structures
        </label>
      )}

      <div className="upload-foot">
        <p className="form-hint">
          {willUseClaude
            ? status?.connected
              ? "Claude will read it and format it; it appears here when it is ready."
              : "Claude is offline: it will process this as soon as you start it (npm run claude)."
            : "It will be saved straight away."}
        </p>
        <button className="btn btn-primary" disabled={!ready || busy} onClick={send}>
          {willUseClaude ? "Send to Claude" : "Save note"}
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
    </section>
  );
}
