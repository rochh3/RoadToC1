import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { TAGS, type ChannelStatus, type DrillDTO, type DrillSummary, type VaultNoteSummary, type WeakSpot } from "@roadtoc1/shared";
import { api, useQuery } from "../lib/api.ts";
import { vaultHref } from "../lib/vault.ts";
import { Icon } from "../components/Icon.tsx";
import { shortDate } from "./MocksPage.tsx";

/** Repasos de fallos: tus temas flojos, empezar un repaso y el historial. */
export function ReviewPage() {
  const [poll, setPoll] = useState(false);
  const q = useQuery<{ drills: DrillSummary[]; weak: WeakSpot[] }>("/drills", poll ? 3000 : undefined);
  const { data: status } = useQuery<ChannelStatus>("/channel/status", 5000);
  const weak = q.data?.weak ?? [];
  const { data: notes } = useQuery<Partial<Record<string, VaultNoteSummary>>>(
    weak.length ? `/vault/for-tags?tags=${encodeURIComponent(weak.map((w) => w.tag).join(","))}` : null,
  );
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [showAll, setShowAll] = useState(false);

  const processing = !!q.data?.drills.some((d) => d.status === "processing");
  if (processing !== poll) setPoll(processing);

  const start = async (key: string, body: object) => {
    setBusy(key);
    setError(undefined);
    try {
      const d = await api<DrillDTO>("/drills", { method: "POST", body: JSON.stringify(body) });
      if (d.status === "ready") navigate(`/drill/${d.id}`);
      else q.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const open = weak.reduce((a, w) => a + w.open, 0);
  const drills = q.data?.drills ?? [];

  return (
    <div className="container">
      <header className="page-header">
        <p className="eyebrow">Learn from your mistakes</p>
        <h1>Review</h1>
        <p className="lede">
          Short drills built from the questions you got wrong, plus questions on the same points you have not tried yet.
          Get one right here and it stops coming back; get it wrong and it stays on your list.
        </p>
      </header>

      {error && <p className="notice notice-error">{error}</p>}

      <section className="panel stat-card review-start">
        <div>
          <p className="eyebrow">Your mistakes</p>
          <p className="review-big num">{open}</p>
          <p className="muted">{open === 1 ? "question still wrong" : "questions still wrong"} across {weak.length} topic{weak.length === 1 ? "" : "s"}</p>
        </div>
        <button className="btn btn-primary" disabled={!open || busy !== null} onClick={() => start("all", {})}>
          {busy === "all" ? "Preparing…" : "Review my mistakes"} <Icon name="arrowRight" />
        </button>
      </section>

      {weak.length > 0 && (
        <section className="panel stat-card">
          <header className="card-head">
            <div>
              <h2>Weak spots</h2>
              <p className="muted">
                Review one topic, or ask Claude for new sentences with the same pattern
                {status?.connected ? "." : " (start Claude with npm run claude)."}
              </p>
            </div>
          </header>
          <table className="ex-table weak-table">
            <thead>
              <tr>
                <th scope="col">Topic</th>
                <th scope="col" className="r">
                  Still wrong
                </th>
                <th scope="col" className="r">
                  Accuracy
                </th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {(showAll ? weak : weak.slice(0, 8)).map((w) => {
                const note = notes?.[w.tag];
                return (
                  <tr key={w.tag}>
                    <td>
                      <strong>{TAGS[w.tag]}</strong>
                      {note && (
                        <Link to={vaultHref(note.path)} className="weak-note">
                          your note
                        </Link>
                      )}
                      {w.unseen > 0 && <span className="muted weak-unseen"> · {w.unseen} new in your library</span>}
                    </td>
                    <td className="num r">{w.open}</td>
                    <td className="num r">{w.accuracy}%</td>
                    <td className="r weak-actions">
                      <button className="btn" disabled={busy !== null} onClick={() => start(`t:${w.tag}`, { tag: w.tag })}>
                        {busy === `t:${w.tag}` ? "…" : "Review"}
                      </button>
                      <button
                        className="btn btn-ghost"
                        disabled={busy !== null || processing}
                        title="Claude writes 8–12 new questions on this point"
                        onClick={() => start(`g:${w.tag}`, { kind: "generated", tags: [w.tag] })}
                      >
                        {busy === `g:${w.tag}` ? "…" : "New with Claude"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {weak.length > 8 && (
            <button className="link-btn weak-more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show fewer" : `Show all ${weak.length} topics`}
            </button>
          )}
        </section>
      )}

      <section className="mock-history">
        <h2 className="section-title">Your drills</h2>
        {!drills.length ? (
          <p className="muted mock-empty">
            {open ? "Your drills will appear here." : "Check a few exercises first — your mistakes will show up here to review."}
          </p>
        ) : (
          <ul className="drill-list">
            {drills.map((d) => (
              <li key={d.id}>
                {d.status === "ready" ? (
                  <Link to={`/drill/${d.id}`} className="drill-row">
                    <span className="drill-title">{d.title}</span>
                    <span className="muted num">{shortDate(d.createdAt)}</span>
                    <span className="num drill-score">
                      {d.answered < d.total ? `${d.answered}/${d.total} done` : `${d.correct}/${d.total}`}
                    </span>
                  </Link>
                ) : (
                  <div className="drill-row is-off">
                    <span className="drill-title">{d.title}</span>
                    <span className="muted">{d.status === "processing" ? <><span className="spinner" aria-hidden /> {d.message ?? "Claude is writing it…"}</> : `Failed: ${d.message ?? ""}`}</span>
                    <button className="link-btn" onClick={async () => (await api(`/drills/${d.id}`, { method: "DELETE" }), q.reload())}>
                      Remove
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
