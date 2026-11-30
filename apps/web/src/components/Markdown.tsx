/**
 * Markdown seguro (sin HTML): títulos, párrafos, listas, citas, tablas, separadores, **negrita**, *cursiva*, `código`
 * y los huecos de las plantillas, `[QUÉ VA AQUÍ]`, que se resaltan.
 * Todo se pinta como nodos de React, así que el texto subido nunca se interpreta como HTML.
 */
import { createContext, useContext, type ReactNode } from "react";
import { Link } from "react-router";
import { PLACEHOLDER_RE } from "@roadtoc1/shared";

/** Resuelve `[[enlace]]` de Obsidian a una ruta de la app (o null si no existe la nota). */
const WikiContext = createContext<((target: string) => string | null) | null>(null);

export function Markdown({
  text,
  variant,
  resolveLink,
}: {
  text: string;
  variant?: "template" | "vault";
  resolveLink?: (target: string) => string | null;
}) {
  // Ids de bloque de Obsidian (`^rtc-12-3`) al final de una línea: no se enseñan.
  const clean = text.replace(/[ \t]\^[\w-]+$/gm, "");
  return (
    <WikiContext.Provider value={resolveLink ?? null}>
      <div className={`md ${variant ? `md-${variant}` : ""}`}>{blocks(clean)}</div>
    </WikiContext.Provider>
  );
}

function blocks(text: string): ReactNode[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = Math.min(4, h[1]!.length + 1);
      const Tag = `h${level}` as "h2" | "h3" | "h4";
      out.push(<Tag key={k++}>{inline(h[2]!)}</Tag>);
      i++;
      continue;
    }
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      out.push(<hr key={k++} />);
      i++;
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? "")) {
      const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]!)) rows.push(cells(lines[i++]!));
      out.push(
        <div className="md-table" key={k++}>
          <table>
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j}>{inline(c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, j) => (
                <tr key={j}>
                  {head.map((_, m) => (
                    <td key={m}>{inline(r[m] ?? "")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]!)) quote.push(lines[i++]!.replace(/^\s*>\s?/, ""));
      // Recuadro de Obsidian: `> [!tip] Título`.
      const callout = /^\[!(\w+)\][-+]?\s*(.*)$/.exec(quote[0] ?? "");
      if (callout) {
        const kind = callout[1]!.toLowerCase();
        out.push(
          <aside key={k++} className={`callout callout-${kind}`}>
            <p className="callout-title">{inline(callout[2] || kind)}</p>
            {blocks(quote.slice(1).join("\n"))}
          </aside>,
        );
        continue;
      }
      out.push(<blockquote key={k++}>{blocks(quote.join("\n"))}</blockquote>);
      continue;
    }
    const li = /^\s*([-*•]|\d+\.)\s+/;
    if (li.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && li.test(lines[i]!)) items.push(lines[i++]!.replace(li, ""));
      const els = items.map((t, j) => <li key={j}>{inline(t)}</li>);
      out.push(ordered ? <ol key={k++}>{els}</ol> : <ul key={k++}>{els}</ul>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,4}\s|\s*>|\s*([-*•]|\d+\.)\s|\s*\|)/.test(lines[i]!)) para.push(lines[i++]!);
    if (!para.length) para.push(lines[i++]!);
    out.push(
      <p key={k++}>
        {para.map((l, j) => (
          <span key={j}>
            {j > 0 && " "}
            {inline(l)}
          </span>
        ))}
      </p>,
    );
  }
  return out;
}

export function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = new RegExp(`(\\[\\[[^\\]\\n]+\\]\\]|${PLACEHOLDER_RE.source}|\\*\\*[^*]+\\*\\*|\`[^\`]+\`|\\*(?![*\\s])(?:[^*]|\\*\\*[^*]+\\*\\*)+?\\*(?!\\*)|_[^_\\s][^_]*_)`, "g");
  let last = 0;
  let k = 0;
  for (const m of s.matchAll(re)) {
    out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("[[")) out.push(<WikiLink key={k++} raw={t.slice(2, -2)} />);
    else if (t.startsWith("[")) out.push(<Placeholder key={k++} text={t.slice(1, -1)} />);
    else if (t.startsWith("**")) out.push(<strong key={k++}>{inline(t.slice(2, -2))}</strong>);
    else if (t.startsWith("`")) out.push(<code key={k++}>{t.slice(1, -1)}</code>);
    else out.push(<em key={k++}>{inline(t.slice(1, -1))}</em>);
    last = (m.index ?? 0) + t.length;
  }
  out.push(s.slice(last));
  return out;
}

/** Hueco de plantilla: lo que describe, y en tono más suave el ejemplo (", ej: …"). */
function Placeholder({ text }: { text: string }) {
  const m = /^(.*?),?\s*ej:\s*(.*)$/s.exec(text);
  return (
    <span className="ph">
      [{m ? m[1] : text}
      {m && <span className="ph-eg">, ej: {m[2]}</span>}]
    </span>
  );
}

/** `[[Nota]]`, `[[Nota|texto]]` o `[[Nota#Sección]]`: enlace dentro de la app si la nota existe. */
function WikiLink({ raw }: { raw: string }) {
  const resolve = useContext(WikiContext);
  const [target = "", alias] = raw.split("|");
  const label = alias ?? target.replace(/#.*$/, "").split("/").pop();
  const href = resolve?.(target.replace(/#.*$/, "").trim());
  return href ? (
    <Link to={href} className="wikilink">
      {label}
    </Link>
  ) : (
    <span className="wikilink is-missing">{label}</span>
  );
}
