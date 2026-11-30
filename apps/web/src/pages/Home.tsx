import { Link } from "react-router";
import { PARTS, PART_IDS, type PartSummary } from "@roadtoc1/shared";
import { useQuery } from "../lib/api.ts";
import { Icon } from "../components/Icon.tsx";

export function Home() {
  const { data, error } = useQuery<PartSummary[]>("/parts");
  const byPart = new Map(data?.map((p) => [p.part, p]));
  const total = data?.reduce((a, p) => a + p.exercises, 0) ?? 0;
  const done = data?.reduce((a, p) => a + p.attempted, 0) ?? 0;
  const scored = data?.filter((p) => p.accuracy !== null) ?? [];
  const avg = scored.length ? Math.round(scored.reduce((a, p) => a + (p.accuracy ?? 0), 0) / scored.length) : null;

  const sections = ["Use of English", "Reading"] as const;

  return (
    <div className="container">
      <section className="intro">
        <p className="eyebrow">Paper 1 · 90 minutes</p>
        <h1>Reading and Use of English</h1>
        <p className="lede">
          Work through each part of the paper at your own pace. Every exercise you import is added to its part and
          numbered, so you can return to it, retake it and track how you improve.
        </p>
        <div className="intro-actions">
          <Link to="/mock" className="btn btn-primary">
            <Icon name="clock" /> Take a timed mock
          </Link>
          <Link to="/score" className="btn">
            My Cambridge score
          </Link>
        </div>
        <dl className="kpis">
          <div>
            <dt>Exercises in library</dt>
            <dd className="num">{total}</dd>
          </div>
          <div>
            <dt>Completed</dt>
            <dd className="num">{done}</dd>
          </div>
          <div>
            <dt>Average score</dt>
            <dd className="num">{avg === null ? "—" : `${avg}%`}</dd>
          </div>
        </dl>
      </section>

      {error && <p className="notice notice-error">Could not reach the local server. Is <code>npm run dev</code> running?</p>}

      {sections.map((section) => (
        <section key={section} className="part-section">
          <h2 className="section-title">{section}</h2>
          <ol className="part-list">
            {PART_IDS.filter((id) => PARTS[id].section === section).map((id) => {
              const info = PARTS[id];
              const s = byPart.get(id);
              const [from, to] = info.questions;
              const body = (
                <>
                  <span className="part-num">
                    <span className="eyebrow">Part</span>
                    <span className="part-digit">{info.number}</span>
                  </span>
                  <span className="part-main">
                    <span className="part-name">{info.name}</span>
                    <span className="part-focus">{info.focus}</span>
                  </span>
                  <span className="part-meta">
                    <span className="num">
                      Questions {from}–{to}
                    </span>
                    <span>{info.marksPerItem === 1 ? "1 mark each" : `${info.marksPerItem} marks each`}</span>
                  </span>
                  <span className="part-stats">
                    {info.enabled ? (
                      <>
                        <span className="num part-count">
                          {s?.exercises ?? 0} <span>{s?.exercises === 1 ? "exercise" : "exercises"}</span>
                        </span>
                        {(s?.exercises ?? 0) > 0 && <Meter value={s?.accuracy ?? null} />}
                      </>
                    ) : (
                      <span className="part-soon">
                        <Icon name="lock" size={14} /> Coming later
                      </span>
                    )}
                  </span>
                  {info.enabled && (
                    <span className="part-go" aria-hidden>
                      <Icon name="arrowRight" />
                    </span>
                  )}
                </>
              );
              return (
                <li key={id}>
                  {info.enabled ? (
                    <Link to={`/part/${id}`} className="part-row">
                      {body}
                    </Link>
                  ) : (
                    <div className="part-row part-row-disabled" aria-disabled>
                      {body}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

function Meter({ value }: { value: number | null }) {
  return (
    <span className="meter" title={value === null ? "Not attempted yet" : `Average ${value}%`}>
      <span className="meter-track">
        <span className="meter-fill" style={{ width: `${value ?? 0}%` }} />
      </span>
      <span className="num meter-label">{value === null ? "—" : `${value}%`}</span>
    </span>
  );
}
