-- Preguntas marcadas para revisar (barra inferior) y ejercicios de muestra (se pueden ocultar).
ALTER TABLE attempts ADD COLUMN flagged TEXT NOT NULL DEFAULT '[]';
ALTER TABLE exercises ADD COLUMN is_sample INTEGER NOT NULL DEFAULT 0;
