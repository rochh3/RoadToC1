/**
 * Apuntes que trae la app: la chuleta de conectores y estructuras C1 y una plantilla de referencia por cada tipo
 * de Writing del C1 Advanced (Part 1 essay; Part 2 review, report, proposal, letter/email).
 *
 * Las plantillas son un texto modelo seguido con los huecos entre corchetes, `[QUÉ VA AQUÍ, ej: …]`.
 * Se sincronizan al arrancar (ver notes.ts → ensureBuiltins); son de solo lectura.
 */
import type { Genre, NoteKind } from "@roadtoc1/shared";

export interface Builtin {
  key: string;
  kind: NoteKind;
  genre: Genre | null;
  title: string;
  body: string;
}

// ── Chuleta de conectores y estructuras ─────────────────────────────────────

const CONNECTORS_MD = `Use them to link ideas **and** to show range — the examiner rewards variety, not quantity. Two or three
well-placed structures per paragraph are plenty.

## Connectors by function

| Function | Formal / neutral | Example |
|---|---|---|
| **Adding** | Moreover · Furthermore · In addition · What is more · Not to mention… · Coupled with this, | *What is more, the scheme would cost very little.* |
| **Contrasting** | However · Nevertheless · Nonetheless · Conversely · On the other hand · Whereas · While | *Some favour fines, whereas others call for education.* |
| **Conceding** | Admittedly · Granted, … but · That said, · Even so · Although · Much as… · Despite / In spite of the fact that | *Granted, it is expensive, but the benefits are clear.* |
| **Cause** | Owing to · Due to the fact that · Since · In view of · Given that · As a consequence of | *Given that funds are limited, priorities must be set.* |
| **Result** | Consequently · As a result · Hence · Thus · Therefore · Thereby · This, in turn, leads to… | *Traffic was reduced, thereby improving air quality.* |
| **Purpose** | So as to · In order to · With a view to + -ing · With the aim of + -ing | *…with a view to attracting younger visitors.* |
| **Example** | For instance · A case in point is · This is clearly illustrated by · Take, for example, · Notably, | *A case in point is the city of Copenhagen.* |
| **Emphasis** | Indeed · Above all · In particular · Not least · It is worth noting that · Undoubtedly | *Above all, safety must come first.* |
| **Sequencing** | Firstly · To begin with · Secondly · Finally · Last but not least | *Last but not least, the staff were superb.* |
| **Condition** | Provided (that) · As long as · Unless · On condition that · In the event of | *Provided that it is well managed, it will succeed.* |
| **Opinion** | In my view · From my perspective · I would argue that · It seems to me that · I firmly believe | *I would argue that prevention is preferable.* |
| **Reformulating** | In other words · That is to say · To put it another way | *In other words, the plan pays for itself.* |
| **Concluding** | All things considered · On balance · All in all · To sum up · In conclusion · Ultimately | *On balance, the first option seems wiser.* |

## C1 grammar structures

| Structure | Pattern | Example |
|---|---|---|
| **Negative inversion** | Not only + aux + S… but also · Rarely / Seldom / Never + aux + S | *Not only does it save money, but it also protects the environment.* |
| **Only-inversion** | Only by / Only when / Only if + clause, aux + S | *Only by working together will we solve this.* |
| **Inverted conditionals** | Should + S + verb · Were + S + to · Had + S + p.p. · Had it not been for + noun | *Were the council to act now, the problem could be solved.* |
| **Mixed conditional** | If + past perfect, would + verb (now) | *If I had known, I would be better prepared now.* |
| **Concessive inversion** | Adjective + though / as + S + may be | *Valuable though this factor may be, it has its limits.* |
| **Cleft sentences** | What… is/was… · It is/was… that… · The reason why… is that… | *What impressed me most was the staff's patience.* |
| **Passive reporting** | It is widely believed / claimed that… · X is said / considered to… | *It is widely acknowledged that exercise reduces stress.* |
| **Participle clauses** | Having + p.p., … · -ing / p.p. clause | *Having visited many parks, I can compare them fairly.* |
| **Subjunctive** | It is essential / vital that + S + base form · I recommend that + S + (should) + verb | *It is vital that every visitor be informed.* |
| **Comparative correlatives** | The more…, the more… | *The more you love speed, the more you will enjoy it.* |
| **However / No matter** | However + adj + S + may be · No matter how… | *However tempting it may be, we should not rush.* |
| **Nominalisation** | the + noun of the verb (introduce → the introduction of) | *The introduction of fees led to a fall in visitors.* |
| **Modal perfects** | would / might / could / should have + p.p. | *More signs would have made it easier to find our way.* |
| **Emphatic do** | do / does / did + verb | *The guide did make a real difference.* |
| **Such / so… that** | such + (adj) noun + that · so + adj + that | *It was such a success that it was repeated.* |

## Register reminders

- **Essay, report, proposal:** formal — no contractions, no phrasal verbs where a single verb exists (*investigate*, not *look into*).
- **Review, article-style letter:** semi-formal — some personal tone and rhetorical questions are fine, but keep idioms to one or two.
- Avoid repeating the same connector: vary *However / Nevertheless / That said*.`;

// ── Plantillas ───────────────────────────────────────────────────────────────

const ESSAY = `It goes without saying that [TEMA GENERAL DEL ENSAYO, ej: the location where we live] is one of the most crucial [SUSTANTIVO PLURAL RELACIONADO, ej: decisions / aspects] nowadays. Broadly speaking, people tend to single out [OPCIÓN 1] along with [OPCIÓN 2] as the main factors that should be taken into account.

Regarding [OPCIÓN 1], it is well known that it is a fascinating way to [VENTAJA PRINCIPAL DE LA OPCIÓN 1]. Not only [INVERSIÓN (Auxiliar + Sujeto + Verbo), ej: can we deliver an important message / do people improve their skills], but we can also [SEGUNDA VENTAJA DE LA OPCIÓN 1]. Furthermore, it is claimed that [TERCERA VENTAJA O EXPANSIÓN]. Nonetheless, [ADJETIVO POSITIVO, ej: valuable / vital] though this factor may be, many people point out that [LIMITACIÓN O DESVENTAJA DE LA OPCIÓN 1].

On the other hand, [OPCIÓN 2] is a remarkably essential factor to bear in mind due to the fact that [RAZÓN PRINCIPAL DE LA OPCIÓN 2]. Although [ORACIÓN CONCESIVA BÁSICA, ej: relatively few people are keen on it / it might seem less attractive at first], those who enjoy it are often motivated to [BENEFICIO PARA ESTE GRUPO]. Hence, [OPCIÓN 2] can be extremely powerful, as [CONSECUENCIA LÓGICA O RESULTADO DIRECTO].

To sum up, as far as I am concerned, I firmly believe that [TU OPCIÓN PREFERIDA] is one step ahead of the alternative when it comes to [ASPECTO CLAVE DEL QUE TRATA EL TEXTO]. Had it not been for [CONDICIONAL INVERTIDO MIXTO O TIPO 3 (Had + Sujeto + Participio / Had it not been for + Sustantivo), ej: the importance of this work / the profound impact of this medium], people would [CONSECUENCIA HIPOTÉTICA (would + verbo base / would have + participio), ej: take other factors into consideration / have chosen differently]; however, [TU OPCIÓN PREFERIDA] remains indispensable for many of us.`;

const REVIEW = `**[TÍTULO LLAMATIVO, SIN COLOQUIALISMOS, ej: Thrills, Views and Flavours: Why PortAventura Stands Out]**

Having [EXPERIENCIA QUE TE DA CREDIBILIDAD, ej: been to a fair number of theme parks], I had high expectations of [NOMBRE DEL LUGAR / PRODUCTO] when I [CUÁNDO Y CÓMO LO PROBASTE, ej: visited it for the first time last week], and I can say without hesitation that it is [VEREDICTO GENERAL, ej: the finest I have ever experienced].

What impressed me most was [LO QUE MÁS TE GUSTÓ]. [DETALLE CONCRETO + EFECTO EN TI, ej: Plummeting down such precipitous drops was exhilarating and left me breathless]. Equally memorable was [SEGUNDO PUNTO FUERTE], which [POR QUÉ DESTACA, ej: offers spectacular views of the coast]. Last but not least, [TERCER PUNTO FUERTE] deserves a mention: it is not only [CUALIDAD 1] but also [CUALIDAD 2, SIN REPETIR LA IDEA ANTERIOR].

That said, there is still room for improvement. Had there been [MEJORA 1, ej: an information kiosk near the entrance], [ACCIÓN QUE HABRÍA SIDO MÁS FÁCIL, ej: finding our way around] would have been far easier. I would also recommend that the management [MEJORA 2 EN SUBJUNTIVO (verbo base), ej: install more waste bins at strategic points], so that [BENEFICIO, ej: the premises remain pristine].

As for who would enjoy it most, [PÚBLICO PRINCIPAL, ej: thrill-seekers] are the obvious audience: the more [COMPARATIVO, ej: you love extreme experiences], the more [CONSECUENCIA, ej: its roller coasters will fascinate you]. [SEGUNDO PÚBLICO, ej: Families with young children], however, will also find plenty to do, as [RAZÓN, ej: the Ferris wheel and the haunted house are ideal for younger visitors]. Even [PÚBLICO INESPERADO, ej: those who prefer a slower pace] could happily [QUÉ PODRÍAN HACER, ej: spend a day sampling the food].

All in all, [NOMBRE DEL LUGAR / PRODUCTO] is well worth [a visit / your time], and I would wholeheartedly recommend it to anyone looking for [LO QUE OFRECE, ej: an unforgettable day out].`;

const REPORT = `**[TÍTULO DEL INFORME, ej: Report on the college's sports facilities]**

### Introduction
The aim of this report is to [OBJETIVO 1, ej: assess the current sports facilities] and to [OBJETIVO 2, ej: recommend ways of improving them]. It is based on [FUENTE DE INFORMACIÓN, ej: a survey carried out among students and staff].

### [ENCABEZADO 1, ej: Current situation]
It emerged from the survey that [HALLAZGO PRINCIPAL]. The vast majority of [GRUPO, ej: respondents] stated that [OPINIÓN MAYORITARIA], whereas only a minority [OPINIÓN MINORITARIA]. What is particularly striking is that [DATO LLAMATIVO].

### [ENCABEZADO 2, ej: Main issues]
However, a number of [GRUPO] expressed concern about [PROBLEMA 1]. Not only is [PROBLEMA 2 (sujeto + adjetivo), ej: the gym poorly equipped], but [PROBLEMA 3, ej: the changing rooms] are also [ADJETIVO, ej: in urgent need of repair]. As a consequence, [CONSECUENCIA NEGATIVA].

### Recommendations
In light of the above, it is recommended that [QUIÉN, ej: the college] [RECOMENDACIÓN 1 EN SUBJUNTIVO (verbo base), ej: invest in new equipment]. In addition, it would be advisable to [RECOMENDACIÓN 2], thereby [BENEFICIO EN -ING, ej: encouraging more students to take part].

### Conclusion
Were these measures to be implemented, [RESULTADO ESPERADO (would + verbo), ej: the facilities would meet the needs of all users]. It is therefore essential that [QUIÉN] [ACCIÓN EN SUBJUNTIVO (verbo base), ej: act on these findings] without delay.`;

const PROPOSAL = `**[TÍTULO DE LA PROPUESTA, ej: Proposal for a student-run café]**

### Introduction
The purpose of this proposal is to [OBJETIVO, ej: outline the current lack of social spaces] and to suggest [QUÉ PROPONES EN GENERAL, ej: how a student-run café could address it].

### Current situation
At present, [SITUACIÓN ACTUAL]. Despite [ASPECTO POSITIVO QUE YA EXISTE], it has become apparent that [PROBLEMA]. As a result, [CONSECUENCIA NEGATIVA].

### [ENCABEZADO, ej: Proposed changes]
I would propose that [SUJETO] [PROPUESTA 1 EN SUBJUNTIVO (verbo base / be + participio), ej: be converted into a café run by volunteers]. Another possibility would be to [PROPUESTA 2], provided that [CONDICIÓN, ej: the costs are shared with the student union].

### Benefits
Not only would this [BENEFICIO 1, ej: give students somewhere to relax], but it would also [BENEFICIO 2]. What is more, it would enable [QUIÉN] to [QUÉ PODRÍAN HACER]. In the long term, [BENEFICIO A LARGO PLAZO].

### Conclusion
I am confident that, should these suggestions be adopted, [RESULTADO ESPERADO]. Only by [ACCIÓN EN -ING, ej: investing in shared spaces] can we [OBJETIVO FINAL, ej: build a stronger student community].`;

const LETTER = `Dear [DESTINATARIO, ej: Sir or Madam / Mr Smith],

I am writing with regard to [MOTIVO, ej: the article published in your magazine last week], in which [DETALLE, ej: you claimed that young people read less than ever].

First of all, I would like to point out that [PUNTO 1]. Having [PARTICIPIO + EXPERIENCIA, ej: worked as a volunteer at the local library], I was surprised to find that [LO QUE TE SORPRENDIÓ]. Indeed, [DETALLE QUE LO REFUERZA].

In addition, [PUNTO 2]. What concerns me most is that [PREOCUPACIÓN PRINCIPAL]. Not only [INVERSIÓN (Auxiliar + Sujeto + Verbo), ej: does the article ignore recent studies], but it also [SEGUNDO PROBLEMA].

In light of this, I would be grateful if you could [PETICIÓN 1, ej: publish a response from readers]. I would also like to suggest that [SUJETO] [SUGERENCIA EN SUBJUNTIVO (verbo base), ej: consider interviewing students directly], as this would [BENEFICIO].

Should you require any further information, please do not hesitate to contact me. I look forward to [VERBO EN -ING, ej: hearing from you / reading your reply].

Yours [faithfully (si empiezas con Dear Sir or Madam) / sincerely (si usas el apellido)],

[TU NOMBRE]`;

const head = (words: string, register: string) => `*${words} words · ${register}*\n\n`;
const tail = (structures: string) => `\n\n---\n\n**C1 structures in this template:** ${structures}`;

const TEMPLATES: { genre: Genre; title: string; body: string }[] = [
  {
    genre: "essay",
    title: "Essay (Part 1)",
    body:
      head("220–260", "Formal") +
      ESSAY +
      tail("negative inversion (*Not only can we…*), passive reporting (*it is claimed that*), concessive inversion (*valuable though this factor may be*), inverted conditional (*Had it not been for…*)."),
  },
  {
    genre: "review",
    title: "Review (Part 2)",
    body:
      head("220–260", "Semi-formal, the same from start to finish") +
      REVIEW +
      tail("participle clause (*Having been to…*), cleft sentences (*What impressed me most was…*), inversion (*Equally memorable was…*), inverted third conditional (*Had there been…*), subjunctive (*recommend that the management install*), comparative correlative (*the more…, the more…*)."),
  },
  {
    genre: "report",
    title: "Report (Part 2)",
    body:
      head("220–260", "Formal and impersonal, with headings") +
      REPORT +
      tail("cleft sentence (*What is particularly striking is that…*), negative inversion (*Not only is…*), subjunctive (*it is recommended that the college invest*), *thereby* + -ing, inverted conditional (*Were these measures to be implemented…*)."),
  },
  {
    genre: "proposal",
    title: "Proposal (Part 2)",
    body:
      head("220–260", "Formal and persuasive, with headings") +
      PROPOSAL +
      tail("subjunctive (*I would propose that it be…*), *provided that*, negative inversion (*Not only would this…*), inverted conditional (*should these suggestions be adopted*), only-inversion (*Only by… can we…*)."),
  },
  {
    genre: "letter",
    title: "Formal letter / email (Part 2)",
    body:
      head("220–260", "Formal") +
      LETTER +
      tail("participle clause (*Having worked…*), cleft sentence (*What concerns me most is that…*), negative inversion (*Not only does…*), subjunctive (*suggest that they consider*), inverted conditional (*Should you require…*)."),
  },
];

export const BUILTINS: Builtin[] = [
  { key: "c1-connectors", kind: "note", genre: null, title: "C1 connectors & structures", body: CONNECTORS_MD },
  ...TEMPLATES.map((t) => ({ key: `template-${t.genre}`, kind: "writing-template" as const, genre: t.genre, title: t.title, body: t.body })),
];
