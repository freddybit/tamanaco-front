# ADR-0009: Baja Lógica de Jugadores/Cuentas, Revocación Inmediata de JWT y Aislamiento del Portal del Jugador

- **Fecha**: 2026-12-29
- **Estado**: `Aceptado`
- **Contexto / Spec**: `docs/specs/SPEC-039-player-portal-core/`

## Contexto
En `sql/alter.sql`, la tabla `Player` mantiene restricciones `ON DELETE CASCADE` hacia `Account` (cargos y pagos), `Participation`, `PlayerMatch`, `PlayerDouble`, `Stats` y `Profile`. Si un jugador pudiese ejecutar un `DELETE` físico sobre su propia fila, destruiría el libro contable del club y los resultados históricos de torneos/dobles.

Adicionalmente, el Portal del Jugador requiere:
1. Revocar de inmediato la sesión activa y bloquear futuros logins cuando el jugador da de baja su perfil.
2. Exponer un directorio deportivo público y vistas de torneos (propios y de terceros) **sin** filtrar jamás información financiera, datos de contacto privados ni cuentas/roles RBAC.
3. Separar la experiencia de navegación del jugador respecto al backoffice administrativo, reutilizando el mismo sistema de diseño CSS puro (`src/styles.css`).

## Opciones Consideradas
1. **Opción A — Borrado físico condicional**: permitir `DELETE FROM Player` solo cuando no exista historial contable ni deportivo.
   - *Desventaja*: genera dos comportamientos distintos difíciles de explicar al usuario y no cubre el caso principal (jugadores activos que desean cerrar su cuenta preservando auditoría).
2. **Opción B — Baja lógica (`isActive` + `deletedAt`) + revocación en `JwtAuthGuard` + proyecciones API dedicadas + `PlayerLayout` separado**:
   - Columnas aditivas en `Player` y `Profile` (`isActive BOOLEAN NOT NULL DEFAULT TRUE`, `deletedAt TIMESTAMP NULL`) sin tocar FKs ni ejecutar `drop.sql`.
   - Validación en `AuthService.login()` y `AuthService.getActiveUserByProfileKey()` (ejecutado en cada request autenticado por `JwtAuthGuard`).
   - Endpoints y DTOs de proyección dedicada (`/players/directory`, `/tournaments/portal/**`) en lugar de reusar respuestas administrativas filtradas solo en Angular.
   - `PlayerLayout` + `PlayerSidebar` independientes de `BackofficeLayout`, compartiendo exclusivamente los tokens y clases `.ui-*` de `src/styles.css`.
   - *Ventaja*: cero pérdida de integridad histórica, revocación inmediata de JWT al dar de baja, compatibilidad 100% aditiva con Neon dev/prod y defensa real en servidor.

## Decisión
Se adopta la **Opción B**.

## Consecuencias
- **Positivas**:
  - Preserva íntegramente `Account`, `Charge`, `Payment`, `Participation`, `Double`, `Match`, `Set` y `Stats`.
  - Un JWT emitido antes de la baja deja de ser válido en el siguiente request sin esperar las `8h` de expiración.
  - Garantiza por construcción (a nivel de serializer/DTO en servidor) que el rol `PLAYER` nunca reciba correos, teléfonos, morosidad ni datos RBAC de terceros.
  - Cambios 100% aditivos sobre PostgreSQL existentes (Neon dev/prod).
- **Negativas / Trade-offs**:
  - `AuthRepository.findUnlinkedPlayers()`, el directorio público (`/players/directory`) y los listados operativos deben considerar el filtro `isActive = true`.
  - Cualquier futura reactivación de un jugador dado de baja requerirá una operación administrativa explícita (fuera de alcance en `SPEC-039`).
- **Acciones requeridas**:
  - Actualizar `sql/create.sql`, `sql/insert-rbac.sql` y crear el script aditivo idempotente `sql/apply-player-portal-update.sql`.
  - Actualizar entidades `Player` y `Profile`, `AuthService`, `PlayersController`/`Service`/`Repository`, `TournamentsController`/`Service`, `StorageService`, y crear `PlayerLayout`/`PlayerSidebar` + `features/player-portal/` en Angular.
