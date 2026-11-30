-- Progreso del vocabulario: una fila por palabra que has visto (tarjetas o ejercicios). Las palabras viven en el
-- código (`packages/shared/src/vocab/`); aquí solo se guarda su id.
CREATE TABLE vocab_progress (
  word_id    TEXT PRIMARY KEY,
  box        INTEGER NOT NULL DEFAULT 0 CHECK (box BETWEEN 0 AND 3),  -- caja de Leitner: 0 aprendiendo … 3 dominada
  seen       INTEGER NOT NULL DEFAULT 0,
  correct    INTEGER NOT NULL DEFAULT 0,
  wrong      INTEGER NOT NULL DEFAULT 0,
  last_seen  TEXT NOT NULL DEFAULT (datetime('now'))
);
