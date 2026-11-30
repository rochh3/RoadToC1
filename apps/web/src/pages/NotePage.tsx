import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { GENRE_LABEL, type NoteDTO } from "@roadtoc1/shared";
import { api, useQuery } from "../lib/api.ts";
import { Markdown } from "../components/Markdown.tsx";

export function NotePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [processing, setProcessing] = useState(false);
  // Mientras Claude trabaja, sondea.
  const q = useQuery<NoteDTO>(`/notes/${Number(id)}`, processing ? 2500 : undefined);
  const note = q.data;
  if ((note?.status === "processing") !== processing) setProcessing(note?.status === "processing");

  if (q.error) {
    return (
      <div className="container narrow">
        <p className="notice notice-error">This note could not be found.</p>
        <Link to="/notes" className="btn">
          Back to notes
        </Link>
      </div>
    );
  }
  if (!note) return <div className="container" aria-busy />;

  const run = async (fn: () => Promise<unknown>) => {
    setError(undefined);
    try {
      await fn();
      q.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const isTemplate = note.kind === "writing-template";

  return (
    <div className="container">
      <nav className="crumbs">
        <Link to="/notes">← Notes</Link>
      </nav>
      <header className="page-header note-header">
        <div>
          <p className="eyebrow">
            {isTemplate ? `Writing template · ${note.genre ? GENRE_LABEL[note.genre] : "Other"}` : note.builtin ? "Reference" : "Note"}
            {note.file && ` · from ${note.file}`}
          </p>
          <h1>{note.title}</h1>
        </div>
        {!note.builtin && editing === null && (
          <div className="note-actions">
            {note.status !== "processing" && (
              <button className="btn" onClick={() => setEditing(note.body)}>
                Edit
              </button>
            )}
            {isTemplate && note.status !== "processing" && (
              <button className="btn" onClick={() => run(() => api(`/notes/${note.id}/convert`, { method: "POST" }))}>
                Format with Claude
              </button>
            )}
            <button
              className="btn btn-ghost"
              onClick={() =>
                confirm("Delete this note and its drafts?") &&
                run(async () => {
                  await api(`/notes/${note.id}`, { method: "DELETE" });
                  navigate("/notes");
                })
              }
            >
              Delete
            </button>
          </div>
        )}
      </header>

      {note.status === "processing" && (
        <p className="notice">
          <span className="spinner" aria-hidden /> {note.message ?? "Claude is working on it…"} It will appear here when it is ready (Claude must be
          running: <code>npm run claude</code>).
        </p>
      )}
      {note.status === "failed" && <p className="notice notice-error">Claude could not process it: {note.message}</p>}
      {error && <p className="form-error">{error}</p>}

      {editing !== null ? (
        <section className="panel stat-card">
          <textarea className="text-area" rows={18} value={editing} onChange={(e) => setEditing(e.target.value)} />
          <div className="upload-foot">
            <p className="form-hint">Markdown: ## headings, - lists, **bold**, *italic*, &gt; quotes, | tables |</p>
            <div className="note-actions">
              <button className="btn btn-ghost" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={() =>
                  run(async () => {
                    await api(`/notes/${note.id}`, { method: "PATCH", body: JSON.stringify({ body: editing }) });
                    setEditing(null);
                  })
                }
              >
                Save
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          {note.body.trim() ? (
            <article className={`panel note-body ${isTemplate ? "is-template" : ""}`}>
              {isTemplate && <CopyButton text={note.body} />}
              <Markdown text={note.body} variant={isTemplate ? "template" : undefined} />
            </article>
          ) : (
            note.status === "ready" && <p className="muted">This note is empty.</p>
          )}
        </>
      )}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn note-copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text.replace(/\*\*?|^#+\s/gm, ""));
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* sin portapapeles */
        }
      }}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}
