-- Actualización NO DESTRUCTIVA e idempotente para BD existentes (Neon dev / local)
-- Hace opcional Player.Place_placeKey (SPEC-031). Nunca ejecutar drop.sql sobre Neon dev.
ALTER TABLE player
  ALTER COLUMN place_placekey DROP NOT NULL;
