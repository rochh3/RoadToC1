/**
 * Simulacro en curso: todas las partes elegidas, seguidas, con cuenta atrás. Al llegar a cero se entrega solo.
 * Cuando ya está entregado, muestra los resultados (MockResult).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { PARTS, type MockDTO, type Responses } from "@roadtoc1/shared";
import { api } from "../lib/api.ts";
import { formatClock } from "../lib/useAttempt.ts";
import { Icon } from "../components/Icon.tsx";
import { ClozeText, Transformations } from "./Renderers.tsx";
import { ReadingQuestions, ReadingText, isReading, useParagraphPick } from "./Reading.tsx";
import { defaultInstructions } from "./ExercisePage.tsx";
import { useHighlighter, type HL } from "./useHighlighter.ts";
import { MockResult } from "./MockResult.tsx";

const SIZES = ["1rem", "1.125rem", "1.3rem"] as const;

export function MockRunPage() {
  const { id } = useParams();
  const [mock, setMock] = useState<MockDTO>();
  const [error, setError] = useState<string>();

  const load = useCallback(() => {
    api<MockDTO>(`/mocks/${Number(id)}`)
      .then(setMock)
      .catch((e: Error) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);

  if (error) {
    return (
      <div className="exam-missing">
        <p>This mock could not be found.</p>
        <Link to="/mock" className="btn">
          Back to mocks
        </Link>
      </div>
    );
  }
  if (!mock) return <div className="exam-loading" aria-busy />;
  return mock.submittedAt ? <MockResult mock={mock} onChange={setMock} /> : <MockRunner mock={mock} onSubmitted={setMock} />;
}

function MockRunner({ mock, onSubmitted }: { mock: MockDTO; onSubmitted: (m: MockDTO) => void }) {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<Record<number, Responses>>(() =>
    Object.fromEntries(mock.sections.map((s) => [s.attemptId, s.attempt.responses])),
  );
  const [highlights, setHighlights] = useState<Record<number, HL[]>>(() =>
    Object.fromEntries(mock.sections.map((s) => [s.attemptId, s.attempt.highlights ?? []])),
  );
  const [current, setCurrent] = useState<number | null>(null);
  const [marking, setMarking] = useState(false);
  const [size, setSize] = useState(1);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const dirty = useRef(new Set<number>());
  const sheet = useRef<HTMLDivElement>(null);
  const pick = useParagraphPick();

  const section = mock.sections[index]!;
  const ex = section.exercise;
  const info = PARTS[section.part];

  // ── Cuenta atrás (desde la hora de inicio guardada en el servidor) ──
  const startedAt = useMemo(() => Date.parse(mock.createdAt.replace(" ", "T") + "Z"), [mock.createdAt]);
  const remainingNow = () => Math.max(0, mock.timeLimitS - Math.round((Date.now() - startedAt) / 1000));
  const [remaining, setRemaining] = useState(remainingNow);

  const submit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const done = await api<MockDTO>(`/mocks/${mock.id}/submit`, {
        method: "POST",
        body: JSON.stringify({ responses, durationS: mock.timeLimitS - remainingNow() }),
      });
      onSubmitted(done);
      window.scrollTo(0, 0);
    } catch {
      setSubmitting(false);
    }
  }, [responses, submitting, mock.id]);

  useEffect(() => {
    const t = setInterval(() => setRemaining(remainingNow()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (remaining === 0) void submit();
  }, [remaining === 0]);

  // ── Guardado automático de la parte que cambia ──
  useEffect(() => {
    if (dirty.current.size === 0) return;
    const t = setTimeout(() => {
      for (const attemptId of dirty.current) {
        void api(`/attempts/${attemptId}`, {
          method: "PUT",
          body: JSON.stringify({ responses: responses[attemptId] ?? {}, highlights: highlights[attemptId] ?? [] }),
        }).catch(() => {});
      }
      dirty.current.clear();
    }, 700);
    return () => clearTimeout(t);
  }, [responses, highlights]);

  const setAnswer = (n: number, v: string) => {
    dirty.current.add(section.attemptId);
    setResponses((r) => ({ ...r, [section.attemptId]: { ...r[section.attemptId], [String(n)]: v } }));
  };
  const setHl = (h: HL[]) => {
    dirty.current.add(section.attemptId);
    setHighlights((all) => ({ ...all, [section.attemptId]: h }));
  };
  const hl = useHighlighter(sheet, highlights[section.attemptId] ?? [], setHl, marking, `${index}-${JSON.stringify(responses[section.attemptId])}`);

  const answered = (attemptId: number, n: number) => !!(responses[attemptId]?.[String(n)] ?? "").trim();
  const totalQ = mock.sections.reduce((a, s) => a + s.exercise.content.items.length, 0);
  const totalA = mock.sections.reduce((a, s) => a + s.exercise.content.items.filter((it) => answered(s.attemptId, it.number)).length, 0);

  const goTo = (i: number, n?: number) => {
    setIndex(i);
    pick.setPicked(null);
    requestAnimationFrame(() => {
      if (n === undefined) {
        document.querySelector(".exam-body")?.scrollTo(0, 0);
        document.querySelectorAll(".split-pane").forEach((el) => el.scrollTo(0, 0));
        return;
      }
      setCurrent(n);
      const el = document.querySelector<HTMLElement>(`[data-gap="${n}"]`);
      el?.focus();
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  };

  const reading = isReading(ex.content);
  const props = {
    content: ex.content,
    responses: responses[section.attemptId] ?? {},
    result: null,
    onAnswer: setAnswer,
    onFocusItem: setCurrent,
  };
  const Renderer = ex.part === "uoe-4" ? Transformations : ClozeText;
  const head = (
    <>
      <p className="exam-instructions">{ex.content.instructions || defaultInstructions(ex)}</p>
      <h1 className="exam-heading">{ex.content.title}</h1>
    </>
  );
  const low = remaining <= 5 * 60;

  return (
    <div className="exam mock" style={{ ["--reading-size" as string]: SIZES[size] }}>
      <header className="exam-top">
        <button className="exam-exit" onClick={() => navigate("/mock")} aria-label="Leave (the clock keeps running)" title="Leave — the clock keeps running">
          <Icon name="arrowLeft" />
        </button>
        <div className="exam-id">
          <span className="eyebrow">Reading and Use of English · Mock</span>
          <span className="exam-title">
            Part {info.number} <span className="muted-title">· {info.name}</span>
          </span>
        </div>
        <div className={`exam-clock mock-clock num ${low ? "is-low" : ""}`} role="timer" aria-live={low ? "polite" : "off"}>
          <Icon name="clock" />
          {formatClock(remaining)}
          <span className="exam-clock-target">left</span>
        </div>
        <div className="exam-tools">
          <span className="save-state num">
            {totalA}/{totalQ} answered
          </span>
          {hl.supported && (
            <button className={`btn ${marking ? "btn-on is-marking" : ""}`} onClick={() => setMarking((m) => !m)} aria-pressed={marking}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
                <path d="M15 4l5 5-9 9H6v-5zM4 21h16" />
              </svg>
              <span className="btn-label">Highlight</span>
            </button>
          )}
          <div className="seg" role="group" aria-label="Text size">
            {SIZES.map((_, i) => (
              <button key={i} className={size === i ? "is-on" : ""} onClick={() => setSize(i)} aria-pressed={size === i}>
                <span style={{ fontSize: 11 + i * 2 }}>A</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="exam-main">
        <main className={`exam-body ${reading ? "is-split" : ""} ${marking ? "is-marking" : ""}`} onMouseUp={hl.onMouseUp}>
          {reading ? (
            <div className="split" ref={sheet} key={section.attemptId}>
              <section className="split-pane split-text" aria-label="Text">
                {head}
                <ReadingText {...props} pick={pick} />
              </section>
              <section className="split-pane split-questions" aria-label="Questions">
                <ReadingQuestions {...props} pick={pick} />
                <PartPager index={index} total={mock.sections.length} goTo={goTo} onFinish={() => setConfirming(true)} />
              </section>
            </div>
          ) : (
            <div className="exam-sheet" ref={sheet} key={section.attemptId}>
              {head}
              <Renderer {...props} />
              <PartPager index={index} total={mock.sections.length} goTo={goTo} onFinish={() => setConfirming(true)} />
            </div>
          )}
        </main>
      </div>

      <footer className="exam-nav mock-nav">
        <ol className="mock-qnav" aria-label="Parts and questions">
          {mock.sections.map((s, i) => (
            <li key={s.attemptId} className={i === index ? "is-current-part" : ""}>
              <button className="mock-part-tab" onClick={() => goTo(i)}>
                Part {PARTS[s.part].number}
              </button>
              {i === index && (
                <span className="qnav">
                  {s.exercise.content.items.map((it) => (
                    <button
                      key={it.number}
                      className={`qnav-btn ${answered(s.attemptId, it.number) ? "is-answered" : ""} ${current === it.number ? "is-current" : ""}`}
                      onClick={() => goTo(i, it.number)}
                      aria-label={`Question ${it.number}`}
                    >
                      <span className="num">{it.number}</span>
                    </button>
                  ))}
                </span>
              )}
              {i !== index && (
                <span className="mock-part-count num">
                  {s.exercise.content.items.filter((it) => answered(s.attemptId, it.number)).length}/{s.exercise.content.items.length}
                </span>
              )}
            </li>
          ))}
        </ol>
        <div className="exam-nav-actions">
          <button className="btn btn-primary" onClick={() => setConfirming(true)} disabled={submitting}>
            <Icon name="check" /> <span>Finish</span>
            <span className="btn-label"> mock</span>
          </button>
        </div>
      </footer>

      {confirming && (
        <div className="dialog-backdrop" onClick={() => setConfirming(false)}>
          <div className="dialog panel" role="alertdialog" aria-modal aria-labelledby="mock-dlg" onClick={(e) => e.stopPropagation()}>
            <h2 id="mock-dlg">Finish the mock?</h2>
            <p className="muted">
              You have answered {totalA} of {totalQ} questions and have {formatClock(remaining)} left. Once you finish, your
              answers are checked and can’t be changed.
            </p>
            <div className="dialog-actions">
              <button className="btn" onClick={() => setConfirming(false)} autoFocus>
                Keep working
              </button>
              <button
                className="btn btn-primary"
                disabled={submitting}
                onClick={() => {
                  setConfirming(false);
                  void submit();
                }}
              >
                Finish and see my score
              </button>
            </div>
          </div>
        </div>
      )}
      {submitting && (
        <div className="dialog-backdrop">
          <div className="dialog panel">
            <h2>{remaining === 0 ? "Time is up" : "Checking your answers…"}</h2>
          </div>
        </div>
      )}
    </div>
  );
}

function PartPager({ index, total, goTo, onFinish }: { index: number; total: number; goTo: (i: number) => void; onFinish: () => void }) {
  return (
    <div className="part-pager">
      {index > 0 ? (
        <button className="btn" onClick={() => goTo(index - 1)}>
          <Icon name="arrowLeft" /> Previous part
        </button>
      ) : (
        <span />
      )}
      {index < total - 1 ? (
        <button className="btn btn-primary" onClick={() => goTo(index + 1)}>
          Next part <Icon name="arrowRight" />
        </button>
      ) : (
        <button className="btn btn-primary" onClick={onFinish}>
          <Icon name="check" /> Finish mock
        </button>
      )}
    </div>
  );
}
