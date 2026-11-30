<div align="center">

# 🎓 RoadToC1

**Your local practice platform for the C1 Advanced exam, with an AI tutor that knows your mistakes.**

Practise *Reading and Use of English* in an interface modelled on the real exam, see exactly where you lose
marks, estimate your score on the Cambridge English Scale and build your vocabulary, all on your own computer.

![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-E36002?style=for-the-badge&logo=hono&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![MCP](https://img.shields.io/badge/MCP-Claude_Code-D97757?style=for-the-badge&logo=anthropic&logoColor=white)

![Tests](https://img.shields.io/badge/tests-813_passing-2ea44f?style=flat-square)
![License](https://img.shields.io/badge/license-AGPL--3.0-blue?style=flat-square)
![Node](https://img.shields.io/badge/node-%E2%89%A524-339933?style=flat-square&logo=node.js&logoColor=white)

<img src="docs/screenshots/home.png" alt="RoadToC1 home screen" width="900">

</div>

---

## ✨ What it is

I built RoadToC1 to prepare for the C1 Advanced with something better than PDFs and answer keys: an app that
**looks like the real exam**, **marks your answers instantly**, **remembers every mistake** and tells you **what
to review next**.

- 📄 **Import your own practice PDFs.** Claude reads them and turns them into interactive exercises.
- 🧑‍🏫 **An AI tutor for every exercise.** Ask why an answer is right. It never gives away the key before you submit.
- 📊 **Stats by grammar and vocabulary area** show exactly where you lose marks.
- 🔒 **100% local.** Your data stays on your machine (SQLite) and you don't need an API key.

## 📸 A quick look

<table>
  <tr>
    <td width="50%">
      <h3>📖 Exam-style interface</h3>
      Split screen for Reading, gap fills for Use of English, a timer, a highlighter, question flags and
      adjustable text size. Covers Parts 1–8.
    </td>
    <td width="50%"><img src="docs/screenshots/reading.png" alt="Reading Part 5 exercise"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/progress.png" alt="Progress page"></td>
    <td>
      <h3>📊 Where you lose marks</h3>
      Accuracy by area (collocations, passive voice, linkers…), weakest first, with your own notes next to
      each one. It also shows practice time, your streak and your score history.
    </td>
  </tr>
  <tr>
    <td>
      <h3>🎯 Your Cambridge scale score</h3>
      A 142–210 estimate based on your practice, with the B2 / C / B / A bands, plus a calculator for all
      five papers of the exam.
    </td>
    <td><img src="docs/screenshots/score.png" alt="Cambridge English Scale estimate"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/vocab.png" alt="Topic vocabulary"></td>
    <td>
      <h3>🗂️ C1 vocabulary by topic</h3>
      Almost 400 words and phrases, with extra focus on health, airports, society and fashion.
      Spaced-repetition flashcards and four quiz modes.
    </td>
  </tr>
  <tr>
    <td>
      <h3>📝 Notes and Obsidian</h3>
      Writing templates (essay, review, report, proposal, letter), a cheat sheet of linkers and one note per
      grammar topic, synced with your Obsidian vault. The tutor reads them too.
    </td>
    <td><img src="docs/screenshots/notes.png" alt="Notes and writing templates"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/dark.png" alt="Dark mode on Reading Part 7"></td>
    <td>
      <h3>🌙 Dark mode and mock exams</h3>
      Timed mocks of the full paper (90 min) or single parts, submitted automatically when time runs out.
      Review sessions focus on the mistakes you haven't fixed yet.
    </td>
  </tr>
</table>

<div align="center">
  <h3>📱 Works on your phone too</h3>
  <p><code>npm run phone</code> serves the app on your home network. Your phone pairs with a 6-digit PIN.</p>
  <img src="docs/screenshots/mobile.png" alt="Mobile view" width="280">
</div>

---

## 🚀 Getting started

### Requirements

| | |
|---|---|
| **Node.js** | 24 or later |
| **Claude Code** | Only needed to import PDFs and use the tutor. Everything else works without it |
| **poppler-utils** | Only for scanned PDFs: `sudo apt install poppler-utils` |

### 1. Install and run

```bash
git clone https://github.com/rochh3/RoadToC1.git
cd RoadToC1
npm install
npm run seed     # optional: one sample exercise per part
npm run dev      # → http://127.0.0.1:5173
```

### 2. Connect the AI tutor (optional)

In a second terminal, from the project folder:

```bash
npm run claude   # Claude Code with the RoadToC1 channel enabled
```

The first time, Claude Code asks you to approve the `roadtoc1` MCP server (defined in `.mcp.json`) and warns
you that the channel is a development one. Accept it, then check the connection under
**Import → Test connection**. 🟢

### 3. Use it on your phone (optional)

```bash
npm run phone    # builds the web app and serves it on your home network (port 5180)
```

On your phone, open the URL printed in the terminal and enter the PIN. On Windows with WSL, first open the
port by running `scripts/open-phone-port.ps1` as administrator. The rule only allows traffic from your local
network.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app and API locally (`:5173` / `:5174`) |
| `npm run seed` | Loads the sample exercises |
| `npm run claude` | Opens Claude Code connected to the app (importer and tutor) |
| `npm run phone` | Serves the app on your home network for phone use |
| `npm test` | Runs the 813 tests (Vitest) |
| `npm run typecheck` | Type-checks all three packages |

---

## 🏗️ How it works

```
┌──────────────┐   HTTP    ┌──────────────────┐  MCP (channel)  ┌──────────────┐
│  apps/web    │ ────────▶ │   apps/server    │ ◀─────────────▶ │ Claude Code  │
│  React 19    │           │  Hono + SQLite   │                 │ (your login) │
└──────────────┘           └──────────────────┘                 └──────────────┘
        │                           │
        └────── packages/shared ────┘   Zod schemas, marking, Cambridge scale, vocabulary
```

The AI integration **does not use the Anthropic API**. When you upload a PDF or ask the tutor a question, the
app notifies your own Claude Code session through a local MCP server. Claude replies with typed tools
(`submit_exercises`, `tutor_reply`…), and the server validates everything with Zod before saving it.

| Folder | Contents |
|---|---|
| `packages/shared` | Part catalogue, category taxonomy, exercise schema, marking and vocabulary |
| `apps/server` | Hono API, SQLite (`migrations/`), MCP server and channel (`src/mcp.ts`) |
| `apps/web` | React: design system (`src/styles/tokens.css`), pages and components |
| `data/` | Database plus imported and processed PDFs. Local only, never committed |

---

## ⚖️ Legal notice

- **Not affiliated.** RoadToC1 is an independent personal project. It is not affiliated with, sponsored by or
  endorsed by Cambridge University Press & Assessment. "C1 Advanced" and "Cambridge English" are trademarks of
  their respective owners and are mentioned only to describe the exam this app helps you practise for.
- **Content.** The sample exercises (`npm run seed`) and the vocabulary are original texts written for this app.
  The repository contains no official exam material. Anything a user imports (PDFs, exercises, database) stays
  in `data/`, outside git, and it is up to each user to make sure they have the right to use it.
- **Claude.** The integration uses your own Claude Code session through a local MCP server. It is meant for
  personal use, and each user needs their own account.

## 📄 License

[GNU AGPL-3.0](LICENSE). If you modify RoadToC1 and offer it as a network service, you must publish the source
code of your version under the same licence.
