-- Cuántos ejercicios pasaron a la biblioteca al confirmar una importación.
ALTER TABLE imports ADD COLUMN created INTEGER NOT NULL DEFAULT 0;
