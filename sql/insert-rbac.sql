-- Semilla idempotente de Roles y Permisos RBAC (SPEC-013)
-- 3 roles iniciales: ADMIN, STAFF, PLAYER
-- 33 permisos por módulo (backoffice, accounts, players, payments, categories, tournaments, matches, storage)

INSERT INTO Role (roleName, roleDescription) VALUES
    ('ADMIN', 'Administrador general del Club Tamanaco con control total sobre todos los módulos y gestión de cuentas'),
    ('STAFF', 'Personal operativo / coordinador del club con gestión deportiva (jugadores, torneos y partidos) y solo lectura en pagos y categorías'),
    ('PLAYER', 'Jugador afiliado con acceso restringido a su propia información, sin acceso al backoffice')
ON CONFLICT (roleName) DO NOTHING;

INSERT INTO Permission (module, slug, description) VALUES
    -- Backoffice
    ('backoffice', 'backoffice:access', 'Acceso al panel administrativo del backoffice'),

    -- Cuentas / RBAC
    ('accounts', 'accounts:read', 'Consultar perfiles y roles del sistema'),
    ('accounts', 'accounts:manage', 'Crear perfiles, activar cuentas de jugadores y asignar roles'),

    -- Jugadores
    ('players', 'players:read', 'Consultar listado y detalle de jugadores'),
    ('players', 'players:create', 'Registrar nuevos jugadores'),
    ('players', 'players:update', 'Editar datos y relaciones de jugadores'),
    ('players', 'players:delete', 'Eliminar jugadores'),
    ('players', 'players:read_self', 'Consultar únicamente su propia ficha de jugador'),
    ('players', 'players:update_self', 'Editar únicamente su propia ficha deportiva de jugador'),
    ('players', 'players:delete_self', 'Dar de baja lógica únicamente su propio perfil y acceso'),
    ('players', 'players:read_directory', 'Consultar el directorio deportivo público de jugadores activos'),

    -- Pagos y Finanzas
    ('payments', 'payments:read', 'Consultar pagos, cuentas corrientes, cargos y productos'),
    ('payments', 'payments:create', 'Registrar pagos, cargos y productos'),
    ('payments', 'payments:update', 'Actualizar pagos, cargos y productos'),
    ('payments', 'payments:delete', 'Eliminar pagos, cargos y productos'),
    ('payments', 'payments:read_self', 'Consultar únicamente su propia cuenta corriente, cargos pendientes y completados'),

    -- Categorías y Rankings
    ('categories', 'categories:read', 'Consultar categorías de tenis y rankings'),
    ('categories', 'categories:create', 'Crear categorías de tenis y rankings'),
    ('categories', 'categories:update', 'Actualizar categorías de tenis y rankings'),
    ('categories', 'categories:delete', 'Eliminar categorías de tenis y rankings'),

    -- Torneos
    ('tournaments', 'tournaments:read', 'Consultar torneos, fases e inscripciones'),
    ('tournaments', 'tournaments:create', 'Crear torneos, fases e inscripciones'),
    ('tournaments', 'tournaments:update', 'Actualizar torneos, fases e inscripciones'),
    ('tournaments', 'tournaments:delete', 'Eliminar torneos, fases e inscripciones'),
    ('tournaments', 'tournaments:read_self', 'Consultar únicamente sus propios torneos, grupos y llaves'),
    ('tournaments', 'tournaments:read_portal', 'Explorar torneos y consultar detalles sanitizados en modo solo lectura'),

    -- Partidos y Canchas
    ('matches', 'matches:read', 'Consultar partidos, sets, estadísticas y canchas'),
    ('matches', 'matches:create', 'Crear partidos, sets y asignaciones de cancha'),
    ('matches', 'matches:update', 'Actualizar resultados, estados de partido y sets'),
    ('matches', 'matches:delete', 'Eliminar partidos y registros asociados'),
    ('matches', 'matches:report_self', 'Proponer, confirmar o disputar resultados únicamente en partidos propios'),

    -- Almacenamiento de Objetos (NOS / SPEC-033)
    ('storage', 'storage:upload', 'Solicitar URLs prefirmadas de subida hacia el almacenamiento de objetos'),
    ('storage', 'storage:cleanup', 'Ejecutar limpieza administrativa de objetos huérfanos o pendientes de borrado')
ON CONFLICT (slug) DO NOTHING;

-- ADMIN: todos los permisos (33)
INSERT INTO RolePermission (Permission_permissionKey, Role_roleKey)
SELECT p.permissionKey, r.roleKey
FROM Permission p
CROSS JOIN Role r
WHERE r.roleName = 'ADMIN'
ON CONFLICT (Permission_permissionKey, Role_roleKey) DO NOTHING;

-- STAFF: acceso backoffice + CRUD players/tournaments/matches + lectura payments/categories + storage:upload (16)
INSERT INTO RolePermission (Permission_permissionKey, Role_roleKey)
SELECT p.permissionKey, r.roleKey
FROM Permission p
JOIN Role r ON r.roleName = 'STAFF'
WHERE p.slug IN (
    'backoffice:access',
    'players:read',
    'players:create',
    'players:update',
    'players:delete',
    'tournaments:read',
    'tournaments:create',
    'tournaments:update',
    'tournaments:delete',
    'matches:read',
    'matches:create',
    'matches:update',
    'matches:delete',
    'payments:read',
    'categories:read',
    'storage:upload'
)
ON CONFLICT (Permission_permissionKey, Role_roleKey) DO NOTHING;

-- PLAYER: portal del jugador (9) — autoservicio propio, directorio público, torneos solo lectura, autorregistro y foto propia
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
    'matches:report_self',
    'storage:upload'
)
ON CONFLICT (Permission_permissionKey, Role_roleKey) DO NOTHING;
