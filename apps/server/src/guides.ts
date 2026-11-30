/**
 * Instrucciones para Claude al extraer ejercicios de un PDF. Las devuelve la herramienta MCP `get_schema`.
 */
import { z } from "zod";
import {
  PARTS,
  Reading5Content,
  Reading6Content,
  Reading7Content,
  Reading8Content,
  TAGS,
  Uoe1Content,
  Uoe2Content,
  Uoe3Content,
  Uoe4Content,
  isPartId,
  type PartId,
} from "@roadtoc1/shared";

const SCHEMAS = {
  "uoe-1": Uoe1Content,
  "uoe-2": Uoe2Content,
  "uoe-3": Uoe3Content,
  "uoe-4": Uoe4Content,
  "reading-5": Reading5Content,
  "reading-6": Reading6Content,
  "reading-7": Reading7Content,
  "reading-8": Reading8Content,
} as const;

const COMMON = `General rules
- One exercise per test/text in the PDF. Keep the original order. "label" = how the PDF names it (e.g. "Test 7").
- "title" = the heading of the text. If the text has no heading, use a short neutral title (e.g. "Test 7").
- Copy the text EXACTLY as printed (spelling, punctuation, British/American forms). Do not fix, shorten or paraphrase.
  Join lines broken by the layout; separate paragraphs with a blank line ("\\n\\n"). Drop page furniture
  (page numbers, "Example:" boxes, decorative headers, scan noise).
- Gaps go inline as [[N]] where N is the question number printed next to the gap. The example gap is [[0]];
  put its answer in "example". Every item must have its [[N]] in the text and vice versa.
- Answers come from the answer key, matched by test/exercise number. The key can be a separate file (role "key")
  or inside the same PDF as the exercises (role "both"; often at the end, after each test, or upside down / in a
  box). Look for it in every attached file before deciding there is none. If the key gives alternatives separated
  by "/", list each one separately. Only if there is no key anywhere, omit the answer fields — do NOT invent answers.
- "tags": 1–2 keys per item from the taxonomy below, describing what the gap tests. Only these keys are valid.
- "explanation": for every item with an answer, one or two short sentences in English saying WHY that word is
  right (the grammar/collocation at work). Plain text, no markdown.
- If something is illegible or doubtful, still submit your best reading and say so in that exercise's "notes"
  (e.g. "Gap 12: the printed number is unclear"). The user reviews every exercise before saving.`;

const PER_PART: Record<keyof typeof SCHEMAS, string> = {
  "uoe-1": `Part 1 (multiple-choice cloze): each item has "options" {A,B,C,D} as printed and "answer" = the letter.
The example: "example": {"answer": "<letter>", "options": [A,B,C,D]}.`,
  "uoe-2": `Part 2 (open cloze): each item has "accepted" = list of valid single words (lowercase is fine).
The example: "example": {"answer": "<word>"}. Example boxes printed letter by letter ("T O") are one word ("to").`,
  "uoe-3": `Part 3 (word formation): each item has "stem" = the word in capitals printed beside that line, and
"accepted" = the valid forms. The example: "example": {"answer": "<word>", "stem": "<STEM>"}.`,
  "uoe-4": `Part 4 (key word transformation): no running text. Each item: "sentence" (first sentence), "keyword",
"before" and "after" (the second sentence split at the gap), and "halves": [[first-half variants], [second-half variants]]
following the answer key's split (keys usually mark it with "|" or by bolding). Example: same fields plus "answer".`,
  "reading-5": `Reading Part 5 (multiple choice): "text" = the whole article (paragraphs separated by a blank line, NO [[N]] markers).
Each item: "question" (the stem, as printed), "options" {A,B,C,D}, "answer" = the letter. Tags from the reading group
(detail, opinion-attitude, inference, text-organisation, vocabulary-in-context).`,
  "reading-6": `Reading Part 6 (cross-text matching): "sections" = the texts, each {key: "A".."D", title: writer/heading, text}.
Each item: "question" (e.g. "Which reviewer has a different view from the others on…?") and "answer" = the section letter.`,
  "reading-7": `Reading Part 7 (gapped text): "text" = the article with [[41]]…[[46]] where paragraphs were removed (each marker
on its own, between paragraphs). "paragraphs" = the removed paragraphs {key: "A".."G", text}. Each item: number + "answer" = letter.
The explanation should name the reference words that link the paragraph to the text before and after it.`,
  "reading-8": `Reading Part 8 (multiple matching): "sections" = the sections {key: "A".."E", title?, text}. Each item: "question"
(the statement, e.g. "mentions a change of career") and "answer" = the section letter. Letters can repeat.`,
};

export function schemaGuide(part: string): string {
  if (!isPartId(part) || !(part in SCHEMAS)) {
    return `Unknown or unsupported part "${part}". Supported: ${Object.keys(SCHEMAS).join(", ")}.`;
  }
  const p = part as keyof typeof SCHEMAS;
  const info = PARTS[p as PartId];
  const jsonSchema = z.toJSONSchema(SCHEMAS[p], { io: "input", unrepresentable: "any" });
  const taxonomy = Object.entries(TAGS)
    .map(([k, v]) => `${k} (${v})`)
    .join("; ");
  return [
    `RoadToC1 exercise format — ${info.section} Part ${info.number}: ${info.name}. Questions are numbered ${info.questions[0]}–${info.questions[1]} in the real exam; keep the numbers printed in the PDF.`,
    COMMON,
    PER_PART[p],
    `Tag taxonomy: ${taxonomy}`,
    `JSON Schema of "content":\n${JSON.stringify(jsonSchema)}`,
  ].join("\n\n");
}
