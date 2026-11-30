import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import {
  PARTS,
  SECTIONS,
  TAGS,
  bandOf,
  projectSection,
  sectionOfPart,
  type ExerciseDTO,
  type MockDTO,
  type ItemResult,
  type PartId,
  type Tag,
  type VaultNoteSummary,
} from "@roadtoc1/shared";
import { api, useQuery } from "../lib/api.ts";
import { vaultHref } from "../lib/vault.ts";
import { Markdown } from "../components/Markdown.tsx";
import { formatClock, useAttempt } from "../lib/useAttempt.ts";
import { Icon } from "../components/Icon.tsx";
import { ClozeText, Transformations } from "./Renderers.tsx";
import { markOf } from "./Gaps.tsx";
import { TutorPanel } from "./TutorPanel.tsx";
import { ReadingQuestions, ReadingText, isReading, useParagraphPick } from "./Reading.tsx";
import { useHighlighter } from "./useHighlighter.ts";

const SIZES = ["1rem", "1.125rem", "1.3rem"] as const;
const SIZE_KEY = "roadtoc1.textSize";

export function defaultInstructions(ex: ExerciseDTO): string {
  const nums = ex.content.items.map((i) => i.number);
  const range = `${Math.min(...nums)}–${Math.max(...nums)}`;
  switch (ex.part) {
    case "uoe-1":
      return `For questions ${range}, read the text below and decide which answer (A, B, C or D) best fits each gap.`;
    case "uoe-2":
      return `For questions ${range}, read the text below and think of the word which best fits each gap. Use only one word in each gap.`;
    case "uoe-3":
      return `For questions ${range}, read the text below. Use the word given in capitals to form a word that fits in the gap.`;
    case "uoe-4":
      return `For questions ${range}, complete the second sentence so that it has a similar meaning to the first sentence, using the word given. Do not change the word given. You must use between three and six words, including the word given.`;
    case "reading-5":
      return `You are going to read a text. For questions ${range}, choose the answer (A, B, C or D) which you think fits best according to the text.`;
    case "reading-6":
      return `You are going to read texts by different writers on the same subject. For questions ${range}, choose from the texts. The texts may be chosen more than once.`;
    case "reading-7":
      return `You are going to read a text from which paragraphs have been removed. Choose from the paragraphs the one which fits each gap (${range}). There is one extra paragraph which you do not need to use.`;
    case "reading-8":
      return `You are going to read a text in sections. For questions ${range}, choose from the sections. The sections may be chosen more than once.`;
    default:
      return "";
  }
}

export function ExercisePage() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const viewAttempt = Number(search.get("attempt")) || null;
  /** Revisión de un simulacro: la navegación recorre las partes de ese simulacro. */
  const mockId = Number(search.get("mock")) || null;
  const { data: mock } = useQuery<MockDTO>(mockId ? `/mocks/${mockId}` : null);
  const exId = Number(id);
  const valid = Number.isInteger(exId) && exId > 0;
  const { data: ex, error: exError } = useQuery<ExerciseDTO>(valid ? `/exercises/${exId}` : null);
  const a = useAttempt(valid && ex ? exId : null, viewAttempt);
  const navigate = useNavigate();

  const [current, setCurrent] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [tutorOpen, setTutorOpen] = useState(false);
  const [marking, setMarking] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const pick = useParagraphPick();
  const [preset, setPreset] = useState<{ text: string; focus: number | null; nonce: number } | null>(null);
  const askTutor = (text: string, focus: number | null) => {
    setTutorOpen(true);
    setPreset({ text, focus, nonce: Date.now() });
  };
  const [size, setSize] = useState<number>(() => {
    try {
      return Math.min(2, Math.max(0, Number(localStorage.getItem(SIZE_KEY) ?? 1)));
    } catch {
      return 1;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(SIZE_KEY, String(size));
    } catch {
      /* sin persistencia */
    }
  }, [size]);

  const numbers = useMemo(() => ex?.content.items.map((i) => i.number) ?? [], [ex]);
  const result = a.attempt?.result ?? null;
  const unanswered = numbers.filter((n) => !(a.responses[String(n)] ?? "").trim()).length;
  const hl = useHighlighter(sheet, a.highlights, a.setHighlights, marking, `${a.attempt?.id}-${!!result}-${JSON.stringify(a.responses)}`);

  useEffect(() => {
    if (ex) document.title = `${PARTS[ex.part].name} · Exercise ${ex.number} — RoadToC1`;
    return () => {
      document.title = "RoadToC1";
    };
  }, [ex]);

  if (!valid || exError) {
    return (
      <div className="exam-missing">
        <p>This exercise could not be found.</p>
        <Link to="/" className="btn">
          Back to practice
        </Link>
      </div>
    );
  }
  if (!ex || !a.attempt) return <div className="exam-loading" aria-busy />;

  const info = PARTS[ex.part];
  const mockIndex = mock ? mock.sections.findIndex((s) => s.attemptId === a.attempt!.id) : -1;
  const inMock = mockId !== null && mockIndex >= 0;
  const mockLink = (i: number) => {
    const s = mock!.sections[i]!;
    return `/exercise/${s.exerciseId}?attempt=${s.attemptId}&mock=${mockId}`;
  };
  const mockPrev = inMock && mockIndex > 0 ? mock!.sections[mockIndex - 1]! : null;
  const mockNext = inMock && mockIndex < mock!.sections.length - 1 ? mock!.sections[mockIndex + 1]! : null;
  const exitTo = mockId ? `/mock/${mockId}` : `/part/${ex.part}`;
  const focusItem = (n: number) => {
    setCurrent(n);
    const el = document.querySelector<HTMLElement>(`[data-gap="${n}"]`);
    el?.focus();
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  const step = (d: 1 | -1) => {
    const i = current === null ? -1 : numbers.indexOf(current);
    const n = numbers[Math.min(numbers.length - 1, Math.max(0, i + d))];
    if (n !== undefined) focusItem(n);
  };
  const askSubmit = () => (unanswered > 0 ? setConfirming(true) : void a.submit());
  const over = a.elapsed > info.suggestedMinutes * 60;
  const Renderer = ex.part === "uoe-4" ? Transformations : ClozeText;
  const reading = isReading(ex.content);
  const rendererProps = {
    content: ex.content,
    responses: a.responses,
    result,
    onAnswer: a.setAnswer,
    onFocusItem: setCurrent,
  };
  const head = (
    <>
      {result && <ResultBanner part={ex.part} points={result.points} max={result.maxPoints} graded={result.graded} seconds={a.elapsed} />}
      <p className="exam-instructions">{ex.content.instructions || defaultInstructions(ex)}</p>
      <h1 className="exam-heading">{ex.content.title}</h1>
    </>
  );
  const review = result?.graded ? (
    <Review
      items={result.items}
      content={ex}
      onJump={focusItem}
      attemptId={a.attempt!.id}
      onAsk={(n, expected) => askTutor(`Why is the answer to question ${n} "${expected}"? Explain my mistake.`, n)}
    />
  ) : null;

  return (
    <div className={`exam ${tutorOpen ? "with-tutor" : ""}`} style={{ ["--reading-size" as string]: SIZES[size] }}>
      {/* ── Barra superior ── */}
      <header className="exam-top">
        <Link to={exitTo} className="exam-exit" aria-label={mockId ? "Back to the mock result" : "Leave exercise"}>
          <Icon name="arrowLeft" />
        </Link>
        <div className="exam-id">
          <span className="eyebrow">
            {inMock && "Mock review · "}Part {info.number} · {info.name}
          </span>
          <span className="exam-title">
            Exercise {ex.number}
            {ex.isSample && <span className="tag">Sample</span>}
          </span>
        </div>
        <div className={`exam-clock num ${over && !a.finished ? "is-over" : ""}`} title={`Suggested: ${info.suggestedMinutes} min`}>
          <Icon name="clock" />
          {formatClock(a.elapsed)}
          <span className="exam-clock-target">/ {info.suggestedMinutes}:00</span>
        </div>
        <div className="exam-tools">
          <span className={`save-state ${a.saveState}`} aria-live="polite">
            {a.finished ? "" : a.saveState === "saving" ? "Saving…" : a.saveState === "error" ? "Not saved" : "Saved"}
          </span>
          {hl.supported && (
            <button
              className={`btn ${marking ? "btn-on is-marking" : ""}`}
              onClick={() => setMarking((m) => !m)}
              aria-pressed={marking}
              title="Select text to highlight it; click a highlight to remove it"
            >
              <MarkerIcon /> <span className="btn-label">Highlight</span>
            </button>
          )}
          <button
            className={`btn ${tutorOpen ? "btn-on" : ""}`}
            onClick={() => setTutorOpen((o) => !o)}
            aria-pressed={tutorOpen}
          >
            <ChatIcon /> <span className="btn-label">Tutor</span>
          </button>
          <div className="seg" role="group" aria-label="Text size">
            {SIZES.map((_, i) => (
              <button key={i} className={size === i ? "is-on" : ""} onClick={() => setSize(i)} aria-pressed={size === i}>
                <span style={{ fontSize: 11 + i * 2 }}>A</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* ── Contenido ── */}
      <div className="exam-main">
      <main className={`exam-body ${reading ? "is-split" : ""} ${marking ? "is-marking" : ""}`} onMouseUp={hl.onMouseUp}>
        {reading ? (
          <div className="split" ref={sheet}>
            <section className="split-pane split-text" aria-label="Text">
              {head}
              <ReadingText {...rendererProps} pick={pick} />
            </section>
            <section className="split-pane split-questions" aria-label="Questions">
              <ReadingQuestions {...rendererProps} pick={pick} />
              {review}
            </section>
          </div>
        ) : (
          <div className="exam-sheet" ref={sheet}>
            {head}
            <Renderer {...rendererProps} />
            {review}
          </div>
        )}
      </main>
      {tutorOpen && (
        <TutorPanel
          exerciseId={ex.id}
          attemptId={a.attempt.id}
          submitted={a.finished}
          current={current}
          preset={preset}
          onClose={() => setTutorOpen(false)}
        />
      )}
      </div>

      {/* ── Navegador inferior ── */}
      <footer className="exam-nav">
        <div className="exam-nav-part">Part {info.number}</div>
        <ol className="qnav" aria-label="Questions">
          {numbers.map((n) => {
            const answered = !!(a.responses[String(n)] ?? "").trim();
            const mark = markOf(result?.items.find((r) => r.number === n));
            const cls = [
              "qnav-btn",
              answered && "is-answered",
              current === n && "is-current",
              a.flagged.includes(n) && "is-flagged",
              mark && `is-${mark}`,
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <li key={n}>
                <button className={cls} onClick={() => focusItem(n)} aria-label={`Question ${n}${answered ? ", answered" : ""}`}>
                  <span className="num">{n}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="exam-nav-actions">
          {!a.finished && (
            <button
              className={`btn btn-ghost ${current !== null && a.flagged.includes(current) ? "is-flag-on" : ""}`}
              disabled={current === null}
              onClick={() => current !== null && a.toggleFlag(current)}
              title="Mark this question for review"
            >
              <FlagIcon /> <span className="btn-label">Flag</span>
            </button>
          )}
          <div className="seg">
            <button onClick={() => step(-1)} aria-label="Previous question">
              <Icon name="arrowLeft" />
            </button>
            <button onClick={() => step(1)} aria-label="Next question">
              <Icon name="arrowRight" />
            </button>
          </div>
          {a.finished && inMock ? (
            <>
              {mockPrev && (
                <button className="btn" onClick={() => navigate(mockLink(mockIndex - 1))}>
                  <Icon name="arrowLeft" /> <span>Part {PARTS[mockPrev.part].number}</span>
                </button>
              )}
              {mockNext ? (
                <button className="btn btn-primary" onClick={() => navigate(mockLink(mockIndex + 1))}>
                  <span>Part {PARTS[mockNext.part].number}</span> <Icon name="arrowRight" />
                </button>
              ) : (
                <Link to={exitTo} className="btn btn-primary">
                  Back to result
                </Link>
              )}
            </>
          ) : a.finished ? (
            <>
              <button className="btn" onClick={() => void a.retry()}>
                Try again
              </button>
              {ex.next ? (
                <button className="btn btn-primary" onClick={() => navigate(`/exercise/${ex.next}`)}>
                  Next exercise <Icon name="arrowRight" />
                </button>
              ) : (
                <Link to={`/part/${ex.part}`} className="btn btn-primary">
                  Finish
                </Link>
              )}
            </>
          ) : (
            <button className="btn btn-primary" onClick={askSubmit} disabled={a.submitting}>
              <Icon name="check" /> <span>{ex.hasKey ? "Check" : "Finish"}</span><span className="btn-label">{ex.hasKey ? " answers" : ""}</span>
            </button>
          )}
        </div>
      </footer>

      {confirming && (
        <div className="dialog-backdrop" onClick={() => setConfirming(false)}>
          <div className="dialog panel" role="alertdialog" aria-modal aria-labelledby="dlg-t" onClick={(e) => e.stopPropagation()}>
            <h2 id="dlg-t">
              {unanswered} {unanswered === 1 ? "question is" : "questions are"} still unanswered
            </h2>
            <p className="muted">Unanswered questions score zero. You can go back and complete them, or check your answers now.</p>
            <div className="dialog-actions">
              <button className="btn" onClick={() => setConfirming(false)} autoFocus>
                Keep working
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setConfirming(false);
                  void a.submit();
                }}
              >
                Check anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ResultBanner({
  part,
  points,
  max,
  graded,
  seconds,
}: {
  part: PartId;
  points: number;
  max: number;
  graded: boolean;
  seconds: number;
}) {
  if (!graded) {
    return (
      <div className="result-banner">
        <div>
          <p className="eyebrow">Completed</p>
          <p className="result-text">This exercise has no answer key yet, so it was saved without a score.</p>
        </div>
      </div>
    );
  }
  const pct = Math.round((100 * points) / max);
  const verdict = pct >= 80 ? "Excellent work" : pct >= 60 ? "Good — a few to review" : "Worth another look";
  const section = sectionOfPart(part);
  const scale = projectSection(section, { [part]: pct })?.score ?? null;
  const band = bandOf(scale);
  return (
    <div className="result-banner">
      <div className="result-score">
        <span className="num result-points">{points}</span>
        <span className="num result-max">/ {max}</span>
      </div>
      <div>
        <p className="eyebrow">Your score · {pct}%</p>
        <p className="result-text">{verdict}</p>
        <Link to="/score" className="result-scale" title={`If you kept this level across the whole ${SECTIONS[section].name} section`}>
          ≈ <strong className="num">{scale ?? "<142"}</strong> on the Cambridge scale · {band.label} ({SECTIONS[section].name})
        </Link>
      </div>
      {seconds > 0 && (
        <div className="result-time num">
          <Icon name="clock" /> {formatClock(seconds)}
        </div>
      )}
    </div>
  );
}

export function Review({
  items,
  content,
  onJump,
  onAsk,
  attemptId,
}: {
  items: ItemResult[];
  content: Pick<ExerciseDTO, "content">;
  onJump: (n: number) => void;
  onAsk?: (n: number, expected: string) => void;
  attemptId?: number;
}) {
  const explanations = new Map(content.content.items.map((i) => [i.number, i.explanation]));
  // Notas del vault de las categorías que has fallado.
  const wrongTags = [...new Set(items.filter((r) => r.points < r.maxPoints).flatMap((r) => r.tags))].sort();
  const { data: notes } = useQuery<Partial<Record<string, VaultNoteSummary>>>(
    wrongTags.length ? `/vault/for-tags?tags=${encodeURIComponent(wrongTags.join(","))}` : null,
  );
  return (
    <section className="review">
      <h2 className="section-title">Answer review</h2>
      <ol className="review-list">
        {items.map((r) => {
          const mark = markOf(r);
          const explanation = explanations.get(r.number);
          return (
            <li key={r.number} className={`review-item is-${mark}`}>
              <button className="review-num num" onClick={() => onJump(r.number)} aria-label={`Go to question ${r.number}`}>
                {r.number}
              </button>
              <div className="review-main">
                <p>
                  <span className="review-label">Your answer</span>{" "}
                  <span className={`review-given ${r.given.trim() ? "" : "is-empty"}`}>{r.given.trim() || "No answer"}</span>
                  {mark !== "correct" && (
                    <>
                      <span className="review-label">Correct</span> <strong>{r.expected.join(" / ")}</strong>
                    </>
                  )}
                </p>
                {explanation && <p className="review-expl">{explanation}</p>}
                {mark !== "correct" && notes && <VaultTips tags={r.tags} notes={notes} attemptId={attemptId} number={r.number} />}
                {onAsk && mark !== "correct" && (
                  <button className="link-btn" onClick={() => onAsk(r.number, r.expected[0] ?? "")}>
                    Ask the tutor about this
                  </button>
                )}
                {r.tags.length > 0 && (
                  <p className="review-tags">
                    {r.tags.map((t) => (
                      <span key={t} className="tag">
                        {TAGS[t as Tag] ?? t}
                      </span>
                    ))}
                  </p>
                )}
              </div>
              <span className={`score-chip is-${mark}`}>
                {r.points}/{r.maxPoints}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** «Remember» de tu nota del vault para un fallo, con enlace y opción de guardar el fallo en la nota. */
function VaultTips({
  tags,
  notes,
  attemptId,
  number,
}: {
  tags: string[];
  notes: Partial<Record<string, VaultNoteSummary>>;
  attemptId?: number;
  number: number;
}) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [msg, setMsg] = useState("");
  const found = [...new Map(tags.map((t) => notes[t]).filter((n): n is VaultNoteSummary => !!n).map((n) => [n.path, n])).values()];
  if (!found.length) return null;
  const save = async () => {
    if (!attemptId) return;
    setState("saving");
    try {
      const r = await api<{ saved: { title: string; already: boolean }[] }>("/vault/mistakes", {
        method: "POST",
        body: JSON.stringify({ attemptId, number }),
      });
      setState("saved");
      setMsg(r.saved.every((s) => s.already) ? "Already in your notes" : `Saved to ${r.saved.map((s) => s.title).join(", ")}`);
    } catch (e) {
      setState("error");
      setMsg((e as Error).message);
    }
  };
  return (
    <div className="vault-tips">
      {found.map((n) => (
        <div key={n.path} className="vault-tip">
          <p className="vault-tip-head">
            <span className="vault-tip-label">Remember</span>
            <Link to={vaultHref(n.path)} className="vault-tip-note">
              {n.title}
            </Link>
            {n.mistakes > 0 && <span className="vault-tip-count">{n.mistakes} saved mistake{n.mistakes === 1 ? "" : "s"}</span>}
          </p>
          {n.tip && <div className="vault-tip-text"><Markdown text={n.tip} /></div>}
        </div>
      ))}
      {attemptId && (
        <p className="vault-tip-actions">
          {state === "saved" || state === "error" ? (
            <span className={state === "error" ? "form-error" : "muted"}>{msg}</span>
          ) : (
            <button className="link-btn" onClick={save} disabled={state === "saving"}>
              {state === "saving" ? "Saving…" : "Save this mistake to my notes"}
            </button>
          )}
        </p>
      )}
    </div>
  );
}

function FlagIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
      <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
      <path d="M4 5h16v11H9l-5 4z" />
    </svg>
  );
}

function MarkerIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
      <path d="M15 4l5 5-9 9H6v-5zM4 21h16" />
    </svg>
  );
}
