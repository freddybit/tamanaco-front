-- Script aditivo e idempotente para entornos existentes (Neon dev/prod) — SPEC-039
-- NO usa drop.sql ni altera datos existentes ni FKs.
-- Agrega soporte de baja lógica en Player/Profile e inserta los 4 permisos nuevos del Portal del Jugador.

ALTER TABLE player ADD COLUMN IF NOT EXISTS isactive BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE player ADD COLUMN IF NOT EXISTS deletedat TIMESTAMP;

ALTER TABLE profile ADD COLUMN IF NOT EXISTS isactive BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE profile ADD COLUMN IF NOT EXISTS deletedat TIMESTAMP;

CREATE INDEX IF NOT EXISTS Player_Active_IDX
    ON Player (firstLastname, firstName)
    WHERE isActive = TRUE;

INSERT INTO Permission (module, slug, description) VALUES
    ('players', 'players:update_self', 'Editar únicamente su propia ficha deportiva de jugador'),
    ('players', 'players:delete_self', 'Dar de baja lógica únicamente su propio perfil y acceso'),
    ('players', 'players:read_directory', 'Consultar el directorio deportivo público de jugadores activos'),
    ('tournaments', 'tournaments:read_portal', 'Explorar torneos y consultar detalles sanitizados en modo solo lectura')
ON CONFLICT (slug) DO NOTHING;

-- ADMIN: asegurar acceso a todos los permisos nuevos
INSERT INTO RolePermission (Permission_permissionKey, Role_roleKey)
SELECT p.permissionKey, r.roleKey
FROM Permission p
CROSS JOIN Role r
WHERE r.roleName = 'ADMIN'
ON CONFLICT (Permission_permissionKey, Role_roleKey) DO NOTHING;

-- PLAYER: asegurar los 8 permisos del Portal del Jugador (SPEC-039)
INSERT INTO RolePermission (Permission_permissionKey, Role_roleKey)
SELECT p.permissionKey, r.roleKey
FROM Permission p
JOIN Role r ON r.roleName = 'PLAYER'
WHERE p.slug IN (
    'players:read_self',
    'players:update_self',
    'players:delete_self',
    'players:read_directory',
    'payments:read_self',
    'tournaments:read_self',
    'tournaments:read_portal',
    'storage:upload'
)
ON CONFLICT (Permission_permissionKey, Role_roleKey) DO NOTHING;
