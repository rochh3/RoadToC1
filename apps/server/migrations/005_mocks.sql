-- Simulacros del paper Reading and Use of English: varias partes seguidas con un tiempo límite.
CREATE TABLE mocks (
  id            INTEGER PRIMARY KEY,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  submitted_at  TEXT,
  time_limit_s  INTEGER NOT NULL,
  duration_s    INTEGER,
  parts         TEXT NOT NULL,                 -- JSON: [{ part, exerciseId, attemptId }]
  reading_raw   REAL,                          -- sobre 50 (proyectado si faltan partes)
  uoe_raw       REAL,                          -- sobre 28
  reading_scale INTEGER,
  uoe_scale     INTEGER,
  -- Notas brutas que el usuario introduce a mano para simular el examen completo.
  writing_raw   REAL,
  listening_raw REAL,
  speaking_raw  REAL
);

ALTER TABLE attempts ADD COLUMN mock_id INTEGER REFERENCES mocks(id);
