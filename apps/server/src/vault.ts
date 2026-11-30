/**
 * Vault de Obsidian con los apuntes de inglés del alumno.
 *
 * - Vive fuera del proyecto (por defecto junto al resto de vaults del usuario en Windows) para abrirlo con Obsidian.
 *   Se cambia con ROADTOC1_VAULT.
 * - La app siembra una nota por categoría de la taxonomía la primera vez; después nunca pisa lo que el alumno
 *   cambie o borre (lo sembrado se apunta en `.roadtoc1.json`).
 * - Toda ruta que llega de fuera (navegador o Claude) se valida: relativa, .md, dentro del vault y sin symlinks.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { PARTS, TAGS, gradeExercise, isTag, type Tag, type VaultInfo, type VaultNote, type VaultNoteSummary } from "@roadtoc1/shared";
import { DATA_DIR, type DB } from "./db.ts";
import { Conflict, NotFound, getAttempt, getExercise } from "./repo.ts";
import { SEED, type SeedNote } from "./vault-seed.ts";

export class BadPath extends Error {}

function defaultVault(): string {
  // Con una carpeta de datos propia (tests, otra instalación) el vault va dentro de ella: nunca al de verdad.
  if (process.env.ROADTOC1_DATA) return join(DATA_DIR, "vault");
  const user = process.env.USER ?? "";
  const obs = `/mnt/c/Users/${user}/Desktop/Obs`;
  if (user && /^[\w.-]+$/.test(user) && existsSync(obs)) return join(obs, "RoadToC1 English");
  return join(DATA_DIR, "vault");
}

export const vaultRoot = () => resolve(process.env.ROADTOC1_VAULT || defaultVault());

const MANIFEST = ".roadtoc1.json";
const MISTAKES = "My mistakes";
const MAX_TEXT = 20_000;

/** Nombre de fichero válido en Windows y Linux a partir del título. */
export const fileTitle = (s: string) => s.replace(/[:]/g, " -").replace(/[\\/*?"<>|]/g, "-").replace(/\s+/g, " ").trim();

// ── Rutas seguras ────────────────────────────────────────────────────────────

/** Convierte una ruta relativa que viene de fuera en absoluta, o lanza BadPath. */
export function safePath(rel: unknown, opts: { mustExist?: boolean } = {}): string {
  if (typeof rel !== "string" || !rel || rel.length > 300) throw new BadPath("Invalid path.");
  if (rel.includes("\0") || /^[\\/]|^[a-z]:/i.test(rel)) throw new BadPath("The path must be relative to the vault.");
  const parts = rel.split(/[\\/]/);
  if (parts.some((p) => p === ".." || p === "." || p === "" || p.startsWith("."))) throw new BadPath("Invalid path.");
  if (!/\.md$/i.test(rel)) throw new BadPath("Only Markdown notes (.md).");
  const root = vaultRoot();
  const abs = resolve(root, ...parts);
  if (!abs.startsWith(root + sep)) throw new BadPath("Outside the vault.");
  if (opts.mustExist) {
    if (!existsSync(abs)) throw new NotFound("note");
    // Un symlink dentro del vault no puede sacar la lectura/escritura fuera.
    const real = realpathSync(abs);
    if (!real.startsWith(realpathSync(root) + sep)) throw new BadPath("Outside the vault.");
  }
  return abs;
}

const relOf = (abs: string) => relative(vaultRoot(), abs).split(sep).join("/");

// ── Siembra ──────────────────────────────────────────────────────────────────

function seedMarkdown(n: SeedNote): string {
  const title = TAGS[n.tag];
  const yamlList = (xs: string[]) => `[${xs.map((x) => JSON.stringify(x)).join(", ")}]`;
  const related = (n.related ?? []).map((t) => `- [[${fileTitle(TAGS[t])}]]`);
  return [
    "---",
    `roadtoc1: ${n.tag}`,
    `aliases: ${yamlList(n.aliases)}`,
    `tags: [roadtoc1, ${n.area.toLowerCase().replace(/\s+/g, "-")}]`,
    "---",
    `# ${title}`,
    "",
    "> [!tip] Remember",
    `> ${n.tip}`,
    "",
    "## Rule",
    ...n.rule.map((r) => `- ${r}`),
    "",
    "## Examples",
    ...n.examples.map((e) => `- ${e}`),
    "",
    "## Exam traps",
    ...n.traps.map((t) => `- ${t}`),
    ...(related.length ? ["", "## See also", ...related] : []),
    "",
    `## ${MISTAKES}`,
    "",
  ].join("\n");
}

function homeMarkdown(): string {
  const areas = [...new Set(SEED.map((s) => s.area))];
  return [
    "# RoadToC1 English",
    "",
    "Your C1 notes. RoadToC1 shows the **Remember** box of a note whenever you get a question of that kind wrong,",
    "and the tutor uses these notes to explain your mistakes. Edit them freely: the app never overwrites your changes.",
    "",
    "- A note is linked to an exam category with `roadtoc1: <category>` in its properties (see any note below).",
    `- Wrong answers you save from the app go under **${MISTAKES}** in the matching note.`,
    "- New notes of your own can go anywhere in the vault.",
    "",
    ...areas.flatMap((a) => ["", `## ${a}`, ...SEED.filter((s) => s.area === a).map((s) => `- [[${fileTitle(TAGS[s.tag])}]]`)]),
    "",
  ].join("\n");
}

/** Crea el vault y las notas que falten. Nunca pisa ni resucita lo que el alumno haya cambiado o borrado. */
export function ensureVault(): { root: string; created: string[] } {
  const root = vaultRoot();
  mkdirSync(root, { recursive: true });
  const manPath = join(root, MANIFEST);
  let seeded: string[] = [];
  try {
    seeded = (JSON.parse(readFileSync(manPath, "utf8")) as { seeded?: string[] }).seeded ?? [];
  } catch {
    /* primera vez */
  }
  const created: string[] = [];
  const write = (key: string, rel: string, content: string) => {
    if (seeded.includes(key)) return;
    const abs = join(root, ...rel.split("/"));
    if (!existsSync(abs)) {
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, content, { flag: "wx" });
      created.push(rel);
    }
    seeded.push(key);
  };
  write("home", "Home.md", homeMarkdown());
  for (const n of SEED) write(`tag:${n.tag}`, `${n.area}/${fileTitle(TAGS[n.tag])}.md`, seedMarkdown(n));
  writeFileSync(manPath, JSON.stringify({ seeded, note: "Notes RoadToC1 already created; delete a key to recreate it." }, null, 2));
  return { root, created };
}

// ── Lectura ──────────────────────────────────────────────────────────────────

interface Parsed {
  meta: Record<string, string | string[]>;
  body: string;
}

/** Frontmatter YAML sencillo: `key: valor`, `key: [a, "b"]` y listas con `- a`. */
export function parseNote(text: string): Parsed {
  const src = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(src);
  if (!m) return { meta: {}, body: src };
  const meta: Record<string, string | string[]> = {};
  let listKey: string | null = null;
  const unq = (s: string) => s.trim().replace(/^(["'])(.*)\1$/, "$2");
  for (const line of m[1]!.split("\n")) {
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && listKey) {
      (meta[listKey] as string[]).push(unq(item[1]!));
      continue;
    }
    const kv = /^([\w-]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const [, key, raw] = kv as unknown as [string, string, string];
    listKey = null;
    if (raw === "") {
      meta[key] = [];
      listKey = key;
    } else if (raw.startsWith("[") && raw.endsWith("]")) {
      meta[key] = (raw.slice(1, -1).match(/"[^"]*"|'[^']*'|[^,]+/g) ?? []).map(unq).filter(Boolean);
    } else meta[key] = unq(raw);
  }
  return { meta, body: src.slice(m[0].length) };
}

const asList = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

function tipOf(body: string): string | null {
  const lines = body.split("\n");
  const i = lines.findIndex((l) => /^>\s*\[!tip\]/i.test(l));
  if (i < 0) return null;
  const out: string[] = [];
  for (let j = i + 1; j < lines.length && /^>/.test(lines[j]!); j++) out.push(lines[j]!.replace(/^>\s?/, ""));
  return out.join(" ").trim() || null;
}

function countMistakes(body: string): number {
  const i = body.search(new RegExp(`^##\\s+${MISTAKES}\\s*$`, "m"));
  if (i < 0) return 0;
  const rest = body.slice(i).split("\n").slice(1);
  const end = rest.findIndex((l) => /^#{1,2}\s/.test(l));
  return (end < 0 ? rest : rest.slice(0, end)).filter((l) => /^\s*-\s+\S/.test(l)).length;
}

function summarise(abs: string, text: string): VaultNote {
  const { meta, body } = parseNote(text);
  const rel = relOf(abs);
  const h1 = /^#\s+(.+)$/m.exec(body)?.[1]?.trim();
  return {
    path: rel,
    title: h1 ?? basename(abs).replace(/\.md$/i, ""),
    area: rel.includes("/") ? rel.split("/")[0]! : "",
    tags: asList(meta.roadtoc1).filter(isTag),
    aliases: asList(meta.aliases),
    tip: tipOf(body),
    mistakes: countMistakes(body),
    body,
  };
}

function walk(dir: string, out: string[] = [], depth = 0): string[] {
  if (depth > 6) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue; // .obsidian, .trash, manifiesto
    const abs = join(dir, e.name);
    if (e.isDirectory()) walk(abs, out, depth + 1);
    else if (e.isFile() && /\.md$/i.test(e.name) && statSync(abs).size <= 512 * 1024) out.push(abs);
  }
  return out;
}

export function listVault(): VaultNoteSummary[] {
  const root = vaultRoot();
  if (!existsSync(root)) return [];
  return walk(root)
    .map((abs) => {
      const { body: _b, ...s } = summarise(abs, readFileSync(abs, "utf8"));
      return s;
    })
    .sort((a, b) => a.area.localeCompare(b.area) || a.title.localeCompare(b.title));
}

export function vaultInfo(): VaultInfo {
  const root = vaultRoot();
  const win = /^\/mnt\/([a-z])\/(.*)$/.exec(root);
  return {
    name: basename(root),
    location: win ? `${win[1]!.toUpperCase()}:\\${win[2]!.split("/").join("\\")}` : root,
    notes: listVault(),
  };
}

export function readVaultNote(rel: unknown): VaultNote {
  const abs = safePath(rel, { mustExist: true });
  return summarise(abs, readFileSync(abs, "utf8"));
}

/** La nota de cada categoría (si hay varias, la primera por ruta). */
export function notesForTags(tags: string[]): Partial<Record<Tag, VaultNoteSummary>> {
  const want = new Set(tags.filter(isTag));
  const out: Partial<Record<Tag, VaultNoteSummary>> = {};
  if (!want.size) return out;
  for (const n of listVault()) for (const t of n.tags) if (want.has(t) && !out[t]) out[t] = n;
  return out;
}

export function searchVault(query: string, tag?: string): VaultNoteSummary[] {
  const q = query.trim().toLowerCase();
  const root = vaultRoot();
  if (!existsSync(root)) return [];
  return walk(root)
    .map((abs) => summarise(abs, readFileSync(abs, "utf8")))
    .filter((n) => (!tag || n.tags.includes(tag as Tag)) && (!q || `${n.title}\n${n.aliases.join("\n")}\n${n.body}`.toLowerCase().includes(q)))
    .slice(0, 10)
    .map(({ body: _b, ...s }) => s);
}

// ── Escritura ────────────────────────────────────────────────────────────────

/** Añade líneas al final de una sección `## <section>` (la crea al final si no existe). */
function appendToSection(text: string, section: string, lines: string): string {
  const src = text.replace(/\s*$/, "\n");
  const re = new RegExp(`^##\\s+${section.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "m");
  const m = re.exec(src);
  if (!m) return `${src}\n## ${section}\n\n${lines}\n`;
  const start = m.index + m[0].length;
  const next = src.slice(start).search(/^#{1,2}\s/m);
  const end = next < 0 ? src.length : start + next;
  const before = src.slice(0, end).replace(/\s*$/, "");
  const after = src.slice(end);
  return `${before}\n${lines}\n${after ? `\n${after}` : ""}`;
}

const oneLine = (s: string, max: number) => s.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Herramienta de Claude: añade texto a una sección de una nota existente. */
export function vaultAppend(rel: unknown, section: unknown, text: unknown) {
  const abs = safePath(rel, { mustExist: true });
  const sec = typeof section === "string" ? oneLine(section, 60).replace(/^#+\s*/, "") : "";
  if (!sec) throw new BadPath("Section is required.");
  if (typeof text !== "string" || !text.trim()) throw new BadPath("Text is required.");
  const body = text.trim().slice(0, MAX_TEXT);
  writeFileSync(abs, appendToSection(readFileSync(abs, "utf8"), sec, body));
  return relOf(abs);
}

/** Herramienta de Claude: crea una nota nueva (nunca sobrescribe). */
export function vaultCreate(rel: unknown, content: unknown) {
  const abs = safePath(rel);
  if (typeof content !== "string" || !content.trim()) throw new BadPath("Content is required.");
  if (existsSync(abs)) throw new Conflict("A note with that name already exists; use vault_append.");
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content.slice(0, MAX_TEXT * 2), { flag: "wx" });
  return relOf(abs);
}

/** Frase del ítem con el hueco, para que el fallo se entienda en la nota. */
function itemContext(content: ReturnType<typeof getExercise>["content"], n: number): string {
  const item = content.items.find((i) => i.number === n) as Record<string, unknown> | undefined;
  if (!item) return "";
  if (typeof item.sentence === "string") return `${item.sentence} → ${item.before ?? ""} ___ ${item.after ?? ""} (${item.keyword})`;
  if (typeof item.question === "string") return item.question;
  const text = (content as { text?: string }).text ?? "";
  const at = text.indexOf(`[[${n}]]`);
  if (at < 0) return "";
  const from = Math.max(text.lastIndexOf(".", at - 1) + 1, at - 120);
  const toDot = text.indexOf(".", at);
  const to = Math.min(toDot < 0 ? text.length : toDot + 1, at + 120);
  const stem = typeof item.stem === "string" ? ` (${item.stem.toUpperCase()})` : "";
  return text.slice(from, to).replace(`[[${n}]]`, "___").replace(/\[\[\d+\]\]/g, "…").trim() + stem;
}

/**
 * Guarda un fallo en la nota de su categoría (sección «My mistakes»). Los datos salen del intento en la BD,
 * no del navegador. Idempotente: cada fallo lleva un id de bloque `^rtc-<intento>-<pregunta>`.
 */
export function saveMistake(db: DB, attemptId: number, number: number) {
  const attempt = getAttempt(db, attemptId);
  if (!attempt.submittedAt) throw new Conflict("Check your answers first.");
  const ex = getExercise(db, attempt.exerciseId);
  const result = gradeExercise(ex.content, attempt.responses).items.find((i) => i.number === number);
  if (!result) throw new NotFound("question");
  if (result.points === result.maxPoints) throw new Conflict("That answer is correct.");
  const notes = notesForTags(result.tags);
  const targets = [...new Set(Object.values(notes).map((n) => n!.path))];
  if (!targets.length) throw new Conflict("There is no note for this kind of question yet.");

  const info = PARTS[ex.part];
  const block = `^rtc-${attemptId}-${number}`;
  const given = oneLine(result.given, 120) || "(no answer)";
  const date = new Date().toISOString().slice(0, 10);
  const ctx = oneLine(itemContext(ex.content, number), 300);
  const line =
    `- ${date} · Part ${info.number} · Exercise ${ex.number} · Q${number} — wrote *${given.replace(/\*/g, "")}* → **${oneLine(result.expected.join(" / "), 160).replace(/\*/g, "")}**` +
    (ctx ? ` — “${ctx.replace(/[\[\]]/g, "")}”` : "") +
    ` ${block}`;

  const saved: { path: string; title: string; already: boolean }[] = [];
  for (const rel of targets) {
    const abs = safePath(rel, { mustExist: true });
    const text = readFileSync(abs, "utf8");
    const title = summarise(abs, text).title;
    if (text.includes(block)) {
      saved.push({ path: rel, title, already: true });
      continue;
    }
    writeFileSync(abs, appendToSection(text, MISTAKES, line));
    saved.push({ path: rel, title, already: false });
  }
  return { saved };
}
