import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  PARTS,
  gradeExercise,
  hasAnswerKey,
  type DraftExercise,
  type ExerciseContent,
  type ImportDetail,
  type Responses,
} from "@roadtoc1/shared";
import { api, useQuery } from "../lib/api.ts";
import { Icon } from "../components/Icon.tsx";
import { ClozeText, Transformations } from "../exam/Renderers.tsx";
import { Review } from "../exam/ExercisePage.tsx";

/** Respuestas "perfectas" a partir de la clave: así la vista previa enseña cada hueco resuelto. */
function keyResponses(c: ExerciseContent): Responses {
  const r: Responses = {};
  for (const it of c.items) {
    const n = String(it.number);
    if ("answer" in it && it.answer) r[n] = it.answer;
    else if ("accepted" in it && it.accepted?.[0]) r[n] = it.accepted[0];
    else if ("halves" in it && it.halves) r[n] = `${it.halves[0][0]} ${it.halves[1][0]}`;
  }
  return r;
}

export function ReviewImportPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { data, error, reload } = useQuery<ImportDetail>(`/imports/${id}`);
  const [sel, setSel] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  if (error) {
    return (
      <div className="container narrow empty-page">
        <h1>Import not found</h1>
        <Link to="/import" className="btn">
          Back to imports
        </Link>
      </div>
    );
  }
  if (!data) return null;

  if (data.status !== "review") {
    return (
      <div className="container narrow empty-page">
        <p className="eyebrow">Import</p>
        <h1>{data.status === "done" ? "Already added to your library" : "Not ready for review yet"}</h1>
        <p className="muted">{data.message}</p>
        <Link to="/import" className="btn">
          Back to imports
        </Link>
      </div>
    );
  }

  const drafts = data.draft;
  const included = drafts.filter((d) => d.include).length;
  const current = drafts[Math.min(sel, drafts.length - 1)];

  const patch = async (index: number, body: Partial<{ include: boolean; content: unknown }>) => {
    await api(`/imports/${id}/drafts/${index}`, { method: "PATCH", body: JSON.stringify(body) });
    reload();
  };

  const confirm = async () => {
    setBusy(true);
    setFailure(undefined);
    try {
      const r = await api<{ created: { part: string }[] }>(`/imports/${id}/confirm`, { method: "POST" });
      const part = r.created[0]?.part;
      navigate(part ? `/part/${part}` : "/import");
    } catch (e) {
      setFailure((e as Error).message);
      setBusy(false);
    }
  };

  const discard = async () => {
    await api(`/imports/${id}/cancel`, { method: "POST" });
    navigate("/import");
  };

  return (
    <div className="container review-page">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/import">Import</Link>
        <span aria-hidden>/</span>
        <span>Review</span>
      </nav>
      <header className="review-head">
        <div>
          <p className="eyebrow">{data.files.map((f) => f.original).join(" · ")}</p>
          <h1>Review {drafts.length} exercises</h1>
          <p className="lede">
            Check each exercise against the PDF. Untick any you don’t want; edit one if Claude misread something. Nothing
            is added to your library until you confirm.
          </p>
        </div>
        <div className="review-head-actions">
          <button className="btn btn-ghost" onClick={discard}>
            Discard import
          </button>
          <button className="btn btn-primary" onClick={confirm} disabled={busy || included === 0}>
            <Icon name="check" /> Add {included} to library
          </button>
        </div>
      </header>
      {failure && <p className="form-error">{failure}</p>}

      <div className="review-grid">
        <ol className="draft-list" aria-label="Extracted exercises">
          {drafts.map((d, i) => (
            <li key={d.label} className={`${i === sel ? "is-selected" : ""} ${d.include ? "" : "is-excluded"}`}>
              <input
                type="checkbox"
                checked={d.include}
                onChange={(e) => void patch(i, { include: e.target.checked })}
                aria-label={`Include ${d.label}`}
              />
              <button className="draft-btn" onClick={() => setSel(i)}>
                <span className="draft-label">{d.label}</span>
                <span className="draft-title">{d.content.title}</span>
                <span className="draft-meta">
                  {PARTS[d.content.part].name} · {d.content.items.length} questions
                  {!hasAnswerKey(d.content) && <span className="draft-warn"> · no key</span>}
                  {d.notes.length > 0 && <span className="draft-warn"> · {d.notes.length} to check</span>}
                </span>
              </button>
            </li>
          ))}
        </ol>

        {current && <DraftPreview key={current.label} draft={current} onSave={(c) => patch(drafts.indexOf(current), { content: c })} />}
      </div>
    </div>
  );
}

function DraftPreview({ draft, onSave }: { draft: DraftExercise; onSave: (content: unknown) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string>();
  const responses = useMemo(() => keyResponses(draft.content), [draft]);
  const result = useMemo(() => (hasAnswerKey(draft.content) ? gradeExercise(draft.content, responses) : null), [draft, responses]);
  const Renderer = draft.content.part === "uoe-4" ? Transformations : ClozeText;

  const startEdit = () => {
    setText(JSON.stringify(draft.content, null, 2));
    setErr(undefined);
    setEditing(true);
  };
  const save = async () => {
    try {
      await onSave(JSON.parse(text));
      setEditing(false);
    } catch (e) {
      const msg = (e as Error).message;
      setErr(msg === "invalid data" ? "The exercise doesn’t match the expected format. Check the gaps [[N]] and answers." : msg);
    }
  };

  return (
    <article className="draft-preview panel">
      <div className="draft-preview-head">
        <div>
          <p className="eyebrow">{draft.label}</p>
          <h2>{draft.content.title}</h2>
        </div>
        {!editing ? (
          <button className="btn" onClick={startEdit}>
            Edit
          </button>
        ) : (
          <div className="draft-edit-actions">
            <button className="btn btn-ghost" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={save}>
              Save changes
            </button>
          </div>
        )}
      </div>

      {draft.notes.length > 0 && (
        <ul className="draft-notes">
          {draft.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}

      {editing ? (
        <>
          <textarea className="json-editor" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
          {err && <p className="form-error">{err}</p>}
        </>
      ) : (
        <div className="draft-body">
          <Renderer content={draft.content} responses={responses} result={result} onAnswer={() => {}} onFocusItem={() => {}} />
          {result && <Review items={result.items} content={draft} onJump={() => {}} />}
        </div>
      )}
    </article>
  );
}
