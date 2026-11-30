import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { ChannelStatus, ChatMessage } from "@roadtoc1/shared";
import { api, useQuery } from "../lib/api.ts";

interface Props {
  exerciseId: number;
  attemptId: number | null;
  submitted: boolean;
  current: number | null;
  /** Pregunta que llega desde fuera (botón "Ask the tutor" de la revisión). */
  preset: { text: string; focus: number | null; nonce: number } | null;
  onClose: () => void;
}

export function TutorPanel({ exerciseId, attemptId, submitted, current, preset, onClose }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const { data: status } = useQuery<ChannelStatus>("/channel/status", 5000);
  const list = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const waiting = messages.some((m) => m.status === "pending");

  const load = () =>
    api<ChatMessage[]>(`/exercises/${exerciseId}/chat`)
      .then(setMessages)
      .catch(() => {});

  useEffect(() => {
    void load();
  }, [exerciseId]);

  // Mientras espera respuesta, consulta cada segundo y medio.
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(load, 1500);
    return () => clearInterval(id);
  }, [waiting, exerciseId]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, waiting]);

  const send = async (q: string, focus: number | null) => {
    const question = q.trim();
    if (!question || waiting) return;
    setError(undefined);
    try {
      await api(`/exercises/${exerciseId}/chat`, {
        method: "POST",
        body: JSON.stringify({ text: question, attemptId, focus }),
      });
      setText("");
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    if (preset) void send(preset.text, preset.focus);
  }, [preset?.nonce]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(text, current);
  };

  const suggestions = submitted
    ? [current !== null && `Why is the answer to ${current} correct?`, "Which mistakes should I focus on?", "Give me more practice like this"]
    : [current !== null && `Give me a hint for question ${current}`, "What should I look for in this kind of gap?"];

  return (
    <aside className="tutor" aria-label="Tutor">
      <header className="tutor-head">
        <div>
          <p className="tutor-title">Tutor</p>
          <p className={`tutor-sub ${status?.connected ? "on" : ""}`}>
            <span className="status-dot" aria-hidden />
            {status?.connected ? (submitted ? "Explaining your answers" : "Hints only until you check") : "Offline — run npm run claude"}
          </p>
        </div>
        <div className="tutor-head-actions">
          {messages.length > 0 && !waiting && (
            <button
              className="btn btn-ghost"
              onClick={async () => {
                await api(`/exercises/${exerciseId}/chat`, { method: "DELETE" });
                void load();
              }}
            >
              Clear
            </button>
          )}
          <button className="btn btn-ghost icon-btn" onClick={onClose} aria-label="Close tutor">
            ×
          </button>
        </div>
      </header>

      <div className="tutor-msgs" ref={list} aria-live="polite">
        {messages.length === 0 && (
          <div className="tutor-empty">
            <p>Ask about any question in this exercise — a rule, a word, why an answer is right.</p>
            <p className="muted">
              {submitted ? "Your answers are checked, so the tutor can explain everything." : "Until you check your answers the tutor gives hints, not solutions."}
            </p>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`msg msg-${m.role} ${m.status === "error" ? "msg-error" : ""}`}>
            {m.status === "pending" ? (
              <span className="typing" aria-label="The tutor is writing">
                <i />
                <i />
                <i />
              </span>
            ) : (
              <Markdown text={m.content} />
            )}
          </div>
        ))}
      </div>

      <div className="tutor-suggest">
        {suggestions.filter(Boolean).map((s) => (
          <button key={s as string} className="chip" disabled={waiting} onClick={() => void send(s as string, current)}>
            {s}
          </button>
        ))}
      </div>

      <form className="tutor-form" onSubmit={onSubmit}>
        <textarea
          ref={box}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(text, current);
            }
          }}
          placeholder={current !== null ? `Ask about question ${current}…` : "Ask the tutor…"}
          rows={2}
          maxLength={2000}
          disabled={waiting}
        />
        <button className="btn btn-primary" disabled={!text.trim() || waiting}>
          Send
        </button>
      </form>
      {error && <p className="form-error tutor-error">{error}</p>}
    </aside>
  );
}

/** Markdown mínimo y seguro (sin HTML): párrafos, listas, **negrita**, *cursiva* y `código`. */
function Markdown({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <>
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
          const ordered = /^\s*\d+\./.test(lines[0] ?? "");
          const items = lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ""))}</li>);
          return ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
        }
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </span>
            ))}
          </p>
        );
      })}
    </>
  );
}

function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
  let last = 0;
  let k = 0;
  for (const m of s.matchAll(re)) {
    out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={k++}>{t.slice(1, -1)}</code>);
    else out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    last = (m.index ?? 0) + t.length;
  }
  out.push(s.slice(last));
  return out;
}
