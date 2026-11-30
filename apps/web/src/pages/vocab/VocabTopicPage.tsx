import { useState } from "react";
import { Link, useParams } from "react-router";
import { QUIZ_MODES, QUIZ_MODE_INFO, isLearned, type VocabProgress } from "@roadtoc1/shared";
import { Icon } from "../../components/Icon.tsx";
import { REVIEW_TOPIC, learnedCount, useVocabProgress, useVocabSet } from "../../lib/vocab.ts";
import { Example } from "./Example.tsx";

/** Un tema: empezar tarjetas o ejercicios, y la lista de palabras con su estado. */
export function VocabTopicPage() {
  const { topic } = useParams();
  const { progress, error, reset } = useVocabProgress();
  const set = useVocabSet(topic, progress);
  const [open, setOpen] = useState<string>();
  const [confirm, setConfirm] = useState(false);

  if (set === null)
    return (
      <div className="container narrow empty-page">
        <p className="notice notice-error">This topic does not exist.</p>
        <Link to="/vocab" className="btn">
          Back to Vocabulary
        </Link>
      </div>
    );
  if (!set) return <div className="container" aria-busy />;

  const learned = learnedCount(set.words, progress);
  const base = `/vocab/${set.id}`;
  const isReview = set.id === REVIEW_TOPIC;

  if (isReview && set.words.length === 0)
    return (
      <div className="container narrow">
        <nav className="crumbs">
          <Link to="/vocab">← Vocabulary</Link>
        </nav>
        <div className="empty">
          <h2>Nothing to review</h2>
          <p className="muted">Words you get wrong or mark “still learning” will appear here.</p>
          <Link to="/vocab" className="btn btn-primary">
            Choose a topic
          </Link>
        </div>
      </div>
    );

  return (
    <div className="container">
      <nav className="crumbs">
        <Link to="/vocab">← Vocabulary</Link>
      </nav>
      <header className="page-header">
        <p className="eyebrow">{set.es}</p>
        <h1>{set.name}</h1>
        <p className="lede num">
          {set.words.length} words and phrases · {learned} learned
        </p>
      </header>

      {error && <p className="notice notice-error">{error}</p>}

      <div className="vocab-modes">
        <Link to={`${base}/cards`} className="panel vocab-mode vocab-mode-cards">
          <Icon name="cards" size={24} />
          <span className="vocab-mode-name">Flashcards</span>
          <span className="muted">Turn each card over to see the meaning, then say whether you knew it.</span>
          <span className="vocab-mode-go">
            Start <Icon name="arrowRight" />
          </span>
        </Link>
        <div className="panel vocab-mode">
          <span className="vocab-mode-name">Exercises</span>
          <span className="muted">10 questions each time, starting with the words you find hardest.</span>
          <ul className="vocab-quiz-list">
            {QUIZ_MODES.map((m) => (
              <li key={m}>
                <Link to={`${base}/quiz/${m}`} className="vocab-quiz-link">
                  <span>
                    <strong>{QUIZ_MODE_INFO[m].name}</strong>
                    <span className="muted">{QUIZ_MODE_INFO[m].blurb}</span>
                  </span>
                  <Icon name="arrowRight" />
                </Link>
              </li>
            ))}
            <li>
              <Link to={`${base}/quiz/mixed`} className="vocab-quiz-link is-mixed">
                <span>
                  <strong>Mixed</strong>
                  <span className="muted">A bit of everything.</span>
                </span>
                <Icon name="arrowRight" />
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <section className="part-section">
        <div className="vocab-list-head">
          <h2 className="section-title">Word list</h2>
          {!isReview && Object.keys(progress ?? {}).some((id) => id.startsWith(`${set.id}/`)) && (
            <span className="vocab-reset">
              {confirm ? (
                <>
                  <span className="muted">Forget your progress in this topic?</span>
                  <button className="btn btn-ghost" onClick={() => setConfirm(false)}>
                    Cancel
                  </button>
                  <button className="btn" onClick={() => void reset(set.id).then(() => setConfirm(false))}>
                    Reset
                  </button>
                </>
              ) : (
                <button className="link-btn" onClick={() => setConfirm(true)}>
                  Reset progress
                </button>
              )}
            </span>
          )}
        </div>
        <ul className="vocab-list">
          {set.words.map((w) => {
            const p = progress?.[w.id];
            const expanded = open === w.id;
            return (
              <li key={w.id} className={expanded ? "is-open" : ""}>
                <button className="vocab-row" onClick={() => setOpen(expanded ? undefined : w.id)} aria-expanded={expanded}>
                  <Status p={p} />
                  <span className="vocab-row-term">{w.term}</span>
                  <span className="vocab-row-pos muted">{w.pos}</span>
                  <span className="vocab-row-es">{w.es}</span>
                </button>
                {expanded && (
                  <div className="vocab-row-detail">
                    <p>{w.def}</p>
                    <p className="vocab-example">
                      <Example text={w.example} />
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Status({ p }: { p: VocabProgress | undefined }) {
  const [cls, label] = !p ? ["is-new", "Not seen yet"] : isLearned(p) ? ["is-learned", "Learned"] : p.box === 0 && p.wrong > 0 ? ["is-weak", "Still learning"] : ["is-seen", "Seen"];
  return <span className={`vocab-status ${cls}`} title={label} aria-label={label} />;
}
