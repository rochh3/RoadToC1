/**
 * Reading Parts 5–8: pantalla dividida (texto a la izquierda, preguntas a la derecha), como en el examen por
 * ordenador. Part 7 permite arrastrar párrafos a los huecos, o seleccionarlos con clic/teclado.
 */
import { Fragment, useState, type DragEvent, type ReactNode } from "react";
import type {
  ExerciseContent,
  ItemResult,
  Reading5Content,
  Reading6Content,
  Reading7Content,
  Reading8Content,
  SectionT,
} from "@roadtoc1/shared";
import { markOf } from "./Gaps.tsx";
import type { RendererProps } from "./Renderers.tsx";

/** En el móvil no se puede arrastrar: se toca el párrafo y luego el hueco. */
const TOUCH = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

export const isReading = (c: ExerciseContent) => c.part.startsWith("reading-");

const resultOf = (r: RendererProps["result"], n: number): ItemResult | undefined => r?.items.find((x) => x.number === n);

const paras = (text: string, prefix: string) =>
  text.split(/\n\s*\n/).map((p, i) => (
    <p key={i} data-hl={`${prefix}${i}`}>
      {p}
    </p>
  ));

// ── Estado compartido de Part 7 (párrafo seleccionado para colocar) ─────────

export function useParagraphPick() {
  const [picked, setPicked] = useState<string | null>(null);
  return { picked, setPicked };
}
export type ParagraphPick = ReturnType<typeof useParagraphPick>;

// ── Panel de texto ───────────────────────────────────────────────────────────

export function ReadingText(props: RendererProps & { pick: ParagraphPick }) {
  const c = props.content;
  if (c.part === "reading-5") {
    return <div className="reading-text">{paras((c as Reading5Content).text, "t")}</div>;
  }
  if (c.part === "reading-6" || c.part === "reading-8") {
    return <Sections sections={(c as Reading6Content | Reading8Content).sections} />;
  }
  if (c.part === "reading-7") return <GappedText {...props} content={c as Reading7Content} />;
  return null;
}

function Sections({ sections }: { sections: SectionT[] }) {
  return (
    <div className="reading-text">
      {sections.map((s) => (
        <section key={s.key} className="reading-section" id={`sec-${s.key}`}>
          <h3>
            <span className="sec-key">{s.key}</span>
            {s.title}
          </h3>
          {paras(s.text, `s${s.key}-`)}
        </section>
      ))}
    </div>
  );
}

const GAP_RE = /\[\[(\d{1,2})\]\]/g;

function GappedText({ content, responses, result, onAnswer, onFocusItem, pick }: RendererProps & { content: Reading7Content; pick: ParagraphPick }) {
  const readOnly = !!result;
  const byKey = new Map(content.paragraphs.map((p) => [p.key, p]));
  const [over, setOver] = useState<number | null>(null);

  const place = (n: number, key: string) => {
    // Cada párrafo va en un solo hueco: si ya estaba en otro, se mueve.
    for (const [num, v] of Object.entries(responses)) if (v === key && Number(num) !== n) onAnswer(Number(num), "");
    onAnswer(n, key);
    pick.setPicked(null);
  };

  const slot = (n: number): ReactNode => {
    const key = responses[String(n)] ?? "";
    const p = key ? byKey.get(key as SectionT["key"]) : undefined;
    const r = resultOf(result, n);
    const mark = markOf(r);
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      setOver(null);
      const k = e.dataTransfer.getData("text/plain");
      if (!readOnly && byKey.has(k as SectionT["key"])) place(n, k);
    };
    return (
      <div
        className={`para-slot ${p ? "is-filled" : ""} ${over === n ? "is-over" : ""} ${pick.picked && !p ? "is-target" : ""} ${mark ? `is-${mark}` : ""}`}
        id={`q-${n}`}
        data-skip
        onDragOver={(e) => {
          if (readOnly) return;
          e.preventDefault();
          setOver(n);
        }}
        onDragLeave={() => setOver(null)}
        onDrop={onDrop}
      >
        <button
          type="button"
          data-gap={n}
          className="para-slot-btn"
          onFocus={() => onFocusItem(n)}
          onClick={() => {
            if (readOnly) return;
            if (pick.picked) place(n, pick.picked);
            else if (p) onAnswer(n, "");
          }}
          aria-label={p ? `Gap ${n}: paragraph ${p.key}. Press to remove.` : `Gap ${n}: empty${pick.picked ? `. Press to place paragraph ${pick.picked}` : ""}`}
        >
          <span className="gap-num num">{n}</span>
          {p ? (
            <span className="para-slot-text">
              <span className="sec-key">{p.key}</span> {p.text}
            </span>
          ) : (
            <span className="para-slot-hint">{pick.picked ? `Place paragraph ${pick.picked} here` : TOUCH ? "Tap a paragraph, then this gap" : "Drag a paragraph here"}</span>
          )}
        </button>
        {mark && mark !== "correct" && r?.expected[0] && <span className="gap-key">Correct: {r.expected[0]}</span>}
      </div>
    );
  };

  // El texto se parte por huecos; cada hueco es un bloque entre párrafos.
  const chunks: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of content.text.matchAll(GAP_RE)) {
    const before = content.text.slice(last, m.index).trim();
    if (before) chunks.push(<Fragment key={`t${i}`}>{paras(before, `c${i}-`)}</Fragment>);
    chunks.push(<Fragment key={`g${m[1]}`}>{slot(Number(m[1]))}</Fragment>);
    last = (m.index ?? 0) + m[0].length;
    i++;
  }
  const tail = content.text.slice(last).trim();
  if (tail) chunks.push(<Fragment key="tail">{paras(tail, "tail-")}</Fragment>);

  return <div className="reading-text">{chunks}</div>;
}

// ── Panel de preguntas ───────────────────────────────────────────────────────

export function ReadingQuestions(props: RendererProps & { pick: ParagraphPick }) {
  const c = props.content;
  if (c.part === "reading-5") return <MultipleChoice {...props} content={c as Reading5Content} />;
  if (c.part === "reading-6" || c.part === "reading-8") {
    return <Matching {...props} content={c as Reading6Content | Reading8Content} />;
  }
  if (c.part === "reading-7") return <ParagraphBank {...props} content={c as Reading7Content} />;
  return null;
}

function MultipleChoice({ content, responses, result, onAnswer, onFocusItem }: RendererProps & { content: Reading5Content }) {
  const readOnly = !!result;
  return (
    <ol className="rq-list">
      {content.items.map((it) => {
        const r = resultOf(result, it.number);
        const mark = markOf(r);
        const chosen = responses[String(it.number)] ?? "";
        return (
          <li key={it.number} className={`rq ${mark ? `is-${mark}` : ""}`} id={`q-${it.number}`}>
            <p className="rq-stem">
              <span className="rq-num num">{it.number}</span>
              {it.question}
            </p>
            <div className="rq-options" role="radiogroup" aria-label={`Question ${it.number}`}>
              {(["A", "B", "C", "D"] as const).map((k, idx) => {
                const isAnswer = !!r && r.expected[0] === k;
                return (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={chosen === k}
                    data-gap={idx === 0 ? it.number : undefined}
                    className={`rq-option ${chosen === k ? "is-chosen" : ""} ${isAnswer ? "is-answer" : ""}`}
                    onFocus={() => onFocusItem(it.number)}
                    onClick={() => !readOnly && onAnswer(it.number, chosen === k ? "" : k)}
                  >
                    <span className="choice-key">{k}</span>
                    <span>{it.options[k]}</span>
                  </button>
                );
              })}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Matching({ content, responses, result, onAnswer, onFocusItem }: RendererProps & { content: Reading6Content | Reading8Content }) {
  const readOnly = !!result;
  const keys = content.sections.map((s) => s.key);
  return (
    <>
      <p className="rq-help">
        {content.part === "reading-8" ? "The sections may be chosen more than once." : "The texts may be chosen more than once."}
      </p>
      <ol className="rq-list">
        {content.items.map((it) => {
          const r = resultOf(result, it.number);
          const mark = markOf(r);
          const chosen = responses[String(it.number)] ?? "";
          return (
            <li key={it.number} className={`rq rq-match ${mark ? `is-${mark}` : ""}`} id={`q-${it.number}`}>
              <p className="rq-stem">
                <span className="rq-num num">{it.number}</span>
                {it.question}
              </p>
              <div className="seg rq-letters" role="radiogroup" aria-label={`Question ${it.number}`}>
                {keys.map((k, idx) => (
                  <button
                    key={k}
                    role="radio"
                    aria-checked={chosen === k}
                    data-gap={idx === 0 ? it.number : undefined}
                    className={`${chosen === k ? "is-on" : ""} ${r && r.expected[0] === k ? "is-answer" : ""}`}
                    onFocus={() => onFocusItem(it.number)}
                    onClick={() => !readOnly && onAnswer(it.number, chosen === k ? "" : k)}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function ParagraphBank({ content, responses, result, pick }: RendererProps & { content: Reading7Content; pick: ParagraphPick }) {
  const readOnly = !!result;
  const usedIn = new Map(Object.entries(responses).filter(([, v]) => v).map(([n, v]) => [v, Number(n)]));
  return (
    <>
      <p className="rq-help">
        Drag each paragraph into the gap where it fits, or select a paragraph and then a gap. There is one extra paragraph
        you do not need.
      </p>
      <ul className="para-bank">
        {content.paragraphs.map((p) => {
          const gap = usedIn.get(p.key);
          return (
            <li key={p.key}>
              <button
                type="button"
                draggable={!readOnly}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", p.key);
                  e.dataTransfer.effectAllowed = "move";
                }}
                className={`para-card ${gap ? "is-used" : ""} ${pick.picked === p.key ? "is-picked" : ""}`}
                aria-pressed={pick.picked === p.key}
                onClick={() => !readOnly && pick.setPicked(pick.picked === p.key ? null : p.key)}
              >
                <span className="para-card-head">
                  <span className="sec-key">{p.key}</span>
                  {gap ? <span className="para-used">In gap {gap}</span> : <span className="para-grip" aria-hidden>⋮⋮</span>}
                </span>
                <span className="para-card-text" data-hl={`para-${p.key}`}>
                  {p.text}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
