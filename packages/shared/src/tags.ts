/**
 * Taxonomía CERRADA de categorías. Claude etiqueta cada ítem con estas claves al importar; al ser fija, las
 * estadísticas ("dónde fallo más") son comparables entre ejercicios. Añadir una categoría = añadirla aquí.
 */
export const TAGS = {
  // Gramática (sobre todo Part 2)
  "articles-determiners": "Articles & determiners",
  "prepositions": "Prepositions",
  "dependent-prepositions": "Dependent prepositions",
  "relative-pronouns": "Relative pronouns & clauses",
  "pronouns-reference": "Pronouns & reference",
  "auxiliaries": "Auxiliary verbs",
  "modals": "Modal verbs",
  "verb-tenses": "Verb tenses & forms",
  "passive": "Passive voice",
  "conditionals": "Conditionals & wishes",
  "linkers-contrast": "Linkers: contrast & concession",
  "linkers-cause-result": "Linkers: cause, purpose & result",
  "linkers-addition-time": "Linkers: addition, sequence & time",
  "comparatives-quantifiers": "Comparatives & quantifiers",
  "inversion-emphasis": "Inversion & emphasis",
  "reported-speech": "Reported speech",
  "gerunds-infinitives": "Gerunds & infinitives",
  "fixed-expressions": "Fixed expressions & idioms",
  // Vocabulario (sobre todo Part 1 y 4)
  "collocations": "Collocations",
  "phrasal-verbs": "Phrasal verbs",
  "word-meaning": "Shades of meaning",
  // Formación de palabras (Part 3)
  "negative-prefixes": "Negative prefixes",
  "other-prefixes": "Other prefixes",
  "noun-suffixes": "Noun suffixes",
  "adjective-suffixes": "Adjective suffixes",
  "adverb-formation": "Adverb formation",
  "verb-formation": "Verb formation",
  "plurals-compounds": "Plurals & compounds",
  "internal-changes": "Internal spelling changes",
  // Lectura (Parts 5–8)
  "detail": "Detail",
  "opinion-attitude": "Opinion & attitude",
  "inference": "Implication & inference",
  "text-organisation": "Text organisation",
  "vocabulary-in-context": "Vocabulary in context",
} as const;

export type Tag = keyof typeof TAGS;
export const TAG_KEYS = Object.keys(TAGS) as [Tag, ...Tag[]];
export const isTag = (t: unknown): t is Tag => typeof t === "string" && Object.prototype.hasOwnProperty.call(TAGS, t);
