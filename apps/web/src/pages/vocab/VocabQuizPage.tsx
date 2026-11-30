import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  QUIZ_MODE_INFO,
  VOCAB_WORDS,
  buildQuiz,
  checkTyped,
  isQuizMode,
  type QuizQuestion,
} from "@roadtoc1/shared";
import { Icon } from "../../components/Icon.tsx";
import { useVocabProgress, useVocabSet } from "../../lib/vocab.ts";
import { Example } from "./Example.tsx";

interface Answered {
  given: string;
  ok: boolean;
}

const KEYS = ["A", "B", "C", "D"] as const;

/** Una tanda de ejercicios de vocabulario con corrección al momento. */
export function VocabQuizPage() {
  const { topic, mode } = useParams();
  const { progress, error, record } = useVocabProgress();
  const set = useVocabSet(topic, progress);
  const [quiz, setQuiz] = useState<QuizQuestion[]>();
  const [answers, setAnswers] = useState<(Answered | undefined)[]>([]);
  const [current, setCurrent] = useState(0);
  const [round, setRound] = useState(0);
  const validMode = mode === "mixed" || isQuizMode(mode);

  const ready = !!set && !!progress;
  useEffect(() => {
    if (!ready || !validMode) return;
    const q = buildQuiz(set.words, mode as Parameters<typeof buildQuiz>[1], progress);
    setQuiz(q);
    setAnswers(Array(q.length).fill(undefined));
    setCurrent(0);
  }, [ready, validMode, mode, round, set?.id]);

  if (set === null || !validMode)
    return (
      <div className="container narrow empty-page">
        <p className="notice notice-error">This exercise does not exist.</p>
        <Link to="/vocab" className="btn">
          Back to Vocabulary
        </Link>
      </div>
    );
  if (!set || !quiz) return <div className="container" aria-busy />;

  const title = mode === "mixed" ? "Mixed exercises" : QUIZ_MODE_INFO[mode as keyof typeof QUIZ_MODE_INFO].name;
  const total = quiz.length;
  const done = answers.filter(Boolean).length;
  const q = quiz[current];

  if (total === 0)
    return (
      <div className="container narrow">
        <nav className="crumbs">
          <Link to={`/vocab/${set.id}`}>← {set.name}</Link>
        </nav>
        <div className="empty">
          <h2>No words here yet</h2>
          <Link to="/vocab" className="btn btn-primary">
            Choose a topic
          </Link>
        </div>
      </div>
    );

  const onAnswer = (given: string, ok: boolean) => {
    setAnswers((a) => a.map((x, i) => (i === current ? { given, ok } : x)));
    record([{ id: q!.wordId, ok, source: "quiz" }]);
  };

  return (
    <div className="container narrow drill">
      <nav className="crumbs">
        <Link to={`/vocab/${set.id}`}>← {set.name}</Link>
      </nav>
      <header className="drill-head">
        <div>
          <p className="eyebrow">
            {title} · {set.name}
          </p>
          <p className="drill-progress num">
            {Math.min(current + 1, total)} / {total}
          </p>
        </div>
        <div className="drill-bar" aria-hidden>
          <span style={{ width: `${(100 * done) / total}%` }} />
        </div>
      </header>

      {error && <p className="notice notice-error">{error}</p>}

      {q ? (
        <QuestionCard key={`${round}-${current}`} q={q} answered={answers[current]} onAnswer={onAnswer} onNext={() => setCurrent((c) => c + 1)} last={current === total - 1} />
      ) : (
        <Summary quiz={quiz} answers={answers} topic={set.id} onAgain={() => setRound((r) => r + 1)} />
      )}
    </div>
  );
}

function QuestionCard({
  q,
  answered,
  onAnswer,
  onNext,
  last,
}: {
  q: QuizQuestion;
  answered: Answered | undefined;
  onAnswer: (given: string, ok: boolean) => void;
  onNext: () => void;
  last: boolean;
}) {
  const word = VOCAB_WORDS.get(q.wordId)!;
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    (answered ? next.current : input.current)?.focus();
  }, [answered]);

  const choose = (opt: string) => !answered && onAnswer(opt, opt === q.answer);

  // Atajos: 1–4 o A–D para elegir.
  useEffect(() => {
    if (!q.options || answered) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toUpperCase();
      const idx = "1234".includes(k) && k ? Number(k) - 1 : KEYS.indexOf(k as (typeof KEYS)[number]);
      if (idx >= 0 && q.options![idx] !== undefined) choose(q.options![idx]!);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (answered) return onNext();
    if (q.mode === "gap" && value.trim()) onAnswer(value.trim(), checkTyped(word, value));
  };

  const [pre, post] = q.prompt.split("___");

  return (
    <form className="panel drill-card vocab-q" onSubmit={submit}>
      <p className="drill-instr">{QUIZ_MODE_INFO[q.mode].instruction}</p>

      {q.mode === "gap" ? (
        <div className="drill-text">
          <p>
            {pre}
            <input
              ref={input}
              className={`drill-input ${answered ? (answered.ok ? "is-correct" : "is-incorrect") : ""}`}
              value={answered ? answered.given : value}
              readOnly={!!answered}
              onChange={(e) => setValue(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-label="Your answer"
              placeholder={q.hint}
              size={Math.max(8, q.answer.length + 2)}
            />
            {post}
          </p>
          <p className="vocab-q-hint muted">
            Hint: <span className="num">{q.hint}</span> · {word.es}
          </p>
        </div>
      ) : (
        <p className={`vocab-q-prompt ${q.mode === "meaning" ? "is-term" : ""}`}>
          {q.prompt}
          {q.mode === "meaning" && <span className="vocab-q-pos muted"> {word.pos}</span>}
        </p>
      )}

      {q.options && (
        <div className="drill-options" role="radiogroup" aria-label="Options">
          {q.options.map((opt, i) => {
            const state = answered ? (opt === q.answer ? "is-correct" : answered.given === opt ? "is-incorrect" : "") : "";
            return (
              <button key={opt} type="button" role="radio" aria-checked={answered?.given === opt} className={`drill-option ${state}`} disabled={!!answered} onClick={() => choose(opt)}>
                <span className="num">{KEYS[i]}</span> {opt}
              </button>
            );
          })}
        </div>
      )}

      {answered ? (
        <div className={`drill-feedback ${answered.ok ? "is-correct" : "is-incorrect"}`}>
          <p className="drill-verdict">
            {answered.ok ? (
              <>
                <Icon name="check" /> Correct
              </>
            ) : (
              <>
                Not quite{q.mode === "gap" && (
                  <>
                    {" "}— the answer is <strong>{q.answer}</strong>
                  </>
                )}
              </>
            )}
          </p>
          <div className="vocab-q-word">
            <p>
              <strong>{word.term}</strong> <span className="muted">{word.pos}</span> — {word.def} <em className="vocab-es">{word.es}</em>
            </p>
            <p className="vocab-example">
              <Example text={word.example} />
            </p>
          </div>
          <div className="drill-actions">
            <button ref={next} type="submit" className="btn btn-primary">
              {last ? "See results" : "Next"} <Icon name="arrowRight" />
            </button>
          </div>
        </div>
      ) : (
        q.mode === "gap" && (
          <div className="drill-actions">
            <button type="button" className="link-btn" onClick={() => onAnswer("", false)}>
              I don’t know
            </button>
            <button className="btn btn-primary" disabled={!value.trim()}>
              <Icon name="check" /> Check
            </button>
          </div>
        )
      )}
    </form>
  );
}

function Summary({ quiz, answers, topic, onAgain }: { quiz: QuizQuestion[]; answers: (Answered | undefined)[]; topic: string; onAgain: () => void }) {
  const navigate = useNavigate();
  const correct = answers.filter((a) => a?.ok).length;
  const wrong = quiz.filter((_, i) => !answers[i]?.ok).map((q) => VOCAB_WORDS.get(q.wordId)!);

  return (
    <section className="panel drill-card drill-summary">
      <p className="eyebrow">Results</p>
      <p className="review-big num">
        {correct}/{quiz.length}
      </p>
      <p className="muted">{wrong.length ? "These go on your review list until you get them right." : "All correct. Well done."}</p>
      {wrong.length > 0 && (
        <ul className="vocab-missed">
          {wrong.map((w) => (
            <li key={w.id}>
              <strong>{w.term}</strong> <span className="muted">— {w.es}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="drill-actions">
        {wrong.length > 0 && (
          <button className="btn" onClick={() => navigate(`/vocab/${topic}/cards`, { state: { ids: wrong.map((w) => w.id) } })}>
            <Icon name="cards" /> Study these as cards
          </button>
        )}
        <button className="btn btn-primary" onClick={onAgain}>
          <Icon name="repeat" /> New round
        </button>
      </div>
    </section>
  );
}
