import { BANDS, bandOf } from "@roadtoc1/shared";

const MIN = 142;
const MAX = 210;
const pct = (v: number) => ((Math.max(MIN, Math.min(MAX, v)) - MIN) / (MAX - MIN)) * 100;

/** Franja de la Cambridge English Scale (142–210) con las bandas del C1 Advanced y la posición de una nota. */
export function ScaleBar({ score, compact = false }: { score: number | null; compact?: boolean }) {
  const bands = [...BANDS].reverse(); // de menor a mayor
  const b = bandOf(score);
  return (
    <div className={`scalebar ${compact ? "is-compact" : ""}`}>
      <div className="scalebar-track" role="img" aria-label={score === null ? "Below the reported range" : `${score}: ${b.label}`}>
        {bands.map((band, i) => {
          const end = bands[i + 1]?.min ?? MAX + 1;
          return (
            <span
              key={band.label}
              className={`scalebar-band band-${i} ${b.label === band.label ? "is-active" : ""}`}
              style={{ left: `${pct(band.min)}%`, width: `${pct(end) - pct(band.min)}%` }}
            >
              {!compact && band.label !== "Below B2" && (
                <span className="scalebar-band-label">
                  <span className="lbl-long">{band.label}</span>
                  <span className="lbl-short">{band.label.replace("Grade ", "").replace("Level ", "")}</span>
                </span>
              )}
            </span>
          );
        })}
        {score !== null && (
          <span className="scalebar-marker" style={{ left: `${pct(score)}%` }}>
            <span className="scalebar-value num">{score}</span>
          </span>
        )}
      </div>
      {!compact && (
        <div className="scalebar-ticks num" aria-hidden>
          {[142, 160, 180, 193, 200, 210].map((t) => (
            <span key={t} style={{ left: `${pct(t)}%` }}>
              {t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
