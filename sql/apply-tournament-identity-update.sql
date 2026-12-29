-- Actualización NO DESTRUCTIVA e idempotente para BD existentes (Neon dev / prod / local)
-- Agrega columnas de identidad visual (TEXT) y paleta de colores hex (VARCHAR(7)) a Tournament,
-- realiza backfill seguro para torneos existentes y amplía MediaObject_Purpose_Check (SPEC-034).
-- Nunca ejecutar drop.sql sobre Neon dev ni producción.

-- 1. Columnas de identidad visual y colores en Tournament
ALTER TABLE Tournament
    ADD COLUMN IF NOT EXISTS logo           TEXT       DEFAULT '/images/logos/tamanaco-logo.png' NOT NULL,
    ADD COLUMN IF NOT EXISTS banner         TEXT,
    ADD COLUMN IF NOT EXISTS sponsorImage   TEXT,
    ADD COLUMN IF NOT EXISTS primaryColor   VARCHAR(7) DEFAULT '#041162' NOT NULL,
    ADD COLUMN IF NOT EXISTS secondaryColor VARCHAR(7),
    ADD COLUMN IF NOT EXISTS tertiaryColor  VARCHAR(7);

-- 2. Backfill defensivo idempotente para filas existentes
UPDATE Tournament
SET logo = '/images/logos/tamanaco-logo.png'
WHERE logo IS NULL OR btrim(logo) = '';

UPDATE Tournament
SET primaryColor = '#041162'
WHERE primaryColor IS NULL OR primaryColor !~ '^#[0-9A-Fa-f]{6}$';

-- 3. Constraints CHECK de colores en Tournament y ampliación de MediaObject_Purpose_Check
DO $$
DECLARE
    current_purpose_def TEXT;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'tournament_primarycolor_check'
          AND conrelid = 'tournament'::regclass
    ) THEN
        ALTER TABLE Tournament
            ADD CONSTRAINT Tournament_PrimaryColor_Check
            CHECK (primaryColor ~ '^#[0-9A-Fa-f]{6}$');
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'tournament_secondarycolor_check'
          AND conrelid = 'tournament'::regclass
    ) THEN
        ALTER TABLE Tournament
            ADD CONSTRAINT Tournament_SecondaryColor_Check
            CHECK (secondaryColor IS NULL OR secondaryColor ~ '^#[0-9A-Fa-f]{6}$');
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'tournament_tertiarycolor_check'
          AND conrelid = 'tournament'::regclass
    ) THEN
        ALTER TABLE Tournament
            ADD CONSTRAINT Tournament_TertiaryColor_Check
            CHECK (tertiaryColor IS NULL OR tertiaryColor ~ '^#[0-9A-Fa-f]{6}$');
    END IF;

    IF to_regclass('public.mediaobject') IS NOT NULL THEN
        SELECT pg_get_constraintdef(c.oid)
        INTO current_purpose_def
        FROM pg_constraint c
        WHERE c.conname = 'mediaobject_purpose_check'
          AND c.conrelid = 'mediaobject'::regclass;

        IF current_purpose_def IS NULL
           OR current_purpose_def NOT LIKE '%tournament-logo%'
           OR current_purpose_def NOT LIKE '%tournament-banner%'
           OR current_purpose_def NOT LIKE '%tournament-sponsor%' THEN
            ALTER TABLE MediaObject DROP CONSTRAINT IF EXISTS MediaObject_Purpose_Check;
            ALTER TABLE MediaObject
                ADD CONSTRAINT MediaObject_Purpose_Check
                CHECK (purpose IN (
                    'player-photo',
                    'club-logo',
                    'tournament-cover',
                    'tournament-logo',
                    'tournament-banner',
                    'tournament-sponsor'
                ));
        END IF;
    END IF;
END $$;
