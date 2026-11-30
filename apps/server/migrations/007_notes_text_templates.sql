-- Las plantillas de Writing pasan a ser texto modelo con [HUECOS]: sin estructura interactiva ni borradores.
DROP TABLE writing_drafts;
ALTER TABLE notes DROP COLUMN structure;
