import { useCallback, useEffect, useState } from "react";
import {
  isLearned,
  struggling,
  vocabTopic,
  type VocabProgressMap,
  type VocabResult,
  type VocabWord,
} from "@roadtoc1/shared";
import { api } from "./api.ts";

/** Pseudotema con las palabras que has fallado o marcado «aún no». */
export const REVIEW_TOPIC = "review";

export interface VocabSet {
  id: string;
  name: string;
  es: string;
  words: VocabWord[];
}

/** Progreso del vocabulario con guardado optimista: la pantalla no espera al servidor. */
export function useVocabProgress() {
  const [progress, setProgress] = useState<VocabProgressMap>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let alive = true;
    api<VocabProgressMap>("/vocab/progress")
      .then((p) => alive && setProgress(p))
      .catch((e: Error) => alive && (setError(e.message), setProgress({})));
    return () => {
      alive = false;
    };
  }, []);

  const record = useCallback((results: VocabResult[]) => {
    api<VocabProgressMap>("/vocab/progress", { method: "POST", body: JSON.stringify({ results }) })
      .then((changed) => setProgress((p) => ({ ...p, ...changed })))
      .catch(() => setError("Your progress could not be saved. Is the local server running?"));
  }, []);

  const reset = useCallback(async (topic?: string) => {
    await api(`/vocab/progress${topic ? `?topic=${encodeURIComponent(topic)}` : ""}`, { method: "DELETE" });
    setProgress((p) => (topic ? Object.fromEntries(Object.entries(p ?? {}).filter(([id]) => !id.startsWith(`${topic}/`))) : {}));
  }, []);

  return { progress, error, record, reset };
}

/**
 * Las palabras de un tema (o del repaso). El repaso se calcula una vez al entrar para que no cambie mientras
 * practicas.
 */
export function useVocabSet(topicId: string | undefined, progress: VocabProgressMap | undefined): VocabSet | null | undefined {
  const [review, setReview] = useState<VocabWord[]>();
  useEffect(() => {
    if (topicId === REVIEW_TOPIC && progress && !review) setReview(struggling(progress));
  }, [topicId, progress, review]);

  if (topicId === REVIEW_TOPIC) {
    if (!review) return undefined;
    return { id: REVIEW_TOPIC, name: "Words to review", es: "Palabras para repasar", words: review };
  }
  const t = topicId ? vocabTopic(topicId) : undefined;
  return t ? { id: t.id, name: t.name, es: t.es, words: t.words } : null;
}

export function learnedCount(words: readonly VocabWord[], progress: VocabProgressMap | undefined): number {
  return progress ? words.filter((w) => isLearned(progress[w.id])).length : 0;
}
