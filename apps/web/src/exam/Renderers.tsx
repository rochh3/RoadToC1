import { Fragment, type ReactNode } from "react";
import type { ExerciseContent, GradeResult, Responses, Uoe4Content } from "@roadtoc1/shared";
import { ChoiceGap, ExampleGap, OpenGap, markOf } from "./Gaps.tsx";

export interface RendererProps {
  content: ExerciseContent;
  responses: Responses;
  result: GradeResult | null;
  onAnswer: (n: number, v: string) => void;
  onFocusItem: (n: number) => void;
}

const GAP_RE = /\[\[(\d{1,2})\]\]/g;

/** Parts 1–3: texto continuo con huecos. */
export function ClozeText({ content, responses, result, onAnswer, onFocusItem }: RendererProps) {
  if (content.part !== "uoe-1" && content.part !== "uoe-2" && content.part !== "uoe-3") return null;
  const readOnly = !!result;
  const byNumber = new Map(content.items.map((i) => [i.number, i]));
  const resultOf = (n: number) => result?.items.find((r) => r.number === n);

  const exampleAnswer = (() => {
    const ex = content.example;
    if (!ex) return null;
    if (content.part === "uoe-1" && ex.options) {
      const idx = "ABCD".indexOf(ex.answer.toUpperCase());
      return idx >= 0 ? ex.options[idx] ?? ex.answer : ex.answer;
    }
    return ex.answer;
  })();

  const renderGap = (n: number): ReactNode => {
    if (n === 0) {
      const stem = content.part === "uoe-3" ? content.example?.stem : undefined;
      return exampleAnswer ? <ExampleGap answer={exampleAnswer} stem={stem} /> : null;
    }
    const item = byNumber.get(n);
    if (!item) return null;
    const common = {
      number: n,
      value: responses[String(n)] ?? "",
      onChange: (v: string) => onAnswer(n, v),
      onFocus: () => onFocusItem(n),
      readOnly,
      result: resultOf(n),
    };
    if (content.part === "uoe-1" && "options" in item) return <ChoiceGap {...common} options={item.options} />;
    if (content.part === "uoe-3" && "stem" in item) return <OpenGap {...common} stem={item.stem.toUpperCase()} />;
    return <OpenGap {...common} />;
  };

  const paragraphs = content.text.split(/\n\s*\n/);
  return (
    <div className="exam-text">
      {paragraphs.map((p, i) => {
        const parts: ReactNode[] = [];
        let last = 0;
        for (const m of p.matchAll(GAP_RE)) {
          parts.push(p.slice(last, m.index));
          parts.push(<Fragment key={`g${m.index}`}>{renderGap(Number(m[1]))}</Fragment>);
          last = (m.index ?? 0) + m[0].length;
        }
        parts.push(p.slice(last));
        return (
          <p key={i} data-hl={`p${i}`}>
            {parts}
          </p>
        );
      })}
    </div>
  );
}

/** Part 4: frases independientes con palabra clave. */
export function Transformations({ content, responses, result, onAnswer, onFocusItem }: RendererProps) {
  if (content.part !== "uoe-4") return null;
  const c = content as Uoe4Content;
  const readOnly = !!result;
  return (
    <ol className="kwt-list">
      {c.example && (
        <li className="kwt kwt-example">
          <span className="kwt-num num">0</span>
          <div className="kwt-body">
            <p className="kwt-sentence" data-hl="ex-s">{c.example.sentence}</p>
            <p className="kwt-keyword">{c.example.keyword.toUpperCase()}</p>
            <p className="kwt-line" data-hl="ex-l">
              {c.example.before} <span className="kwt-example-answer" data-skip>{c.example.answer}</span> {c.example.after}
            </p>
          </div>
        </li>
      )}
      {c.items.map((it) => {
        const r = result?.items.find((x) => x.number === it.number);
        const mark = markOf(r);
        const value = responses[String(it.number)] ?? "";
        return (
          <li key={it.number} className={`kwt ${mark ? `is-${mark}` : ""}`} id={`q-${it.number}`}>
            <span className="kwt-num num">{it.number}</span>
            <div className="kwt-body">
              <p className="kwt-sentence" data-hl={`q${it.number}-s`}>
                {it.sentence}
              </p>
              <p className="kwt-keyword">{it.keyword.toUpperCase()}</p>
              <p className="kwt-line" data-hl={`q${it.number}-l`}>
                {it.before}{" "}
                <input
                  data-gap={it.number}
                  className="kwt-input"
                  aria-label={`Question ${it.number}: complete with three to six words including ${it.keyword}`}
                  value={value}
                  onChange={(e) => onAnswer(it.number, e.target.value)}
                  onFocus={() => onFocusItem(it.number)}
                  readOnly={readOnly}
                  spellCheck={false}
                  autoComplete="off"
                  maxLength={80}
                />{" "}
                {it.after}
              </p>
              {r && mark && (
                <div className="kwt-feedback">
                  <span className={`score-chip is-${mark}`}>
                    {r.points}/{r.maxPoints}
                  </span>
                  {r.note && <span>{r.note}</span>}
                  {mark !== "correct" && (
                    <span>
                      Answer: <strong>{r.expected[0]}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
