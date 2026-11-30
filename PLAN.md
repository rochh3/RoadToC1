# Plan — Local practice platform for C1 Advanced

> Status: **phases 0–5 and the extras are implemented** (see [§11 Progress](#11-progress)). Name: **RoadToC1**.

## 1. Goal

A **local** web app (it runs on your PC and opens in the browser) for practising the C1 Advanced, with an
interface in the style of the official computer-based exam but with its own identity (no names or logos of
the exam board). Three things set it apart:

1. **Claude-powered importer**: you upload a PDF (exercises and, optionally, the answer key) and Claude turns
   it into interactive exercises inside the right part (e.g. *Use of English · Part 2 → Exercise 1, 2, 3…*).
2. **Instant marking** against the key, with an item-by-item breakdown.
3. **Side-panel tutor**: a chat with Claude that knows the exercise, your answers and your mistakes.

Plus **statistics**: exercises done, accuracy by part, by item type and by grammar category (where you fail
most), and progress over time.

## 2. Scope by phase

| Phase | Deliverable | Definition of done |
|---|---|---|
| **0. Foundations** | Project, local server, database, design system, layout (header, bottom question-navigation bar) | `npm run dev` opens the empty app with the final design |
| **1. Exercise engine** | Shared exercise schema + renderers for **UoE Parts 1–4** (starting with Part 2) + marking + saving attempts | I can do a hand-written Part 2 exercise and see my score and mistakes |
| **2. Claude importer** | PDF upload → structured extraction → **review/edit screen** → save as Exercise N | Importing two Part 2 PDFs generates all their exercises with keys |
| **3. Tutor** | Side chat with streaming, exercise context and history per attempt | I ask "why *whereby* and not *which*?" on item 5 and get an answer in context |
| **4. Statistics** | Dashboard with totals, % by part, most-missed categories, progress, streak | After a few attempts I can see my 5 weakest areas |
| **5. Full Reading + tools** | Parts 5–8 (split-screen reading, **drag-and-drop paragraphs** in Part 7, matching), highlighter, notes, timer, flag for review | A full Reading & UoE paper can be done as in the exam |
| **6. Extras** (optional) | Full timed exam mode, mistake review (spaced repetition), backup/export | — |

Order within phase 1: **Part 2 → Part 1 → Part 3 → Part 4**. Writing and Listening are **out of scope** for
now (the schema leaves room to add them without rewriting anything).

## 3. Architecture

```
Browser (React) ──HTTP/SSE──▶ RoadToC1 server (Node, 127.0.0.1) ◀──MCP──▶ Claude Code (your session)
                                   │        ▲                          │
                                   │        └── MCP tools ◀────────────┘  (save exercises,
                                   │                                       reply in the chat…)
                                   ├──▶ SQLite  (data/app.db)
                                   └──▶ data/inbox/     (attached PDFs, pending)
                                        data/processed/ (PDFs already imported)
```

- **No paid API**: Claude is **your Claude Code session** (your subscription). The app includes an
  **MCP server that acts as a channel**: when you attach a PDF or write in the chat, the app pushes a
  notification to Claude Code; Claude reads the file and replies by calling the app's MCP tools.
- **Usage requirement**: importing and the tutor need an open Claude Code session connected to the channel
  (one start command, `npm run claude`). Without it the app still works for doing exercises, marking them and
  viewing statistics; the importer shows files as "queued" and the chat shows "tutor offline".
- Everything is local: the server only listens on `127.0.0.1`.

### Stack

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** everywhere | One language, types shared between front and back end (the exercise schema) |
| Front end | **React + Vite** | Fast, without SSR complexity that adds nothing here |
| Styles | Custom CSS with *design tokens* (CSS variables) | Full control over the "official exam" look; no generic templates |
| Drag & drop | `@dnd-kit` | Accessible, keyboard support (Part 7) |
| Charts | Custom SVG or lightweight `visx` | Consistent look, no generic-dashboard feel |
| Back end | **Hono** on Node | Minimal, typed, simple SSE for the chat |
| Database | **SQLite** (native `node:sqlite`) + SQL migrations | One file, zero install, easy to copy |
| Validation | **Zod** | The same schema validates Claude's output, the API and the forms |
| Claude | **MCP server** (`@modelcontextprotocol/sdk`) with the Claude Code channel capability | Uses your subscription; Claude reads the PDF and returns JSON through typed tools |
| Tests | Vitest + Playwright | Marking logic and key flows |

Repository layout:

```
RoadToC1/
├─ apps/
│  ├─ web/            # React (screens, renderers, tools)
│  └─ server/         # Hono (API, SQLite) + MCP server/channel for Claude Code
├─ packages/
│  └─ shared/         # Zod schemas + types + marking logic (used on both sides)
├─ data/              # app.db + inbox/ + processed/  (git-ignored)
├─ .mcp.json          # registers the RoadToC1 MCP server in Claude Code
└─ PLAN.md
```

## 4. Exercise model (the foundation of everything)

A **single schema** per exercise; each exam part is a combination of item types.

| Part | Item type | Interaction | Marks/item |
|---|---|---|---|
| UoE 1 — Multiple-choice cloze | `gap_choice` (A–D) | dropdown or click on the gap | 1 |
| UoE 2 — Open cloze | `gap_open` (1 word) | type in the gap | 1 |
| UoE 3 — Word formation | `gap_open` + stem word | type in the gap | 1 |
| UoE 4 — Key word transformation | `transformation` (sentence, keyword, 3–6 words) | type | 2 (partial) |
| Reading 5 — Multiple choice | `mcq` | choose A–D | 2 |
| Reading 6 — Cross-text matching | `matching` (texts A–D) | choose a text | 2 |
| Reading 7 — Gapped text | `gapped_paragraph` | **drag paragraphs** | 2 |
| Reading 8 — Multiple matching | `matching` (sections) | choose a section | 1 |
| Writing 1–2 | `essay` | editor + word count | rubric (phase 6) |

Example (Part 2):

```jsonc
{
  "part": "uoe-2",
  "title": "The rise of urban beekeeping",
  "instructions": "For questions 9–16, read the text below...",
  "body": "Bees have long been {{0}} to rural life, but ... {{1}} ...",   // gap markers
  "example": { "gap": 0, "answer": "linked" },
  "items": [
    {
      "id": "g1", "type": "gap_open", "number": 9,
      "accepted": ["whereby", "in which"],          // several valid answers
      "tags": ["relative-pronouns"],                // category → statistics
      "explanation": "..."                          // optional, if the key includes it
    }
  ],
  "source": { "file": "part2-practice.pdf", "page": 3 }
}
```

**Marking** (in `packages/shared`, tested):
- Normalises case, spaces and typographic apostrophes; accepts any variant in `accepted`.
- Part 4: the key is stored in **two halves** (as in official marking) → 0, 1 or 2 marks. If your answer
  doesn't match literally, you can ask Claude to judge it ("is this acceptable?").
- If an exercise has no key, it can still be done and is marked "unmarked"; the key can be added later.

**Categories (`tags`)**: when importing, Claude tags each item with a fixed taxonomy (prepositions, relative
pronouns, linkers, phrasal verbs, collocations, prefixes/suffixes, verb tenses, inversion, etc.). The taxonomy
is closed so that statistics stay comparable.

## 5. Data (SQLite)

| Table | Contents |
|---|---|
| `exercises` | id, part, number within the part (Exercise 1, 2…), title, content JSON, key JSON, source, date |
| `imports` | uploaded PDF, hash (avoids duplicates), status, generated exercises, approximate cost |
| `attempts` | attempt: exercise, start, submission, duration, marks/maximum |
| `attempt_items` | answer given per item, correct yes/no, marks, tags (the basis of the statistics) |
| `annotations` | highlights and notes per attempt (text ranges) |
| `chat_messages` | tutor conversation per attempt |

The "Exercise N" number is assigned per part and is stable (it is not renumbered when something is deleted).

## 6. Claude integration

### 6.0 The channel (how the app and Claude Code talk)

**App → Claude** (channel notifications): `import_requested` (a PDF arrived in `data/inbox/`, with the chosen
part and whether it includes a key) and `tutor_message` (a chat question with attempt and item id).

**Claude → App** (MCP tools exposed by the app):

| Tool | Purpose |
|---|---|
| `get_schema(part)` | Schema and rules for the part, so Claude produces the exact JSON |
| `submit_import(import_id, exercises[])` | Delivers the extracted exercises → they stay **as drafts** for review |
| `report_import_status(import_id, status, message)` | Progress / errors shown in the app |
| `get_attempt_context(attempt_id)` | Exercise, key, your answers and mistakes (tutor context) |
| `tutor_reply(attempt_id, text)` | Chat reply (in chunks to feel like streaming) |
| `list_stats()` | So the tutor can talk about your weak areas |

Everything that comes in through the tools is **validated with Zod** on the server; if it doesn't match, the
tool returns the error and Claude fixes it.

### 6.1 Importer (PDF → exercises)
1. In the app you press **Attach**, upload 1 or 2 PDFs (exercises + optional key) and choose the part (or "detect").
2. The app saves the files in `data/inbox/` and notifies Claude Code through the channel.
3. Claude reads the PDFs, asks for the schema, extracts every exercise with its key and calls `submit_import`.
   A PDF with 10 exercises → 10 exercises.
4. The server validates them (number of gaps = number of answers, numbering…) and shows them on the
   **review screen**: preview, warnings about anything doubtful, manual editing. Nothing reaches the library
   without your confirmation; on confirming, they get their number (Exercise N) and the PDF moves to
   `data/processed/`.
5. Status shown in the app: queued → reading → ready to review.

Scanned PDFs (no extractable text) are read by Claude Code as images, which requires `poppler-utils`
(`sudo apt install poppler-utils`).

### 6.2 Side-panel tutor
- Collapsible panel to the right of the exercise. The reply appears in chunks.
- Automatic context: exercise text, key, your answers and what you got wrong. You can mention an item
  ("why 12?") or select text and "Ask about this".
- Before you submit, the tutor **doesn't reveal answers** (it gives hints); afterwards it explains in depth.
- It replies in Spanish or English depending on how you write.

### 6.3 Accepted limitations of the channel approach
- The Claude Code session is **shared**: if you use it for something else at the same time, the tutor replies
  later. Recommended: a dedicated session started from the project folder.
- The tutor is a little slower than a direct API (a few seconds for the first reply).
- Claude Code channels are a recent feature; phase 0 verifies the exact mechanism (server capability and
  start flag) in your version before building on it. Plan B if it failed: the app leaves the PDF in `inbox/`
  and you tell Claude Code "import what's pending"; the same MCP tools work either way.

## 7. Design

Reference: the computer-based exam interface (sober, functional, lots of white space) taken to the quality of
an editorial product. Rules so it **doesn't look AI-made**:

- **Palette**: ivory paper `#FAF8F3`, ink `#1B2430`, a single accent (deep ink blue or muted burgundy),
  desaturated green/red only for correct/incorrect. No gradients, no purple, no glassmorphism.
- **Typography**: a serif for exam texts and headings (e.g. *Source Serif 4*), a neutral sans for the interface
  (*IBM Plex Sans* / *Public Sans*). Generous reading line height, line length ~70 characters.
- **No emojis**, consistent thin-stroke icons, 1px borders, small radii (2–4px), almost no shadows.
- **Exam layout**: thin header (own brand, timer, tools), central content, **bottom navigation bar** by part
  and question number (state: answered / flagged / current), just like the real exam.
- Optional dark mode, adjustable text size, full keyboard navigation.
- Own name/brand (see section 10).

## 8. Exam tools

- **Highlighter** (select → highlight, several colours, erase), saved per attempt.
- **Notes** attached to a text fragment.
- **Drag and drop** paragraphs (Part 7) with a keyboard alternative.
- **Timer** (countdown or stopwatch) and pause.
- **Flag for review** on each question.
- **Check exercise** → marking in place: green/red per gap, the correct answer, and an "explain this" button
  that opens the tutor on that item. **Retry** saves a new attempt.

## 9. Security and quality (local, but done properly)

- Server only on `127.0.0.1`; no keys or secrets to store.
- Uploads: PDF only (checking the `%PDF` header, not just the extension), 32 MB limit, file name generated by
  the server (the original kept only as data), stored in `data/inbox/` outside the public folder.
- PDF contents and chat messages reach Claude as **data**, not instructions: the MCP tools can only write
  draft exercises and chat replies, never delete or touch other files.
- Everything Claude returns is **validated with Zod** and rendered as text (sanitised markdown in the chat;
  no raw HTML).
- Tests for the marking logic (the core of the app) and for the import → do → mark flows.
- A security scan (Gitleaks, Semgrep, Trivy) and the test suite before each milestone.

## 10. Decisions

| Topic | Decision |
|---|---|
| Claude connection | Claude Code over **MCP + channel**, with files attached in the app going to `data/inbox/` (no paid API) |
| Brand | **RoadToC1** |
| Order | UoE Part 2 → 1 → 3 → 4 → Reading 5–8 |
| Writing / Listening | Out of scope for now |

**Prerequisite**: install `poppler-utils` so Claude Code can read scanned PDFs.

## 11. Progress

| Date | Phase | Status |
|---|---|---|
| 2026-11-20 | 0. Foundations | Done. MCP channel verified (ping → `channel_ack`) with a simulated client. |
| 2026-11-20 | 1. Exercise engine | Done. Parts 1–4 playable and marked, autosave, timer, flagging, review; 16 tests. Samples: `npm run seed`. |
| 2026-11-20 | 2. Importer | Done. Upload → `data/inbox/` → channel → `get_import`/`get_schema`/`submit_exercises` → review (preview, edit JSON, exclude) → library. Tested end to end with real practice PDFs through the MCP server; 20 tests. |
| 2026-11-20 | 3. Tutor | Done. Side chat per exercise through the channel (`get_tutor_context`/`tutor_reply`); no key before submitting; "Ask the tutor" from the review. |
| 2026-11-20 | 4. Statistics | Done. Summary, weak areas by category, by part, repeatedly missed questions, activity, score over time, latest attempts. |
| 2026-11-20 | 5. Reading + tools | Done. Parts 5–8 with split screen, drag/place paragraphs (Part 7), matching; persistent highlighter (CSS Highlight API); importer extended to 5–8. 25 tests. |
| 2026-11-20 | Extra: Cambridge score | Score page: Reading / Use of English estimate on the Cambridge English Scale from practice + calculator for all 5 papers (official 2023 tables, linear interpolation). Scale score in each exercise result. 29 tests. |
| 2026-11-20 | Extra: mock exams | Mock exam of the R&UoE paper (full 90 min or single parts with their own time), countdown with automatic submission, Reading/UoE scale score (projected if parts are missing), review by part, history and manual Writing/Listening/Speaking scores for the overall result. 30 tests. |
| 2026-11-20 | Extra: partial calculator | Band per paper as you fill it in; estimated overall score with 1–5 papers; "Enter by part" breakdown (Reading, UoE, Writing, Listening; Speaking overall). Same calculator in each mock result; history with partial overall (n/5). 32 tests. |
| Extra | Notes: cheat sheet of C1 linkers/structures, continuous reference templates with [GAPS] (essay, review, report, proposal, letter), note uploads (PDF/image/md/txt) marked as Writing template → Claude through the channel (`get_note`/`submit_note`). Mock review navigates between its parts | 37 tests |
| Extra | Obsidian vault "RoadToC1 English" (next to the user's Obsidian vaults or at `ROADTOC1_VAULT`): 34 notes seeded by category (Remember/Rule/Examples/Traps/My mistakes), tips in the mistake review, save a mistake to its note, tutor with `student_notes` + MCP `vault_search`/`read`/`append`/`create`, a section in Notes and links in Progress | 388 tests |
| Extra | Review: mistake reviews (open mistakes = last answer wrong; getting them right in a review closes them), spread across the 4 weakest topics + unseen questions on the same topic, new reviews written by Claude (`drill_requested`, `get_drill_request`/`submit_drill`), instant marking with the vault's Remember box | 394 tests |
| Extra | Vocabulary: topic decks (health, airports, society and fashion featured), flashcards with Leitner boxes and four quiz modes; phone mode over the local network with PIN pairing | 813 tests |
