import { Link, useSearchParams } from "react-router";
import { TAGS, obsidianUrl, type VaultNote } from "@roadtoc1/shared";
import { useQuery } from "../lib/api.ts";
import { useVault } from "../lib/vault.ts";
import { Markdown } from "../components/Markdown.tsx";

/** Una nota del vault de Obsidian, de solo lectura en la app (se edita en Obsidian). */
export function VaultNotePage() {
  const [params] = useSearchParams();
  const path = params.get("path") ?? "";
  const { data: note, error } = useQuery<VaultNote>(path ? `/vault/note?path=${encodeURIComponent(path)}` : null);
  const { info, resolve } = useVault();

  if (error || !path) {
    return (
      <div className="container narrow">
        <p className="notice notice-error">This note could not be found in your vault.</p>
        <Link to="/notes" className="btn">
          Back to notes
        </Link>
      </div>
    );
  }
  if (!note) return <div className="container" aria-busy />;

  // El título va en la cabecera de la página; se quita el `# Título` del cuerpo.
  const body = note.body.replace(/^\s*#\s+.+\n/, "");

  return (
    <div className="container">
      <nav className="crumbs">
        <Link to="/notes">← Notes</Link>
      </nav>
      <header className="page-header note-header">
        <div>
          <p className="eyebrow">English notes{note.area ? ` · ${note.area}` : ""}</p>
          <h1>{note.title}</h1>
          {note.tags.length > 0 && (
            <p className="vault-note-tags">
              {note.tags.map((t) => (
                <span key={t} className="tag">
                  {TAGS[t]}
                </span>
              ))}
              {note.mistakes > 0 && <span className="muted"> · {note.mistakes} saved mistake{note.mistakes === 1 ? "" : "s"}</span>}
            </p>
          )}
        </div>
        {info && (
          <div className="note-actions">
            <a className="btn" href={obsidianUrl(info.name, note.path)}>
              Edit in Obsidian
            </a>
          </div>
        )}
      </header>
      <article className="panel note-body">
        <Markdown text={body} variant="vault" resolveLink={resolve} />
      </article>
    </div>
  );
}
