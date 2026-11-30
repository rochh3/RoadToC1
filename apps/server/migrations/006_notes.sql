-- Apuntes: notas libres y plantillas de Writing (interactivas si tienen `structure`).
CREATE TABLE notes (
  id           INTEGER PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('writing-template', 'note')),
  genre        TEXT,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL DEFAULT '',        -- Markdown
  structure    TEXT,                            -- JSON WritingTemplate (plantilla rellenable)
  builtin_key  TEXT UNIQUE,                     -- las que trae la app (solo lectura)
  status       TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'processing', 'failed')),
  message      TEXT,
  file         TEXT,                            -- fichero subido (en data/notes/), si lo hay
  original     TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Lo que el alumno rellena en una plantilla (puede tener varios borradores, uno por tema).
CREATE TABLE writing_drafts (
  id          INTEGER PRIMARY KEY,
  note_id     INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  data        TEXT NOT NULL,                    -- JSON DraftValues
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX writing_drafts_note ON writing_drafts(note_id, updated_at);
