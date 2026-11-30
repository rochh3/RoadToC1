/**
 * Gráficas propias en SVG (una sola serie cada una, color de marca, un único eje).
 * Marcas finas, extremos redondeados de 4px anclados a la base, 2px de separación y tooltip al pasar el ratón.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.max(240, e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

interface Tip {
  x: number;
  y: number;
  content: ReactNode;
}

function Tooltip({ tip }: { tip: Tip | null }) {
  if (!tip) return null;
  return (
    <div className="chart-tip" style={{ left: tip.x, top: tip.y }} role="status">
      {tip.content}
    </div>
  );
}

/** Rectángulo con las esquinas superiores redondeadas (base recta sobre el eje). */
function topRounded(x: number, y: number, w: number, h: number, r = 4) {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

// ── Columnas por día ─────────────────────────────────────────────────────────

export interface DayDatum {
  day: string; // YYYY-MM-DD
  value: number;
  tip: ReactNode;
}

export function DayColumns({ data, days = 30, label }: { data: DayDatum[]; days?: number; label: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip | null>(null);
  const H = 160;
  const pad = { top: 12, right: 8, bottom: 22, left: 28 };

  const byDay = new Map(data.map((d) => [d.day, d]));
  const series: (DayDatum & { date: Date })[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - i);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    series.push({ ...(byDay.get(key) ?? { day: key, value: 0, tip: null }), date: dt });
  }
  const max = Math.max(4, ...series.map((s) => s.value));
  const nice = Math.ceil(max / 4) * 4;
  const innerW = width - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const slot = innerW / series.length;
  const barW = Math.max(2, slot - 2); // 2px de separación
  const y = (v: number) => pad.top + innerH - (v / nice) * innerH;
  const ticks = [0, nice / 2, nice];

  return (
    <div className="chart" ref={ref}>
      <svg width={width} height={H} role="img" aria-label={label}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} className="grid" />
            <text x={pad.left - 6} y={y(t)} className="tick" textAnchor="end" dominantBaseline="middle">
              {t}
            </text>
          </g>
        ))}
        {series.map((s, i) => {
          const x = pad.left + i * slot + (slot - barW) / 2;
          const h = (s.value / nice) * innerH;
          const showLabel = i === 0 || i === series.length - 1 || s.date.getDate() === 1 || (series.length <= 14 && i % 2 === 0);
          return (
            <g key={s.day}>
              {s.value > 0 && <path d={topRounded(x, pad.top + innerH - h, barW, h)} className="bar" />}
              {showLabel && (
                <text x={x + barW / 2} y={H - 6} className="tick" textAnchor="middle">
                  {s.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                </text>
              )}
              {/* Zona de hover más grande que la marca */}
              <rect
                x={pad.left + i * slot}
                y={pad.top}
                width={slot}
                height={innerH}
                fill="transparent"
                onMouseEnter={() =>
                  setTip({
                    x: pad.left + i * slot + slot / 2,
                    y: y(s.value) - 8,
                    content: (
                      <>
                        <strong>{s.date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</strong>
                        {s.tip ?? <span>No practice</span>}
                      </>
                    ),
                  })
                }
                onMouseLeave={() => setTip(null)}
              />
            </g>
          );
        })}
        <line x1={pad.left} x2={width - pad.right} y1={pad.top + innerH} y2={pad.top + innerH} className="axis" />
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}

// ── Línea de puntuación ──────────────────────────────────────────────────────

export interface PointDatum {
  label: string;
  value: number; // 0–100
  tip: ReactNode;
}

export function ScoreLine({ data, label }: { data: PointDatum[]; label: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 160;
  const pad = { top: 12, right: 16, bottom: 22, left: 34 };
  const innerW = width - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v: number) => pad.top + innerH - (v / 100) * innerH;
  const path = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.value)}`).join("");
  const h = hover !== null ? data[hover] : null;

  return (
    <div className="chart" ref={ref}>
      <svg
        width={width}
        height={H}
        role="img"
        aria-label={label}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = e.clientX - r.left;
          let best = 0;
          data.forEach((_, i) => Math.abs(x(i) - px) < Math.abs(x(best) - px) && (best = i));
          setHover(data.length ? best : null);
        }}
        onMouseLeave={() => setHover(null)}
      >
        {[0, 50, 100].map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} className="grid" />
            <text x={pad.left - 6} y={y(t)} className="tick" textAnchor="end" dominantBaseline="middle">
              {t}%
            </text>
          </g>
        ))}
        {data.length > 1 && <path d={path} className="line" />}
        {data.map((d, i) =>
          data.length <= 12 || hover === i ? (
            <circle key={i} cx={x(i)} cy={y(d.value)} r={hover === i ? 5 : 4} className="dot" />
          ) : null,
        )}
        {h && hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + innerH} className="crosshair" />}
        {data.length > 0 && (
          <>
            <text x={x(0)} y={H - 6} className="tick" textAnchor="start">
              {data[0]!.label}
            </text>
            {data.length > 1 && (
              <text x={x(data.length - 1)} y={H - 6} className="tick" textAnchor="end">
                {data[data.length - 1]!.label}
              </text>
            )}
          </>
        )}
      </svg>
      <Tooltip tip={h && hover !== null ? { x: x(hover), y: y(h.value) - 10, content: h.tip } : null} />
    </div>
  );
}

// ── Barras horizontales (acierto por categoría) ─────────────────────────────

export interface HBarDatum {
  key: string;
  label: string;
  value: number; // 0–100
  detail: string;
  muted?: boolean;
}

export function HBars({ data }: { data: HBarDatum[] }) {
  return (
    <ul className="hbars">
      {data.map((d) => (
        <li key={d.key} className={d.muted ? "is-muted" : ""} title={`${d.label}: ${d.value}% correct (${d.detail})`}>
          <span className="hbar-label">{d.label}</span>
          <span className="hbar-track">
            <span className="hbar-fill" style={{ width: `${Math.max(d.value, 1.5)}%` }} />
          </span>
          <span className="hbar-value num">{d.value}%</span>
          <span className="hbar-detail num">{d.detail}</span>
        </li>
      ))}
    </ul>
  );
}
