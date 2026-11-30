/**
 * Calculadora de la Cambridge English Scale.
 * - Cada sección muestra su banda en cuanto se rellena.
 * - La nota global se estima con las secciones que haya (no hace falta tener las cinco).
 * - Cada sección (menos Speaking) se puede rellenar por partes desde un desplegable.
 */
import { useEffect, useState } from "react";
import {
  SECTIONS,
  SECTION_IDS,
  SECTION_PARTS,
  bandLabel,
  estimateOverall,
  rawFromParts,
  toScale,
  type SectionId,
} from "@roadtoc1/shared";
import { ScaleBar } from "./ScaleBar.tsx";

export interface CalcState {
  total: Partial<Record<SectionId, string>>;
  /** `${section}:${partKey}` → nota */
  parts: Record<string, string>;
  byPart: Partial<Record<SectionId, boolean>>;
}

export const EMPTY_CALC: CalcState = { total: {}, parts: {}, byPart: {} };

const num = (s: string | undefined) => {
  if (s === undefined || s.trim() === "") return undefined;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
};

export interface SectionResult {
  id: SectionId;
  raw: number | undefined;
  score: number | null | undefined; // undefined = sin rellenar; null = por debajo de 142
  partial: boolean;
  fromParts: string[] | null;
}

export function computeSection(state: CalcState, id: SectionId): SectionResult {
  if (state.byPart[id] && SECTION_PARTS[id]) {
    const values = Object.fromEntries(SECTION_PARTS[id]!.map((p) => [p.key, num(state.parts[`${id}:${p.key}`])]));
    const r = rawFromParts(id, values);
    if (!r) return { id, raw: undefined, score: undefined, partial: false, fromParts: [] };
    return { id, raw: r.raw, score: toScale(id, r.raw), partial: r.partial, fromParts: r.done };
  }
  const raw = num(state.total[id]);
  return { id, raw, score: raw === undefined ? undefined : toScale(id, raw), partial: false, fromParts: null };
}

const bandText = bandLabel;

interface Props {
  state: CalcState;
  onChange: (s: CalcState) => void;
  /** Secciones que vienen dadas (p. ej. Reading y UoE de un simulacro): se muestran pero no se editan. */
  fixed?: Partial<Record<SectionId, { raw: number; score: number | null; note: string }>>;
  sections?: SectionId[];
}

export function ScoreCalculator({ state, onChange, fixed = {}, sections = SECTION_IDS }: Props) {
  const results: SectionResult[] = SECTION_IDS.map((id) =>
    fixed[id] ? { id, raw: fixed[id]!.raw, score: fixed[id]!.score, partial: false, fromParts: null } : computeSection(state, id),
  );
  const filled = results.filter((r) => r.score !== undefined);
  const overall = estimateOverall(filled.map((r) => r.score ?? null));
  const set = (patch: Partial<CalcState>) => onChange({ ...state, ...patch });

  return (
    <>
      <div className="calc-rows">
        {sections.map((id) => {
          const s = SECTIONS[id];
          const r = results.find((x) => x.id === id)!;
          const parts = SECTION_PARTS[id];
          const open = !!state.byPart[id] && !fixed[id];
          return (
            <div key={id} className={`calc-block ${open ? "is-open" : ""}`}>
              <div className="calc-row">
                <div className="calc-label">
                  <label className="calc-name" htmlFor={`raw-${id}`}>
                    {s.name}
                  </label>
                  <span className="calc-note">{fixed[id]?.note ?? s.note}</span>
                  {parts && !fixed[id] && (
                    <button
                      type="button"
                      className="calc-toggle"
                      aria-expanded={open}
                      onClick={() => set({ byPart: { ...state.byPart, [id]: !open } })}
                    >
                      {open ? "Enter the total instead" : "Enter by part"}
                      <svg viewBox="0 0 10 6" aria-hidden>
                        <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" />
                      </svg>
                    </button>
                  )}
                </div>
                <div className="calc-input">
                  {fixed[id] ? (
                    <span className="calc-fixed num">{fixed[id]!.raw}</span>
                  ) : open ? (
                    <span className="calc-fixed num" title="Calculated from the parts">
                      {r.raw ?? "—"}
                    </span>
                  ) : (
                    <input
                      id={`raw-${id}`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={s.max}
                      step={id === "speaking" ? 0.5 : 1}
                      value={state.total[id] ?? ""}
                      placeholder="—"
                      onChange={(e) => set({ total: { ...state.total, [id]: e.target.value } })}
                    />
                  )}
                  <span className="num">/ {s.max}</span>
                </div>
                <div className="calc-bar">
                  <ScaleBar score={r.score ?? null} compact />
                </div>
                <div className="calc-result">
                  {r.score === undefined ? (
                    <span className="muted">—</span>
                  ) : (
                    <>
                      <span className="num calc-score">{r.score ?? "<142"}</span>
                      <span className="calc-band">{bandText(r.score)}</span>
                    </>
                  )}
                </div>
              </div>

              {open && parts && (
                <div className="calc-parts">
                  {parts.map((p) => (
                    <label key={p.key} className="calc-part">
                      <span className="calc-part-name">
                        <strong>{p.label}</strong>
                        <span>{p.detail}</span>
                      </span>
                      <span className="calc-input">
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={p.max}
                          step={1}
                          value={state.parts[`${id}:${p.key}`] ?? ""}
                          placeholder="—"
                          onChange={(e) => set({ parts: { ...state.parts, [`${id}:${p.key}`]: e.target.value } })}
                        />
                        <span className="num">/ {p.max}</span>
                      </span>
                    </label>
                  ))}
                  {r.partial && r.fromParts && (
                    <p className="calc-parts-note">
                      Estimated from {r.fromParts.join(", ")} only — the missing parts are assumed to go the same way.
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="calc-overall">
        <div>
          <p className="eyebrow">{overall && overall.count < 5 ? "Estimated overall" : "Overall score"}</p>
          <p className="overall-score num">{overall?.score ?? "—"}</p>
        </div>
        <div className="overall-detail">
          {overall ? (
            <>
              <p className="overall-grade">{bandText(overall.score)}</p>
              <p className="muted">
                {overall.count < 5
                  ? `Based on ${filled.map((f) => SECTIONS[f.id].name).join(", ")} (${overall.count} of 5 papers). It will update as you add the others.`
                  : "Average of the five papers."}{" "}
                {overall.score >= 180
                  ? "At this level you would get the C1 Advanced certificate."
                  : overall.score >= 160
                    ? "This would be a B2 result; 180 is needed for C1."
                    : "Below the level for a certificate; 160 is the minimum (B2)."}
                {Math.abs(overall.score - 180) <= 3 && " You are within 3 points of the C1 boundary."}
              </p>
            </>
          ) : (
            <p className="muted">Enter the marks for any paper — even just one — to see what level it corresponds to.</p>
          )}
        </div>
        {overall && (
          <div className="overall-bar">
            <ScaleBar score={overall.score} />
          </div>
        )}
      </div>
    </>
  );
}

/** Estado de la calculadora guardado en este navegador. */
export function usePersistentCalc(key: string, initial: CalcState = EMPTY_CALC) {
  const [state, setState] = useState<CalcState>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null") as CalcState | null;
      return saved && typeof saved === "object" && "total" in saved ? { ...EMPTY_CALC, ...saved } : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      /* sin persistencia */
    }
  }, [key, state]);
  return [state, setState] as const;
}
