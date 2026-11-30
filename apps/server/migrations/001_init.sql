-- Esquema inicial de RoadToC1.

CREATE TABLE imports (
  id          TEXT PRIMARY KEY,                -- uuid
  status      TEXT NOT NULL CHECK (status IN ('queued','processing','review','done','failed','cancelled')),
  part        TEXT,                            -- NULL = detectar automáticamente
  files       TEXT NOT NULL,                   -- JSON: [{ stored, original, role: 'exercises'|'key', sha256, bytes }]
  draft       TEXT,                            -- JSON: ejercicios entregados por Claude, pendientes de revisión
  message     TEXT,                            -- último estado/error legible
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE exercises (
  id          INTEGER PRIMARY KEY,
  part        TEXT NOT NULL,
  number      INTEGER NOT NULL,                -- "Exercise N" dentro de la parte; estable, no se renumera
  title       TEXT NOT NULL,
  content     TEXT NOT NULL,                   -- JSON validado con ExerciseContent
  has_key     INTEGER NOT NULL DEFAULT 0,
  import_id   TEXT REFERENCES imports(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  archived_at TEXT,
  UNIQUE (part, number)
);

CREATE TABLE attempts (
  id           INTEGER PRIMARY KEY,
  exercise_id  INTEGER NOT NULL REFERENCES exercises(id),
  started_at   TEXT NOT NULL DEFAULT (datetime('now')),
  submitted_at TEXT,
  duration_s   INTEGER,
  responses    TEXT NOT NULL DEFAULT '{}',      -- JSON Responses (se va guardando mientras escribes)
  points       INTEGER,
  max_points   INTEGER,
  graded       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX attempts_exercise ON attempts(exercise_id);

-- Una fila por pregunta corregida: base de las estadísticas.
CREATE TABLE attempt_items (
  attempt_id  INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  number      INTEGER NOT NULL,
  given       TEXT NOT NULL,
  correct     INTEGER NOT NULL,
  points      INTEGER NOT NULL,
  max_points  INTEGER NOT NULL,
  tags        TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (attempt_id, number)
);

CREATE TABLE annotations (
  id          INTEGER PRIMARY KEY,
  attempt_id  INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('highlight','note')),
  anchor      TEXT NOT NULL,                   -- JSON: bloque + rango de caracteres
  color       TEXT,
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE chat_messages (
  id           INTEGER PRIMARY KEY,
  exercise_id  INTEGER NOT NULL REFERENCES exercises(id),
  attempt_id   INTEGER REFERENCES attempts(id),
  role         TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content      TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'done' CHECK (status IN ('pending','streaming','done','error')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX chat_exercise ON chat_messages(exercise_id);

-- Cola app → Claude Code. El servidor MCP (lanzado por Claude Code) la vacía y empuja cada evento al canal.
CREATE TABLE channel_events (
  id            INTEGER PRIMARY KEY,
  kind          TEXT NOT NULL,                 -- ping | import_requested | tutor_message
  payload       TEXT NOT NULL,                 -- JSON
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  delivered_at  TEXT,
  acked_at      TEXT
);

-- Latido del servidor MCP: si es reciente, hay una sesión de Claude Code con el canal.
CREATE TABLE channel_heartbeat (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  last_seen  TEXT NOT NULL,
  pid        INTEGER
);
