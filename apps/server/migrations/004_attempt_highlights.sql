-- Subrayados del alumno en un intento: [{b: bloque, s: inicio, e: fin}].
ALTER TABLE attempts ADD COLUMN highlights TEXT NOT NULL DEFAULT '[]';
