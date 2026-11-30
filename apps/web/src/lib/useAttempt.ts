import { useCallback, useEffect, useRef, useState } from "react";
import type { AttemptDTO, Responses } from "@roadtoc1/shared";
import { api } from "./api.ts";

const SAVE_DEBOUNCE_MS = 700;

/**
 * Estado de un intento: respuestas, preguntas marcadas, cronómetro, guardado automático y entrega.
 * Retoma el intento abierto del ejercicio si lo hay (las respuestas no se pierden al recargar).
 */
export function useAttempt(exerciseId: number | null, viewAttemptId: number | null = null) {
  const [attempt, setAttempt] = useState<AttemptDTO>();
  const [responses, setResponses] = useState<Responses>({});
  const [flagged, setFlagged] = useState<number[]>([]);
  const [highlights, setHighlightsState] = useState<AttemptDTO["highlights"]>([]);
  const hlDirty = useRef(false);
  const [error, setError] = useState<Error>();
  const [submitting, setSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");

  // Cronómetro: segundos ya acumulados + desde que se abrió esta pantalla.
  const base = useRef({ seconds: 0, since: Date.now() });
  const [elapsed, setElapsed] = useState(0);
  const dirty = useRef(false);

  const load = useCallback(
    async (fresh: boolean) => {
      if (exerciseId === null) return;
      try {
        // Con ?attempt=ID se abre un intento concreto (p. ej. una parte de un simulacro) para revisarlo.
        const a =
          viewAttemptId && !fresh
            ? await api<AttemptDTO>(`/attempts/${viewAttemptId}`)
            : await api<AttemptDTO>(`/exercises/${exerciseId}/attempts`, { method: "POST", body: JSON.stringify({ fresh }) });
        setAttempt(a);
        setResponses(a.responses);
        setFlagged(a.flagged);
        setHighlightsState(a.highlights ?? []);
        base.current = { seconds: a.durationS ?? 0, since: Date.now() };
        setElapsed(a.durationS ?? 0);
        dirty.current = false;
      } catch (e) {
        setError(e as Error);
      }
    },
    [exerciseId, viewAttemptId],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const finished = !!attempt?.submittedAt;
  const seconds = () => base.current.seconds + Math.round((Date.now() - base.current.since) / 1000);

  useEffect(() => {
    if (!attempt || finished) return;
    const id = setInterval(() => setElapsed(seconds()), 1000);
    return () => clearInterval(id);
  }, [attempt, finished]);

  // Guardado automático con espera.
  useEffect(() => {
    if (!attempt || finished || !dirty.current) return;
    setSaveState("saving");
    const t = setTimeout(() => {
      api(`/attempts/${attempt.id}`, {
        method: "PUT",
        body: JSON.stringify({ responses, flagged, durationS: seconds() }),
      })
        .then(() => setSaveState("saved"))
        .catch(() => setSaveState("error"));
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [responses, flagged, attempt, finished]);

  // Los subrayados se guardan aparte (también después de entregar).
  useEffect(() => {
    if (!attempt || !hlDirty.current) return;
    const t = setTimeout(() => {
      hlDirty.current = false;
      api(`/attempts/${attempt.id}`, { method: "PUT", body: JSON.stringify({ highlights }) }).catch(() => setSaveState("error"));
    }, 500);
    return () => clearTimeout(t);
  }, [highlights, attempt]);

  const setHighlights = useCallback((h: AttemptDTO["highlights"]) => {
    hlDirty.current = true;
    setHighlightsState(h);
  }, []);

  const setAnswer = useCallback((n: number, value: string) => {
    dirty.current = true;
    setResponses((r) => ({ ...r, [String(n)]: value }));
  }, []);

  const toggleFlag = useCallback((n: number) => {
    dirty.current = true;
    setFlagged((f) => (f.includes(n) ? f.filter((x) => x !== n) : [...f, n]));
  }, []);

  const submit = useCallback(async () => {
    if (!attempt) return;
    setSubmitting(true);
    try {
      const a = await api<AttemptDTO>(`/attempts/${attempt.id}/submit`, {
        method: "POST",
        body: JSON.stringify({ responses, durationS: seconds() }),
      });
      setAttempt(a);
      setElapsed(a.durationS ?? seconds());
    } catch (e) {
      setError(e as Error);
    } finally {
      setSubmitting(false);
    }
  }, [attempt, responses]);

  return {
    attempt,
    responses,
    flagged,
    highlights,
    setHighlights,
    elapsed,
    finished,
    submitting,
    saveState,
    error,
    setAnswer,
    toggleFlag,
    submit,
    retry: () => load(true),
  };
}

export const formatClock = (s: number) => {
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
};
