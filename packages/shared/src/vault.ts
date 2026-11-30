/**
 * Vault de Obsidian con apuntes de inglés. Cada nota puede declarar en su frontmatter las categorías de la
 * taxonomía que cubre (`roadtoc1: relative-pronouns`), y la app la enseña cuando fallas un ítem de esa categoría.
 */
import type { Tag } from "./tags.ts";

export interface VaultNoteSummary {
  /** Ruta relativa al vault, con `/` (p. ej. "Grammar/Relative pronouns & clauses.md"). */
  path: string;
  title: string;
  /** Carpeta de primer nivel ("Grammar", "Vocabulary"…), o "" si está en la raíz. */
  area: string;
  tags: Tag[];
  aliases: string[];
  /** Contenido del recuadro «Remember» (`> [!tip]`), en Markdown de una línea. */
  tip: string | null;
  /** Cuántas entradas tiene su sección «My mistakes». */
  mistakes: number;
}

export interface VaultNote extends VaultNoteSummary {
  /** Markdown sin el frontmatter. */
  body: string;
}

export interface VaultInfo {
  /** Nombre del vault en Obsidian (nombre de la carpeta). */
  name: string;
  /** Ruta de la carpeta tal como la ve Windows, si está en /mnt/<unidad>/; si no, la ruta Linux. */
  location: string;
  notes: VaultNoteSummary[];
}

/** obsidian://open para abrir una nota (o el vault) en la app de Obsidian. */
export function obsidianUrl(vault: string, path?: string): string {
  const q = new URLSearchParams({ vault });
  if (path) q.set("file", path.replace(/\.md$/i, ""));
  return `obsidian://open?${q.toString().replace(/\+/g, "%20")}`;
}
