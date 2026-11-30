import { Link } from "react-router";
import { VOCAB_TOPICS, VOCAB_WORDS, struggling, type VocabTopic, type VocabProgressMap } from "@roadtoc1/shared";
import { Icon } from "../../components/Icon.tsx";
import { REVIEW_TOPIC, learnedCount, useVocabProgress } from "../../lib/vocab.ts";

/** Portada del vocabulario: temas destacados, el resto de temas del C1 y el repaso de lo que fallas. */
export function VocabPage() {
  const { progress, error } = useVocabProgress();
  const all = [...VOCAB_WORDS.values()];
  const learned = learnedCount(all, progress);
  const toReview = progress ? struggling(progress).length : 0;
  const featured = VOCAB_TOPICS.filter((t) => t.featured);
  const others = VOCAB_TOPICS.filter((t) => !t.featured);

  return (
    <div className="container">
      <header className="page-header">
        <p className="eyebrow">Topic vocabulary</p>
        <h1>Vocabulary</h1>
        <p className="lede">
          The words and phrases that keep coming up in C1 texts and writing tasks, grouped by topic. Learn them with
          flashcards, then check you really know them with four kinds of exercise.
        </p>
        <dl className="kpis">
          <div>
            <dt>Words and phrases</dt>
            <dd className="num">{all.length}</dd>
          </div>
          <div>
            <dt>Learned</dt>
            <dd className="num">{progress ? learned : "—"}</dd>
          </div>
          <div>
            <dt>To review</dt>
            <dd className="num">{progress ? toReview : "—"}</dd>
          </div>
        </dl>
      </header>

      {error && <p className="notice notice-error">{error}</p>}

      {toReview > 0 && (
        <section className="panel vocab-review">
          <div>
            <p className="eyebrow">Review</p>
            <h2>
              {toReview} {toReview === 1 ? "word" : "words"} you haven’t got yet
            </h2>
            <p className="muted">The ones you got wrong or marked “still learning”. They leave this list when you get them right.</p>
          </div>
          <div className="vocab-review-actions">
            <Link to={`/vocab/${REVIEW_TOPIC}/cards`} className="btn">
              <Icon name="cards" /> Flashcards
            </Link>
            <Link to={`/vocab/${REVIEW_TOPIC}/quiz/mixed`} className="btn btn-primary">
              Exercises <Icon name="arrowRight" />
            </Link>
          </div>
        </section>
      )}

      <section className="part-section">
        <h2 className="section-title">Key topics</h2>
        <ul className="vocab-grid vocab-grid-featured">
          {featured.map((t) => (
            <TopicCard key={t.id} t={t} progress={progress} featured />
          ))}
        </ul>
      </section>

      <section className="part-section">
        <h2 className="section-title">More C1 topics</h2>
        <ul className="vocab-grid">
          {others.map((t) => (
            <TopicCard key={t.id} t={t} progress={progress} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function TopicCard({ t, progress, featured }: { t: VocabTopic; progress: VocabProgressMap | undefined; featured?: boolean }) {
  const learned = learnedCount(t.words, progress);
  const pct = Math.round((100 * learned) / t.words.length);
  return (
    <li>
      <Link to={`/vocab/${t.id}`} className={`panel vocab-topic ${featured ? "is-featured" : ""}`}>
        <span className="vocab-topic-es eyebrow">{t.es}</span>
        <span className="vocab-topic-name">{t.name}</span>
        {featured && <span className="vocab-topic-blurb muted">{t.blurb}</span>}
        <span className="vocab-topic-foot">
          <span className="num muted">
            {learned}/{t.words.length} learned
          </span>
          <span className="meter-track vocab-topic-meter" aria-hidden>
            <span className="meter-fill" style={{ width: `${pct}%` }} />
          </span>
        </span>
      </Link>
    </li>
  );
}
