/**
 * Ejercicios de muestra (textos originales) para probar la app sin importar nada.
 * Idempotente: si ya hay muestras, no hace nada. Se ejecuta con `npm run seed`.
 */
import { openDb } from "./db.ts";
import { createExercise } from "./repo.ts";
import { READING_SAMPLES } from "./seed-reading.ts";

const SAMPLES = [
  {
    part: "uoe-1",
    title: "Learning to switch off",
    example: { answer: "A", options: ["deny", "refuse", "reject", "object"] },
    text: `Few people would [[0]] that modern technology has made everyday life easier. Yet many of us find it increasingly difficult to [[1]] a healthy balance between work and rest. Emails arrive at all hours, and there is constant [[2]] to reply to them immediately.

Psychologists have long [[3]] that the brain needs periods of genuine rest. Without them, our ability to concentrate is [[4]] reduced. In response, some companies have now [[5]] measures to protect their employees, such as blocking messages outside office hours.

Staff who were initially [[6]] to the idea now say they would not [[7]] going back to the old system, and that the change has had a [[8]] effect on their wellbeing.`,
    items: [
      { number: 1, options: { A: "hit", B: "strike", C: "reach", D: "make" }, answer: "B", tags: ["collocations"] },
      { number: 2, options: { A: "force", B: "pressure", C: "stress", D: "weight" }, answer: "B", tags: ["word-meaning"] },
      { number: 3, options: { A: "maintained", B: "kept", C: "held", D: "sustained" }, answer: "A", tags: ["word-meaning"] },
      { number: 4, options: { A: "greatly", B: "widely", C: "highly", D: "deeply" }, answer: "A", tags: ["collocations"] },
      { number: 5, options: { A: "taken", B: "made", C: "done", D: "put" }, answer: "A", tags: ["collocations"] },
      { number: 6, options: { A: "hostile", B: "opposite", C: "contrary", D: "adverse" }, answer: "A", tags: ["dependent-prepositions"] },
      { number: 7, options: { A: "contemplate", B: "regard", C: "reckon", D: "suppose" }, answer: "A", tags: ["gerunds-infinitives"] },
      { number: 8, options: { A: "marked", B: "signed", C: "pointed", D: "stamped" }, answer: "A", tags: ["collocations"],
        explanation: "‘A marked effect’ means a clear, noticeable effect. The other adjectives do not collocate with ‘effect’." },
    ],
  },
  {
    part: "uoe-2",
    title: "The quiet return of the letter",
    example: { answer: "when" },
    text: `In an age [[0]] most of us communicate through screens, it may seem surprising that handwritten letters are enjoying something of a revival. [[9]] many young people were never taught joined-up writing at school, a growing number are signing up for calligraphy classes and buying fountain pens.

Part of the appeal lies in the fact [[10]] a letter cannot be written in a hurry. Unlike a text message, [[11]] can be sent in seconds and forgotten just as quickly, a letter requires the writer to slow down and choose their words with care. [[12]] is more, the recipient receives a physical object, one that can be kept for years [[13]] than deleted with a single tap.

Not everyone is convinced, [[14]]. Critics argue that the trend has [[15]] to do with genuine communication and is simply the latest fashion among people with time on [[16]] hands.`,
    items: [
      { number: 9, accepted: ["although", "though", "while", "whilst"], tags: ["linkers-contrast"] },
      { number: 10, accepted: ["that"], tags: ["fixed-expressions"] },
      { number: 11, accepted: ["which"], tags: ["relative-pronouns"],
        explanation: "A non-defining relative clause (after a comma) about a thing needs ‘which’; ‘that’ is not possible after a comma." },
      { number: 12, accepted: ["what"], tags: ["fixed-expressions"] },
      { number: 13, accepted: ["rather"], tags: ["comparatives-quantifiers"] },
      { number: 14, accepted: ["however", "though"], tags: ["linkers-contrast"] },
      { number: 15, accepted: ["little", "nothing"], tags: ["comparatives-quantifiers"] },
      { number: 16, accepted: ["their"], tags: ["pronouns-reference"] },
    ],
  },
  {
    part: "uoe-3",
    title: "Gardening in the city",
    example: { answer: "popularity", stem: "POPULAR" },
    text: `The [[0]] of growing vegetables in cities has risen [[17]] over the past decade. What was once considered an [[18]] hobby is now widely seen as a practical [[19]] to rising food prices.

Community gardens also bring [[20]] together and offer a sense of [[21]] that many city dwellers say is [[22]] from their lives. Critics point out that the limited [[23]] of land remains a serious obstacle, but supporters remain [[24]] in their belief that every city has space to grow food.`,
    items: [
      { number: 17, stem: "DRAMATIC", accepted: ["dramatically"], tags: ["adverb-formation"] },
      { number: 18, stem: "USUAL", accepted: ["unusual"], tags: ["negative-prefixes"] },
      { number: 19, stem: "RESPOND", accepted: ["response"], tags: ["noun-suffixes"] },
      { number: 20, stem: "NEIGHBOUR", accepted: ["neighbours", "neighbors"], tags: ["plurals-compounds"] },
      { number: 21, stem: "BELONG", accepted: ["belonging"], tags: ["noun-suffixes"] },
      { number: 22, stem: "MISS", accepted: ["missing"], tags: ["adjective-suffixes"] },
      { number: 23, stem: "AVAILABLE", accepted: ["availability"], tags: ["noun-suffixes"] },
      { number: 24, stem: "SHAKE", accepted: ["unshakeable", "unshakable"], tags: ["negative-prefixes", "adjective-suffixes"] },
    ],
  },
  {
    part: "uoe-4",
    title: "Transformations: mixed grammar",
    example: {
      sentence: "Do you mind if I open the window?",
      keyword: "OBJECT",
      before: "Do you",
      after: "the window?",
      answer: "object to my opening",
    },
    items: [
      {
        number: 25,
        sentence: "People say that the castle was built in the twelfth century.",
        keyword: "SAID",
        before: "The castle",
        after: "in the twelfth century.",
        halves: [["is said"], ["to have been built"]],
        tags: ["passive"],
      },
      {
        number: 26,
        sentence: "I regret not studying harder for the exam.",
        keyword: "WISH",
        before: "I",
        after: "harder for the exam.",
        halves: [["wish i had", "wish i'd"], ["studied"]],
        tags: ["conditionals"],
      },
      {
        number: 27,
        sentence: "They cancelled the match because of the bad weather.",
        keyword: "CALLED",
        before: "The match",
        after: "the bad weather.",
        halves: [["was called off"], ["because of", "on account of", "owing to", "due to"]],
        tags: ["phrasal-verbs", "passive"],
      },
      {
        number: 28,
        sentence: "It's possible that Tom forgot about the meeting.",
        keyword: "MAY",
        before: "Tom",
        after: "about the meeting.",
        halves: [["may have"], ["forgotten"]],
        tags: ["modals"],
      },
    ],
  },
];

const db = openDb();
const has = db.prepare("SELECT 1 FROM exercises WHERE is_sample = 1 AND part = ?");
let added = 0;
for (const s of [...SAMPLES, ...READING_SAMPLES]) {
  if (has.get(s.part)) continue; // idempotente por parte
  const ex = createExercise(db, s, { sample: true });
  console.log(`+ ${ex.part} · Exercise ${ex.number} · ${ex.title}`);
  added++;
}
if (!added) console.log("Las muestras ya estaban; no se añade nada.");
