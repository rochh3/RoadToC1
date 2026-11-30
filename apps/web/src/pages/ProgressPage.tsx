import { useState } from "react";
import { Link } from "react-router";
import { PARTS, TAGS, type Stats, type Tag } from "@roadtoc1/shared";
import { useQuery } from "../lib/api.ts";
import { formatClock } from "../lib/useAttempt.ts";
import { Icon } from "../components/Icon.tsx";
import { DayColumns, HBars, ScoreLine } from "../components/Charts.tsx";
import { vaultHref } from "../lib/vault.ts";
import type { VaultNoteSummary } from "@roadtoc1/shared";

const MIN_SAMPLE = 3;

const shortDate = (iso: string) =>
  new Date(iso.replace(" ", "T") + (iso.includes("Z") ? "" : "Z")).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function ProgressPage() {
  const { data: s } = useQuery<Stats>("/stats");
  const [showAllTags, setShowAllTags] = useState(false);

  if (!s) return <div className="container narrow" />;

  if (s.totals.attempts === 0) {
    return (
      <div className="container narrow">
        <Header />
        <div className="empty panel">
          <Icon name="chart" size={28} />
          <h2>Nothing to show yet</h2>
          <p className="muted">Complete your first exercise and your results will start to appear here.</p>
          <Link to="/" className="btn btn-primary">
            Start practising
          </Link>
        </div>
      </div>
    );
  }

  const t = s.totals;
  const accuracy = t.questions ? Math.round((100 * t.correct) / t.questions) : null;
  const solid = s.byTag.filter((x) => x.total >= MIN_SAMPLE);
  const thin = s.byTag.filter((x) => x.total < MIN_SAMPLE);
  const tags = showAllTags ? [...solid, ...thin] : (solid.length ? solid : s.byTag).slice(0, 8);
  const scored = s.daily.filter((d) => d.score !== null);

  return (
    <div className="container">
      <Header />

      <dl className="stat-tiles">
        <Tile label="Exercises completed" value={t.exercisesDone} sub={`${t.attempts} attempts · ${t.library} in library`} />
        <Tile label="Questions answered" value={t.questions} sub={accuracy === null ? "" : `${accuracy}% correct`} />
        <Tile label="Average score" value={t.avgScore === null ? "—" : `${t.avgScore}%`} sub="across checked attempts" />
        <Tile label="Time practising" value={t.minutes < 60 ? `${t.minutes} min` : `${(t.minutes / 60).toFixed(1)} h`} sub="" />
        <Tile label="Streak" value={`${t.streak} ${t.streak === 1 ? "day" : "days"}`} sub={t.streak ? "keep it going" : "practise today to start one"} />
      </dl>

      <div className="stats-grid">
        <section className="panel stat-card span-2">
          <header className="card-head">
            <div>
              <h2>Where you lose marks</h2>
              <p className="muted">Share of correct answers by grammar and vocabulary area, weakest first.</p>
            </div>
            {s.byTag.length > 8 && (
              <button className="btn btn-ghost" onClick={() => setShowAllTags((v) => !v)}>
                {showAllTags ? "Show fewer" : `Show all ${s.byTag.length}`}
              </button>
            )}
          </header>
          <HBars
            data={tags.map((x) => ({
              key: x.tag,
              label: TAGS[x.tag as Tag] ?? x.tag,
              value: x.accuracy,
              detail: `${x.correct}/${x.total}`,
              muted: x.total < MIN_SAMPLE,
            }))}
          />
          <WeakNotes tags={solid.filter((x) => x.accuracy < 75).slice(0, 4).map((x) => x.tag)} />
          {thin.length > 0 && <p className="card-foot">Faded rows have fewer than {MIN_SAMPLE} answers — not enough to judge yet.</p>}
        </section>

        <section className="panel stat-card">
          <header className="card-head">
            <h2>By part</h2>
          </header>
          <table className="part-table">
            <tbody>
              {s.byPart
                .filter((p) => PARTS[p.part].enabled)
                .map((p) => (
                  <tr key={p.part}>
                    <th scope="row">
                      <Link to={`/part/${p.part}`}>
                        <span className="num">Part {PARTS[p.part].number}</span> {PARTS[p.part].name}
                      </Link>
                    </th>
                    <td className="num">{p.attempts ? `${p.attempts}×` : "—"}</td>
                    <td className="part-table-bar">
                      <span className="hbar-track">
                        <span className="hbar-fill" style={{ width: `${p.accuracy ?? 0}%` }} />
                      </span>
                    </td>
                    <td className="num r">{p.accuracy === null ? "—" : `${p.accuracy}%`}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>

        <section className="panel stat-card">
          <header className="card-head">
            <h2>Questions you keep missing</h2>
          </header>
          {s.missed.length === 0 ? (
            <p className="muted">No repeated mistakes yet.</p>
          ) : (
            <ol className="missed">
              {s.missed.map((m) => (
                <li key={`${m.exerciseId}-${m.question}`}>
                  <Link to={`/exercise/${m.exerciseId}`}>
                    Part {PARTS[m.part].number} · Exercise {m.exerciseNumber} · <strong>Q{m.question}</strong>
                  </Link>
                  <span className="num muted">{m.misses === 1 ? "missed once" : `missed ${m.misses}×`}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="panel stat-card">
          <header className="card-head">
            <div>
              <h2>Activity</h2>
              <p className="muted">Questions answered per day, last 30 days.</p>
            </div>
          </header>
          <DayColumns
            label="Questions answered per day"
            data={s.daily.map((d) => ({
              day: d.day,
              value: d.questions,
              tip: (
                <span>
                  {d.questions} questions · {d.attempts} {d.attempts === 1 ? "exercise" : "exercises"}
                  {d.score !== null && ` · ${d.score}%`}
                </span>
              ),
            }))}
          />
        </section>

        <section className="panel stat-card">
          <header className="card-head">
            <div>
              <h2>Score over time</h2>
              <p className="muted">Average score per practice day.</p>
            </div>
          </header>
          {scored.length === 0 ? (
            <p className="muted">Check an exercise with an answer key to see your scores.</p>
          ) : (
            <ScoreLine
              label="Average score per day"
              data={scored.map((d) => ({
                label: new Date(d.day).toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
                value: d.score ?? 0,
                tip: (
                  <>
                    <strong>{new Date(d.day).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</strong>
                    <span>
                      {d.score}% · {d.attempts} {d.attempts === 1 ? "exercise" : "exercises"}
                    </span>
                  </>
                ),
              }))}
            />
          )}
        </section>

        <section className="panel stat-card span-2">
          <header className="card-head">
            <h2>Recent attempts</h2>
          </header>
          <table className="ex-table recent-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Exercise</th>
                <th scope="col" className="r">
                  Time
                </th>
                <th scope="col" className="r">
                  Score
                </th>
              </tr>
            </thead>
            <tbody>
              {s.recent.map((r) => (
                <tr key={r.id}>
                  <td className="num muted">{shortDate(r.submittedAt)}</td>
                  <td>
                    <Link to={`/exercise/${r.exerciseId}`} className="recent-link">
                      <span className="muted">
                        Part {PARTS[r.part].number} · Exercise {r.number}
                      </span>{" "}
                      {r.title}
                    </Link>
                  </td>
                  <td className="num r muted">{r.durationS ? formatClock(r.durationS) : "—"}</td>
                  <td className="num r">
                    {r.graded && r.maxPoints ? (
                      <>
                        {r.points}/{r.maxPoints} <span className="muted">· {Math.round((100 * (r.points ?? 0)) / r.maxPoints)}%</span>
                      </>
                    ) : (
                      <span className="muted">No key</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}

function Header() {
  return (
    <header className="page-header">
      <p className="eyebrow">Progress</p>
      <h1>Your progress</h1>
      <p className="lede">Scores by part, the areas you miss most often, and how your results change over time.</p>
    </header>
  );
}

function Tile({ label, value, sub }: { label: string; value: string | number; sub: string }) {
  return (
    <div className="tile">
      <dt>{label}</dt>
      <dd className="num">{value}</dd>
      {sub && <dd className="tile-sub">{sub}</dd>}
    </div>
  );
}

/** Tus áreas más flojas, con enlace a su nota del vault para repasar. */
function WeakNotes({ tags }: { tags: string[] }) {
  const { data } = useQuery<Partial<Record<string, VaultNoteSummary>>>(
    tags.length ? `/vault/for-tags?tags=${encodeURIComponent(tags.join(","))}` : null,
  );
  const notes = tags.map((t) => data?.[t]).filter((n): n is VaultNoteSummary => !!n);
  if (!notes.length) return null;
  return (
    <div className="weak-notes">
      <p className="eyebrow">Review your notes</p>
      <ul>
        {notes.map((n) => (
          <li key={n.path}>
            <Link to={vaultHref(n.path)}>{n.title}</Link>
            {n.tip && <span className="muted"> — {n.tip.replace(/[*_`]/g, "").slice(0, 110)}{n.tip.length > 110 ? "…" : ""}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
