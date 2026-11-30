import { useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  PARTS,
  PART_IDS,
  SECTIONS,
  bandOf,
  estimateOverall,
  toScale,
  type MockDTO,
  type MockSummary,
  type PartId,
} from "@roadtoc1/shared";
import { api, useQuery } from "../lib/api.ts";
import { Icon } from "../components/Icon.tsx";

export const shortDate = (iso: string) =>
  new Date(iso.replace(" ", "T") + "Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export const minutes = (s: number) => `${Math.round(s / 60)} min`;

export function partsLabel(parts: PartId[]) {
  if (parts.length === PART_IDS.length) return "Full paper";
  if (parts.join() === "uoe-1,uoe-2,uoe-3,uoe-4") return "Use of English (Parts 1–4)";
  if (parts.join() === "reading-5,reading-6,reading-7,reading-8") return "Reading (Parts 5–8)";
  return `Parts ${parts.map((p) => PARTS[p].number).join(", ")}`;
}

/** Nota global estimada con las secciones que tenga el simulacro (R/UoE del simulacro, el resto a mano). */
export function mockOverall(m: MockSummary): { score: number; count: number } | null {
  const scores: (number | null)[] = [];
  if (m.readingRaw !== null) scores.push(m.readingScale);
  if (m.uoeRaw !== null) scores.push(m.uoeScale);
  if (m.writingRaw !== null) scores.push(toScale("writing", m.writingRaw));
  if (m.listeningRaw !== null) scores.push(toScale("listening", m.listeningRaw));
  if (m.speakingRaw !== null) scores.push(toScale("speaking", m.speakingRaw));
  return estimateOverall(scores);
}

const PRESETS: { label: string; parts: PartId[] }[] = [
  { label: "Full paper", parts: [...PART_IDS] },
  { label: "Use of English", parts: ["uoe-1", "uoe-2", "uoe-3", "uoe-4"] },
  { label: "Reading", parts: ["reading-5", "reading-6", "reading-7", "reading-8"] },
];

export function MocksPage() {
  const { data, error } = useQuery<{ mocks: MockSummary[]; available: Record<PartId, number> }>("/mocks");
  const navigate = useNavigate();
  const [parts, setParts] = useState<PartId[]>([...PART_IDS]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  const available = data?.available;
  const usable = parts.filter((p) => (available?.[p] ?? 0) > 0);
  const missing = parts.filter((p) => available && available[p] === 0);
  const limitMin = parts.length === PART_IDS.length ? 90 : parts.reduce((a, p) => a + PARTS[p].suggestedMinutes, 0);
  const inProgress = data?.mocks.find((m) => !m.submittedAt);

  const toggle = (p: PartId) => setParts((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : PART_IDS.filter((x) => x === p || cur.includes(x))));

  const start = async () => {
    setBusy(true);
    setFailure(undefined);
    try {
      const m = await api<MockDTO>("/mocks", { method: "POST", body: JSON.stringify({ parts }) });
      navigate(`/mock/${m.id}`);
    } catch (e) {
      setFailure((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="container">
      <header className="page-header">
        <p className="eyebrow">Exam simulation</p>
        <h1>Mock exams</h1>
        <p className="lede">
          Sit the Reading and Use of English paper in one go, against the clock. When you finish you get your Reading and
          Use of English scores on the Cambridge scale — add your other papers by hand to see an overall result.
        </p>
      </header>

      {error && <p className="notice notice-error">Could not load your mocks.</p>}

      {inProgress ? (
        <section className="panel stat-card mock-start">
          <div className="mock-resume">
            <div>
              <p className="eyebrow">In progress</p>
              <h2>{partsLabel(inProgress.parts)}</h2>
              <p className="muted">Started {shortDate(inProgress.createdAt)} · the clock keeps running while you are away.</p>
            </div>
            <div className="mock-resume-actions">
              <button
                className="btn btn-ghost"
                onClick={async () => {
                  await api(`/mocks/${inProgress.id}`, { method: "DELETE" });
                  location.reload();
                }}
              >
                Abandon
              </button>
              <Link to={`/mock/${inProgress.id}`} className="btn btn-primary">
                Resume <Icon name="arrowRight" />
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <section className="panel stat-card mock-start">
          <header className="card-head">
            <div>
              <h2>New mock</h2>
              <p className="muted">One exercise per part, choosing the ones you have practised least.</p>
            </div>
          </header>
          <div className="seg mock-presets" role="group" aria-label="Presets">
            {PRESETS.map((pr) => (
              <button key={pr.label} className={parts.join() === pr.parts.join() ? "is-on" : ""} onClick={() => setParts(pr.parts)}>
                {pr.label}
              </button>
            ))}
          </div>
          <ul className="mock-parts">
            {PART_IDS.map((p) => {
              const n = available?.[p] ?? 0;
              return (
                <li key={p}>
                  <label className={n === 0 ? "is-empty" : ""}>
                    <input type="checkbox" checked={parts.includes(p)} onChange={() => toggle(p)} />
                    <span className="mock-part-num num">Part {PARTS[p].number}</span>
                    <span className="mock-part-name">{PARTS[p].name}</span>
                    <span className="mock-part-avail num">{n === 0 ? "no exercises" : `${n} available`}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="mock-foot">
            <p className="mock-time">
              <Icon name="clock" /> <strong className="num">{limitMin} minutes</strong>
              <span className="muted">{parts.length === PART_IDS.length ? " · real exam timing" : " · suggested time for these parts"}</span>
            </p>
            <button className="btn btn-primary" disabled={busy || parts.length === 0 || missing.length > 0 || usable.length === 0} onClick={start}>
              Start mock
            </button>
          </div>
          {missing.length > 0 && (
            <p className="form-hint">
              Import exercises with an answer key for Part {missing.map((p) => PARTS[p].number).join(", ")}, or untick{" "}
              {missing.length === 1 ? "it" : "them"}.
            </p>
          )}
          {failure && <p className="form-error">{failure}</p>}
        </section>
      )}

      <section className="mock-history">
        <h2 className="section-title">History</h2>
        {!data?.mocks.filter((m) => m.submittedAt).length ? (
          <p className="muted mock-empty">Your finished mocks will appear here.</p>
        ) : (
          <table className="ex-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Mock</th>
                <th scope="col" className="r hide-sm">
                  Time
                </th>
                <th scope="col" className="r hide-sm">
                  {SECTIONS.reading.name}
                </th>
                <th scope="col" className="r hide-sm">
                  {SECTIONS.useOfEnglish.name}
                </th>
                <th scope="col" className="r">
                  Overall
                </th>
              </tr>
            </thead>
            <tbody>
              {data.mocks
                .filter((m) => m.submittedAt)
                .map((m) => {
                  const overall = mockOverall(m);
                  return (
                    <tr key={m.id} className="mock-row" onClick={() => navigate(`/mock/${m.id}`)}>
                      <td className="num muted">{shortDate(m.submittedAt!)}</td>
                      <td>
                        <Link to={`/mock/${m.id}`}>{partsLabel(m.parts)}</Link>
                      </td>
                      <td className="num r muted hide-sm">
                        {m.durationS === null ? "—" : minutes(m.durationS)} / {minutes(m.timeLimitS)}
                      </td>
                      <td className="num r hide-sm">
                        <ScoreCell score={m.readingScale} hasData={m.readingRaw !== null} />
                      </td>
                      <td className="num r hide-sm">
                        <ScoreCell score={m.uoeScale} hasData={m.uoeRaw !== null} />
                      </td>
                      <td className="num r">
                        {overall === null ? (
                          <span className="muted">—</span>
                        ) : (
                          <>
                            <ScoreCell score={overall.score} hasData />
                            {overall.count < 5 && <span className="muted mock-count"> ({overall.count}/5)</span>}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function ScoreCell({ score, hasData }: { score: number | null; hasData: boolean }) {
  if (!hasData) return <span className="muted">—</span>;
  return (
    <>
      <strong>{score ?? "<142"}</strong> <span className="muted">{bandOf(score).cefr}</span>
    </>
  );
}
