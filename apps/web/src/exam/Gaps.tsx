import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ItemResult, OptionKey } from "@roadtoc1/shared";

/** Estado visual de un hueco tras corregir. */
export type Mark = "correct" | "incorrect" | "partial" | undefined;

export const markOf = (r: ItemResult | undefined): Mark =>
  !r || r.expected.length === 0 ? undefined : r.correct ? "correct" : r.points > 0 ? "partial" : "incorrect";

interface GapBase {
  number: number;
  value: string;
  onChange: (v: string) => void;
  onFocus: () => void;
  readOnly: boolean;
  result?: ItemResult;
}

/** Enter salta al siguiente hueco (como Tab), para escribir sin soltar el teclado. */
function nextOnEnter(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const all = [...document.querySelectorAll<HTMLElement>("[data-gap]")];
  const i = all.indexOf(e.currentTarget);
  all[i + 1]?.focus();
}

export function OpenGap({ number, value, onChange, onFocus, readOnly, result, stem }: GapBase & { stem?: string }) {
  const mark = markOf(result);
  return (
    <span className={`gap gap-open ${mark ? `is-${mark}` : ""}`} id={`q-${number}`} data-skip>
      <span className="gap-num num" aria-hidden>
        {number}
      </span>
      <input
        data-gap={number}
        aria-label={`Question ${number}${stem ? `, word: ${stem}` : ""}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        onKeyDown={nextOnEnter}
        readOnly={readOnly}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        maxLength={40}
        size={Math.max(8, value.length + 1)}
      />
      {stem && <span className="gap-stem">{stem}</span>}
      {mark && mark !== "correct" && <span className="gap-key">{result!.expected.join(" / ")}</span>}
    </span>
  );
}

export function ChoiceGap({
  number,
  value,
  onChange,
  onFocus,
  readOnly,
  result,
  options,
}: GapBase & { options: Record<OptionKey, string> }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const mark = markOf(result);
  const chosen = value as OptionKey | "";

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const pick = (k: OptionKey) => {
    onChange(k);
    setOpen(false);
    wrap.current?.querySelector<HTMLButtonElement>("[data-gap]")?.focus();
  };

  const keys = Object.keys(options) as OptionKey[];
  return (
    <span ref={wrap} className={`gap gap-choice ${mark ? `is-${mark}` : ""}`} id={`q-${number}`} data-skip>
      <button
        type="button"
        data-gap={number}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Question ${number}${chosen ? `, ${chosen}: ${options[chosen]}` : ", no answer"}`}
        onFocus={onFocus}
        onClick={() => !readOnly && setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (readOnly) return;
          const k = e.key.toUpperCase();
          if ((keys as string[]).includes(k)) {
            e.preventDefault();
            pick(k as OptionKey);
          } else if (e.key === "Escape") setOpen(false);
          else if (e.key === "Enter" && !open) nextOnEnter(e);
        }}
      >
        <span className="gap-num num" aria-hidden>
          {number}
        </span>
        <span className={`gap-choice-text ${chosen ? "" : "is-empty"}`}>{chosen ? options[chosen] : " "}</span>
        {!readOnly && (
          <svg className="gap-caret" viewBox="0 0 10 6" aria-hidden>
            <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        )}
      </button>
      {mark && mark !== "correct" && result!.expected[0] && (
        <span className="gap-key">{options[result!.expected[0] as OptionKey]}</span>
      )}
      {open && (
        <span className="choice-menu" role="listbox" aria-label={`Options for question ${number}`}>
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              role="option"
              aria-selected={chosen === k}
              className={chosen === k ? "is-selected" : ""}
              onClick={() => pick(k)}
            >
              <span className="choice-key">{k}</span>
              {options[k]}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

/** El hueco del ejemplo (0): ya resuelto, solo informativo. */
export function ExampleGap({ answer, stem }: { answer: string; stem?: string }) {
  return (
    <span className="gap gap-example" title="Example" data-skip>
      <span className="gap-num num" aria-hidden>
        0
      </span>
      <span className="gap-example-text">{answer}</span>
      {stem && <span className="gap-stem">{stem.toUpperCase()}</span>}
    </span>
  );
}
