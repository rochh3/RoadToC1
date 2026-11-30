import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { TAGS, type DrillDTO, type DrillQuestion, type VaultNoteSummary } from "@roadtoc1/shared";
import { api, useQuery } from "../lib/api.ts";
import { vaultHref } from "../lib/vault.ts";
import { Markdown } from "../components/Markdown.tsx";
import { Icon } from "../components/Icon.tsx";

const INSTRUCTIONS: Record<DrillQuestion["part"], string> = {
  "uoe-1": "Choose the word or phrase that best fits the gap.",
  "uoe-2": "Write one word in the gap.",
  "uoe-3": "Use the word in capitals to form a word that fits the gap.",
  "uoe-4": "Complete the second sentence so that it means the same as the first, using the word given. Use 3–6 words.",
};

const ORIGIN: Record<DrillQuestion["origin"], string> = { mistake: "Your mistake", similar: "Same topic", new: "New" };

/** Un repaso: una pregunta cada vez, con corrección al momento. */
export function DrillPage() {
  const { id } = useParams();
  const { data, error } = useQuery<DrillDTO>(`/drills/${Number(id)}`);
  const [drill, setDrill] = useState<DrillDTO>();
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    if (!data) return;
    setDrill(data);
    const first = data.questions.findIndex((q) => !q.answer);
    setCurrent(first < 0 ? data.questions.length : first);
  }, [data]);
  const { data: notes } = useQuery<Partial<Record<string, VaultNoteSummary>>>(
    drill?.tags.length ? `/vault/for-tags?tags=${encodeURIComponent([...new Set(drill.questions.flatMap((q) => q.tags))].join(","))}` : null,
  );

  if (error)
    return (
      <div className="container narrow">
        <p className="notice notice-error">This drill could not be found.</p>
        <Link to="/review" className="btn">
          Back to Review
        </Link>
      </div>
    );
  if (!drill) return <div className="container" aria-busy />;

  const total = drill.questions.length;
  const done = drill.questions.filter((q) => q.answer).length;
  const q = drill.questions[current];
  const onAnswered = (nq: DrillQuestion) => setDrill((d) => d && { ...d, questions: d.questions.map((x) => (x.index === nq.index ? nq : x)) });

  return (
    <div className="container narrow drill">
      <nav className="crumbs">
        <Link to="/review">← Review</Link>
      </nav>
      <header className="drill-head">
        <div>
          <p className="eyebrow">{drill.title}</p>
          <p className="drill-progress num">
            {Math.min(current + 1, total)} / {total}
          </p>
        </div>
        <div className="drill-bar" aria-hidden>
          <span style={{ width: `${(100 * done) / total}%` }} />
        </div>
      </header>

      {q ? (
        <QuestionCard
          key={q.index}
          drillId={drill.id}
          q={q}
          notes={notes ?? {}}
          onAnswered={onAnswered}
          onNext={() =>
            setCurrent((c) => {
              const after = drill.questions.findIndex((x, i) => i > c && !x.answer);
              if (after >= 0) return after;
              const any = drill.questions.findIndex((x) => !x.answer);
              return any >= 0 ? any : total;
            })
          }
          last={drill.questions.every((x) => x.answer)}
        />
      ) : (
        <Summary drill={drill} />
      )}

      <ol className="drill-dots" aria-label="Questions">
        {drill.questions.map((x) => (
          <li key={x.index}>
            <button
              className={`drill-dot ${x.index === current ? "is-current" : ""} ${x.answer ? (x.answer.result.correct ? "is-correct" : "is-incorrect") : ""}`}
              onClick={() => setCurrent(x.index)}
              aria-label={`Question ${x.index + 1}`}
            >
              {x.index + 1}
            </button>
          </li>
        ))}
        {done === total && (
          <li>
            <button className={`drill-dot drill-dot-end ${current >= total ? "is-current" : ""}`} onClick={() => setCurrent(total)}>
              Results
            </button>
          </li>
        )}
      </ol>
    </div>
  );
}

function QuestionCard({
  drillId,
  q,
  notes,
  onAnswered,
  onNext,
  last,
}: {
  drillId: number;
  q: DrillQuestion;
  notes: Partial<Record<string, VaultNoteSummary>>;
  onAnswered: (q: DrillQuestion) => void;
  onNext: () => void;
  last: boolean;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const a = q.answer;

  useEffect(() => {
    (a ? next.current : input.current)?.focus();
  }, [a]);

  const check = async (given: string) => {
    if (a || busy || !given.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      onAnswered(await api<DrillQuestion>(`/drills/${drillId}/answers/${q.index}`, { method: "POST", body: JSON.stringify({ given }) }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void check(value);
  };

  const gap = (
    <input
      ref={input}
      className={`drill-input ${a ? (a.result.correct ? "is-correct" : "is-incorrect") : ""}`}
      value={a ? a.given : value}
      readOnly={!!a}
      onChange={(e) => setValue(e.target.value)}
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      aria-label="Your answer"
      size={q.part === "uoe-4" ? 28 : 12}
    />
  );
  const [pre, post] = q.prompt.split("___");
  const tipNotes = [...new Map(q.tags.map((t) => notes[t]).filter((n): n is VaultNoteSummary => !!n).map((n) => [n.path, n])).values()];

  return (
    <form className="panel drill-card" onSubmit={submit}>
      <p className="drill-meta">
        <span className={`drill-origin is-${q.origin}`}>{ORIGIN[q.origin]}</span>
        {q.source && <span className="muted">{q.source.label}</span>}
        {q.tags.map((t) => (
          <span key={t} className="tag">
            {TAGS[t]}
          </span>
        ))}
      </p>
      <p className="drill-instr">{INSTRUCTIONS[q.part]}</p>

      {q.part === "uoe-4" ? (
        <div className="drill-text">
          <p>{q.sentence}</p>
          <p className="drill-keyword">{q.keyword?.toUpperCase()}</p>
          <p>
            {q.before} {gap} {q.after}
          </p>
        </div>
      ) : (
        <div className="drill-text">
          <p>
            {pre}
            {q.part === "uoe-1" ? <span className="drill-blank">{a ? a.given : value || "   "}</span> : gap}
            {post}
            {q.part === "uoe-3" && <span className="drill-stem">{q.stem?.toUpperCase()}</span>}
          </p>
        </div>
      )}

      {q.part === "uoe-1" && q.options && (
        <div className="drill-options" role="radiogroup" aria-label="Options">
          {(["A", "B", "C", "D"] as const).map((k) => {
            const state = a ? (a.result.expected.includes(k) ? "is-correct" : a.given === k ? "is-incorrect" : "") : value === k ? "is-on" : "";
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={value === k}
                className={`drill-option ${state}`}
                disabled={!!a}
                onClick={() => {
                  setValue(k);
                  void check(k);
                }}
              >
                <span className="num">{k}</span> {q.options![k]}
              </button>
            );
          })}
        </div>
      )}

      {error && <p className="form-error">{error}</p>}

      {a ? (
        <div className={`drill-feedback ${a.result.correct ? "is-correct" : "is-incorrect"}`}>
          <p className="drill-verdict">
            {a.result.correct ? (
              <>
                <Icon name="check" /> Correct
              </>
            ) : (
              <>
                {a.result.points > 0 ? `Half right (${a.result.points}/${a.result.maxPoints})` : "Not quite"} — correct:{" "}
                <strong>{a.result.expected.slice(0, 4).join(" / ")}</strong>
              </>
            )}
          </p>
          {a.result.note && <p className="muted">{a.result.note}</p>}
          {a.explanation && <p className="drill-expl">{a.explanation}</p>}
          {!a.result.correct &&
            tipNotes.map((n) => (
              <div key={n.path} className="vault-tip">
                <p className="vault-tip-head">
                  <span className="vault-tip-label">Remember</span>
                  <Link to={vaultHref(n.path)} className="vault-tip-note">
                    {n.title}
                  </Link>
                </p>
                {n.tip && (
                  <div className="vault-tip-text">
                    <Markdown text={n.tip} />
                  </div>
                )}
              </div>
            ))}
          <div className="drill-actions">
            {q.source && (
              <Link to={`/exercise/${q.source.exerciseId}`} className="link-btn">
                See the whole exercise
              </Link>
            )}
            <button ref={next} type="button" className="btn btn-primary" onClick={onNext}>
              {last ? "See results" : "Next"} <Icon name="arrowRight" />
            </button>
          </div>
        </div>
      ) : (
        q.part !== "uoe-1" && (
          <div className="drill-actions">
            <button className="btn btn-primary" disabled={busy || !value.trim()}>
              <Icon name="check" /> Check
            </button>
          </div>
        )
      )}
    </form>
  );
}

function Summary({ drill }: { drill: DrillDTO }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const wrong = drill.questions.filter((q) => q.answer && !q.answer.result.correct);
  const correct = drill.questions.filter((q) => q.answer?.result.correct).length;
  const wrongTags = [...new Set(wrong.flatMap((q) => q.tags))].slice(0, 3);

  const go = async (body: object) => {
    setBusy(true);
    setError(undefined);
    try {
      const d = await api<DrillDTO>("/drills", { method: "POST", body: JSON.stringify(body) });
      navigate(d.status === "ready" ? `/drill/${d.id}` : "/review");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <section className="panel drill-card drill-summary">
      <p className="eyebrow">Results</p>
      <p className="review-big num">
        {correct}/{drill.questions.length}
      </p>
      <p className="muted">
        {wrong.length
          ? `${wrong.length} still to master. They stay on your list until you get them right.`
          : "All correct — these mistakes are off your list."}
      </p>
      {wrong.length > 0 && (
        <ul className="drill-wrong">
          {wrong.map((q) => (
            <li key={q.index}>
              <span className="drill-wrong-q">{q.part === "uoe-4" ? q.sentence : q.prompt}</span>
              <span>
                <s>{q.answer!.given || "—"}</s> → <strong>{q.answer!.result.expected.slice(0, 3).join(" / ")}</strong>
              </span>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="form-error">{error}</p>}
      <div className="drill-actions">
        <Link to="/review" className="btn">
          Back to Review
        </Link>
        {wrongTags.length > 0 && (
          <button className="btn" disabled={busy} onClick={() => go({ kind: "generated", tags: wrongTags })}>
            New sentences with Claude
          </button>
        )}
        <button className="btn btn-primary" disabled={busy} onClick={() => go({})}>
          Review my mistakes again
        </button>
      </div>
    </section>
  );
}
