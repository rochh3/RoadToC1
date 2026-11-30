import { useMemo } from "react";
import { Link } from "react-router";
import { PARTS, SECTIONS, bandOf, projectSection, type PartId, type Stats ,
  bandLabel,
} from "@roadtoc1/shared";
import { useQuery } from "../lib/api.ts";
import { ScaleBar } from "../components/ScaleBar.tsx";
import { ScoreCalculator, usePersistentCalc } from "../components/ScoreCalculator.tsx";

export function useEstimates() {
  const { data } = useQuery<Stats>("/stats");
  return useMemo(() => {
    if (!data) return null;
    const acc: Partial<Record<PartId, number>> = {};
    for (const [p, v] of Object.entries(data.recentAccuracy)) acc[p as PartId] = v!.accuracy;
    return {
      stats: data,
      reading: projectSection("reading", acc),
      useOfEnglish: projectSection("useOfEnglish", acc),
    };
  }, [data]);
}

export function ScorePage() {
  const est = useEstimates();
  const [calc, setCalc] = usePersistentCalc("roadtoc1.calculator.v2");

  const useEstimate = () =>
    setCalc({
      ...calc,
      byPart: { ...calc.byPart, reading: false, useOfEnglish: false },
      total: {
        ...calc.total,
        ...(est?.reading ? { reading: String(Math.round(est.reading.raw)) } : {}),
        ...(est?.useOfEnglish ? { useOfEnglish: String(Math.round(est.useOfEnglish.raw)) } : {}),
      },
    });

  return (
    <div className="container">
      <header className="page-header">
        <p className="eyebrow">Cambridge English Scale</p>
        <h1>Your C1 Advanced score</h1>
        <p className="lede">
          An estimate on the 142–210 scale used for C1 Advanced results, based on the official conversion tables for
          practice tests. Use it as a guide to your readiness, not a prediction of your exact result.
        </p>
      </header>

      {/* ── Estimación desde la práctica ── */}
      <section className="panel stat-card score-estimate">
        <header className="card-head">
          <div>
            <h2>From your practice</h2>
            <p className="muted">Your last five checked attempts in each part, projected to a full paper.</p>
          </div>
        </header>
        <div className="estimate-grid">
          {(["reading", "useOfEnglish"] as const).map((id) => {
            const p = est?.[id];
            const band = bandOf(p?.score ?? null);
            return (
              <div key={id} className="estimate">
                <div className="estimate-head">
                  <div>
                    <p className="eyebrow">{SECTIONS[id].name}</p>
                    <p className="estimate-score">
                      {p ? (p.score ?? "<142") : "—"}
                      {p && <span className="estimate-band">{bandLabel(p.score)}</span>}
                    </p>
                  </div>
                  {p && (
                    <p className="estimate-raw num">
                      ≈ {p.raw} / {SECTIONS[id].max}
                    </p>
                  )}
                </div>
                <ScaleBar score={p?.score ?? null} />
                <p className="estimate-note">
                  {!p
                    ? `No checked attempts yet in ${SECTIONS[id].note}.`
                    : p.partsMissing.length
                      ? `Based on Part ${p.partsDone.map((x) => PARTS[x].number).join(", ")}. Practise Part ${p.partsMissing
                          .map((x) => PARTS[x].number)
                          .join(", ")} for a full picture.`
                      : `Based on all of ${SECTIONS[id].note}.`}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Calculadora ── */}
      <section className="panel stat-card calculator">
        <header className="card-head">
          <div>
            <h2>Score calculator</h2>
            <p className="muted">
              Enter the marks you have — one paper is enough. Each paper shows its level straight away, and the overall
              estimate updates as you add more. Open “Enter by part” to type the mark of each part instead of the total.
            </p>
          </div>
          {(est?.reading || est?.useOfEnglish) && (
            <button className="btn" onClick={useEstimate}>
              Fill in my practice estimate
            </button>
          )}
        </header>
        <ScoreCalculator state={calc} onChange={setCalc} />
        {(calc.total && Object.values(calc.total).some(Boolean)) || Object.values(calc.parts).some(Boolean) ? (
          <button className="link-btn calc-clear" onClick={() => setCalc({ total: {}, parts: {}, byPart: {} })}>
            Clear all marks
          </button>
        ) : null}
      </section>

      <p className="fineprint">
        Conversion points from Cambridge Assessment English, “Converting practice test scores to Cambridge English Scale
        scores” (C1 Advanced). Values between the published points are interpolated. Cambridge advises reviewing
        results within about three points of a level boundary, and notes that practice-test conversions indicate
        readiness rather than predict a live result. Grades: A 200–210 (C2), B 193–199 (C1), C 180–192 (C1), Level B2
        160–179. <Link to="/progress">See your progress</Link>.
      </p>
    </div>
  );
}
