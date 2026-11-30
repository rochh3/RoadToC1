import { useRef, useState } from "react";
import { Link } from "react-router";
import {
  PARTS,
  SECTIONS,
  bandOf,
  overallScore,
  sectionOfPart,
  toScale,
  type MockDTO,
  type SectionId,
  bandLabel,
} from "@roadtoc1/shared";
import { api } from "../lib/api.ts";
import { formatClock } from "../lib/useAttempt.ts";
import { Wordmark } from "../components/Layout.tsx";
import { ScaleBar } from "../components/ScaleBar.tsx";
import { EMPTY_CALC, ScoreCalculator, computeSection, usePersistentCalc, type CalcState } from "../components/ScoreCalculator.tsx";
import { minutes, partsLabel, shortDate } from "../pages/MocksPage.tsx";

type Manual = "writing" | "listening" | "speaking";

export function MockResult({ mock, onChange }: { mock: MockDTO; onChange: (m: MockDTO) => void }) {
  const [saveError, setSaveError] = useState<string>();
  const [calc, setCalc] = usePersistentCalc(`roadtoc1.mock.${mock.id}`, {
    ...EMPTY_CALC,
    total: {
      writing: mock.writingRaw?.toString() ?? "",
      listening: mock.listeningRaw?.toString() ?? "",
      speaking: mock.speakingRaw?.toString() ?? "",
    },
  });
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Guarda en el servidor el total (calculado o escrito) de Writing, Listening y Speaking.
  const onCalc = (next: CalcState) => {
    setCalc(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      setSaveError(undefined);
      const body: Record<Manual, number | null> = { writing: null, listening: null, speaking: null };
      for (const k of ["writing", "listening", "speaking"] as const) body[k] = computeSection(next, k).raw ?? null;
      try {
        onChange(await api<MockDTO>(`/mocks/${mock.id}`, { method: "PATCH", body: JSON.stringify(body) }));
      } catch (e) {
        setSaveError((e as Error).message);
      }
    }, 600);
  };

  const fixed: Partial<Record<SectionId, { raw: number; score: number | null; note: string }>> = {};
  if (mock.readingRaw !== null) fixed.reading = { raw: mock.readingRaw, score: mock.readingScale, note: "From this mock" };
  if (mock.uoeRaw !== null) fixed.useOfEnglish = { raw: mock.uoeRaw, score: mock.uoeScale, note: "From this mock" };

  const projected = (section: "reading" | "useOfEnglish") => {
    const parts = SECTIONS[section].parts!;
    const done = mock.sections.filter((s) => sectionOfPart(s.part) === section).map((s) => s.part);
    return { done, missing: parts.filter((p) => !done.includes(p)) };
  };

  return (
    <div className="shell mock-result-page">
      <header className="topbar">
        <div className="topbar-inner">
          <Wordmark />
          <nav className="nav">
            <Link to="/mock" className="nav-link">
              ← All mocks
            </Link>
          </nav>
        </div>
      </header>
      <main className="page">
        <div className="container">
          <header className="page-header">
            <p className="eyebrow">
              Mock · {shortDate(mock.submittedAt!)} · {partsLabel(mock.parts)}
            </p>
            <h1>Your result</h1>
            <p className="lede">
              Time used: <strong className="num">{mock.durationS === null ? "—" : formatClock(mock.durationS)}</strong> of{" "}
              {minutes(mock.timeLimitS)}.
            </p>
          </header>

          <div className="estimate-grid mock-scores">
            {(["reading", "useOfEnglish"] as const).map((id) => {
              const raw = id === "reading" ? mock.readingRaw : mock.uoeRaw;
              const score = id === "reading" ? mock.readingScale : mock.uoeScale;
              const { done, missing } = projected(id);
              const band = bandOf(score);
              return (
                <section key={id} className="panel stat-card estimate">
                  <div className="estimate-head">
                    <div>
                      <p className="eyebrow">{SECTIONS[id].name}</p>
                      <p className="estimate-score">
                        {raw === null ? "—" : (score ?? "<142")}
                        {raw !== null && (
                          <span className="estimate-band">
                            {bandLabel(score ?? null)}
                          </span>
                        )}
                      </p>
                    </div>
                    {raw !== null && (
                      <p className="estimate-raw num">
                        {raw} / {SECTIONS[id].max}
                      </p>
                    )}
                  </div>
                  <ScaleBar score={raw === null ? null : score} />
                  <p className="estimate-note">
                    {raw === null
                      ? `Not included in this mock (${SECTIONS[id].note}).`
                      : missing.length
                        ? `Estimated from Part ${done.map((p) => PARTS[p].number).join(", ")} — Part ${missing
                            .map((p) => PARTS[p].number)
                            .join(", ")} not included.`
                        : "All parts of this section were included."}
                  </p>
                </section>
              );
            })}
          </div>

          <section className="panel stat-card">
            <header className="card-head">
              <h2>By part</h2>
            </header>
            <table className="ex-table">
              <thead>
                <tr>
                  <th scope="col">Part</th>
                  <th scope="col" className="hide-sm">Exercise</th>
                  <th scope="col" className="r">
                    Score
                  </th>
                  <th scope="col">
                    <span className="visually-hidden">Review</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {mock.sections.map((s) => {
                  const r = s.attempt.result;
                  const pct = r && r.maxPoints ? Math.round((100 * r.points) / r.maxPoints) : null;
                  return (
                    <tr key={s.attemptId}>
                      <td className="num">
                        <strong>Part {PARTS[s.part].number}</strong> <span className="muted">{PARTS[s.part].name}</span>
                      </td>
                      <td className="hide-sm">
                        Exercise {s.exercise.number} · {s.exercise.title}
                      </td>
                      <td className="num r">
                        {r ? (
                          <>
                            {r.points}/{r.maxPoints} <span className="muted">· {pct}%</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="r">
                        <Link to={`/exercise/${s.exerciseId}?attempt=${s.attemptId}&mock=${mock.id}`} className="btn">
                          Review
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <section className="panel stat-card calculator">
            <header className="card-head">
              <div>
                <h2>Complete the exam</h2>
                <p className="muted">
                  Reading and Use of English come from this mock. Add any other paper you have a mark for — by total or
                  part by part — and the overall estimate updates. They are saved with this mock.
                </p>
              </div>
            </header>
            <ScoreCalculator state={calc} onChange={onCalc} fixed={fixed} />
            {saveError && <p className="form-error">{saveError}</p>}
          </section>

          <div className="mock-actions">
            <Link to="/mock" className="btn">
              All mocks
            </Link>
            <Link to="/mock" className="btn btn-primary">
              Start another mock
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
