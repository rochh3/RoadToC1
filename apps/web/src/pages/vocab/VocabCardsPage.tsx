import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { isLearned, studyOrder, type VocabWord } from "@roadtoc1/shared";
import { Icon } from "../../components/Icon.tsx";
import { useVocabProgress, useVocabSet } from "../../lib/vocab.ts";
import { Example } from "./Example.tsx";

type Front = "word" | "meaning";
type Which = "all" | "unlearned";

/** Tarjetas: se les da la vuelta para ver el significado y se marca si la sabías. */
export function VocabCardsPage() {
  const { topic } = useParams();
  const location = useLocation();
  /** Desde el resultado de un ejercicio se puede venir con las palabras falladas. */
  const only = (location.state as { ids?: string[] } | null)?.ids;
  const { progress, error, record } = useVocabProgress();
  const set = useVocabSet(topic, progress);

  const [front, setFront] = useState<Front>("word");
  const [which, setWhich] = useState<Which>("all");
  const [deck, setDeck] = useState<VocabWord[]>();
  const [round, setRound] = useState(0);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [results, setResults] = useState<Record<string, boolean>>({});

  // Baraja al entrar, al cambiar el filtro o al empezar otra ronda (el progreso no la vuelve a barajar).
  const ready = !!set && !!progress;
  useEffect(() => {
    if (!ready) return;
    let words = set.words;
    if (only?.length) words = words.filter((w) => only.includes(w.id));
    if (which === "unlearned") words = words.filter((w) => !isLearned(progress[w.id]));
    setDeck(studyOrder(words, progress));
    setI(0);
    setFlipped(false);
    setResults({});
  }, [ready, which, round, set?.id]);

  const card = deck?.[i];
  const answer = useCallback(
    (ok: boolean) => {
      if (!card || !flipped) return;
      record([{ id: card.id, ok, source: "card" }]);
      setResults((r) => ({ ...r, [card.id]: ok }));
      setFlipped(false);
      setI((n) => n + 1);
    },
    [card, flipped, record],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === " " || e.key === "Enter") {
        if (!card) return;
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "ArrowLeft" || e.key === "1") answer(false);
      else if (e.key === "ArrowRight" || e.key === "2") answer(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, answer]);

  const missed = useMemo(() => Object.entries(results).filter(([, ok]) => !ok).map(([id]) => id), [results]);

  if (set === null)
    return (
      <div className="container narrow empty-page">
        <p className="notice notice-error">This topic does not exist.</p>
        <Link to="/vocab" className="btn">
          Back to Vocabulary
        </Link>
      </div>
    );
  if (!set || !deck) return <div className="container" aria-busy />;

  const total = deck.length;
  const known = Object.values(results).filter(Boolean).length;

  return (
    <div className="container narrow vocab-cards">
      <nav className="crumbs">
        <Link to={`/vocab/${set.id}`}>← {set.name}</Link>
      </nav>
      <header className="drill-head">
        <div>
          <p className="eyebrow">Flashcards · {set.name}</p>
          <p className="drill-progress num">
            {Math.min(i + 1, total)} / {total}
          </p>
        </div>
        <div className="drill-bar" aria-hidden>
          <span style={{ width: `${total ? (100 * i) / total : 0}%` }} />
        </div>
      </header>

      <div className="vocab-card-opts">
        <div className="seg" role="group" aria-label="Front of the card">
          <button className={front === "word" ? "is-on" : ""} aria-pressed={front === "word"} onClick={() => setFront("word")}>
            Show word
          </button>
          <button className={front === "meaning" ? "is-on" : ""} aria-pressed={front === "meaning"} onClick={() => setFront("meaning")}>
            Show meaning
          </button>
        </div>
        {!only?.length && (
          <div className="seg" role="group" aria-label="Which cards">
            <button className={which === "all" ? "is-on" : ""} aria-pressed={which === "all"} onClick={() => setWhich("all")}>
              All
            </button>
            <button className={which === "unlearned" ? "is-on" : ""} aria-pressed={which === "unlearned"} onClick={() => setWhich("unlearned")}>
              Not learned yet
            </button>
          </div>
        )}
      </div>

      {error && <p className="notice notice-error">{error}</p>}

      {total === 0 ? (
        <div className="empty">
          <h2>You’ve learned every word here</h2>
          <p className="muted">Switch to “All” to go through them again, or test yourself with the exercises.</p>
          <Link to={`/vocab/${set.id}/quiz/mixed`} className="btn btn-primary">
            Exercises <Icon name="arrowRight" />
          </Link>
        </div>
      ) : card ? (
        <>
          <button
            key={`${card.id}-${front}`}
            className={`flashcard ${flipped ? "is-flipped" : ""}`}
            onClick={() => setFlipped((f) => !f)}
            aria-label={flipped ? "Card back. Click to turn over" : "Card front. Click to see the answer"}
          >
            <span className="flashcard-inner">
              <span className="flashcard-face flashcard-front" aria-hidden={flipped}>
                {front === "word" ? <WordSide w={card} /> : <MeaningSide w={card} />}
                <span className="flashcard-hint muted">Click or press Space to turn over</span>
              </span>
              <span className="flashcard-face flashcard-back" aria-hidden={!flipped}>
                {front === "word" ? <MeaningSide w={card} /> : <WordSide w={card} />}
                <span className="flashcard-example">
                  <Example text={card.example} />
                </span>
              </span>
            </span>
          </button>

          <div className="flashcard-actions">
            {flipped ? (
              <>
                <button className="btn flashcard-no" onClick={() => answer(false)}>
                  <Icon name="repeat" /> Still learning <kbd>←</kbd>
                </button>
                <button className="btn btn-primary flashcard-yes" onClick={() => answer(true)}>
                  <Icon name="check" /> I knew it <kbd>→</kbd>
                </button>
              </>
            ) : (
              <button className="btn" onClick={() => setFlipped(true)}>
                Turn over <kbd>Space</kbd>
              </button>
            )}
          </div>
        </>
      ) : (
        <section className="panel drill-card drill-summary">
          <p className="eyebrow">Round complete</p>
          <p className="review-big num">
            {known}/{total}
          </p>
          <p className="muted">
            {missed.length ? `${missed.length} still to learn. Go through them again until they stick.` : "You knew all of them."}
          </p>
          <div className="drill-actions">
            <Link to={`/vocab/${set.id}/quiz/mixed`} className="btn">
              Test yourself
            </Link>
            {missed.length > 0 ? (
              <button
                className="btn btn-primary"
                onClick={() => {
                  setDeck(studyOrder(deck.filter((w) => missed.includes(w.id)), progress ?? {}));
                  setI(0);
                  setResults({});
                }}
              >
                <Icon name="repeat" /> Repeat the {missed.length} I didn’t know
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => setRound((r) => r + 1)}>
                <Icon name="repeat" /> Shuffle and start again
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

function WordSide({ w }: { w: VocabWord }) {
  return (
    <span className="flashcard-word">
      <span className="eyebrow">{w.pos}</span>
      <span className="flashcard-term">{w.term}</span>
    </span>
  );
}

function MeaningSide({ w }: { w: VocabWord }) {
  return (
    <span className="flashcard-meaning">
      <span className="flashcard-def">{w.def}</span>
      <span className="flashcard-es">{w.es}</span>
    </span>
  );
}
