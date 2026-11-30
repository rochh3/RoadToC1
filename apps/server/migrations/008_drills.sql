-- Repasos: tandas de preguntas sueltas sacadas de tus fallos, de ejercicios del mismo tema o escritas por Claude.
CREATE TABLE drills (
  id           INTEGER PRIMARY KEY,
  kind         TEXT NOT NULL CHECK (kind IN ('mistakes', 'generated')),
  title        TEXT NOT NULL,
  tags         TEXT NOT NULL DEFAULT '[]',     -- JSON: categorías que trabaja
  items        TEXT NOT NULL DEFAULT '[]',     -- JSON: [{ origin, ...DrillItem }]
  status       TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'processing', 'failed')),
  message      TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at  TEXT
);

-- Cada respuesta del repaso (la primera es la que cuenta). Si la pregunta viene de un ejercicio, se guarda su
-- origen para saber si el fallo ya está superado.
CREATE TABLE drill_answers (
  drill_id     INTEGER NOT NULL REFERENCES drills(id) ON DELETE CASCADE,
  idx          INTEGER NOT NULL,
  given        TEXT NOT NULL,
  correct      INTEGER NOT NULL,
  points       INTEGER NOT NULL,
  max_points   INTEGER NOT NULL,
  tags         TEXT NOT NULL DEFAULT '[]',
  source_ex    INTEGER,
  source_num   INTEGER,
  answered_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (drill_id, idx)
);
CREATE INDEX drill_answers_source ON drill_answers(source_ex, source_num, answered_at);
