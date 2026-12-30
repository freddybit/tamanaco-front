# ADR-0010: Propuestas de Resultado con JSONB, Índice Único Parcial y Supremacía del Administrador

- **Fecha**: 2026-12-29
- **Estado**: `Aceptado`
- **Contexto / Spec**: `docs/specs/SPEC-040-match-result-self-reporting/`

## Contexto
`SPEC-040` permite que los jugadores (`PLAYER`) propongan resultados (`COMPLETED`, `WALKOVER`, `RETIRED`) sobre sus propios partidos de Singles y Dobles, exigiendo confirmación del rival antes de oficializar el marcador o escalando discrepancias a una disputa para `ADMIN`/`STAFF`.

El motor actual (`MatchesService.recordResult()` + `ProgressionService.propagateOutcome()`) asume que cualquier fila en `Set` y `RecordStatusMatch` con estado terminal representa un resultado **oficial** que alimenta tablas de posiciones, estadísticas, exportaciones PDF y propagación de llaves. Además, el administrador debe conservar en todo momento la máxima autoridad para registrar o corregir cualquier partido.

## Opciones Consideradas
1. **Opción A — Guardar borradores directamente en `Match`/`Set` con una bandera `isConfirmed`**:
   - *Desventajas*: contamina todas las consultas de `StandingsService`, `TournamentWorkspace`, `TournamentsPdfExportService`, historial del jugador y `ProgressionService` (alto riesgo de filtrar resultados no confirmados en tablas o llaves); además impide conservar fácilmente ambas versiones (proponente vs. contramarcador del rival) en una disputa.
2. **Opción B — Tabla dedicada `MatchResultProposal` con parciales en `JSONB` + índice único parcial + `recordResultWithManager()` (elegida)**:
   - *Ventajas*: aislamiento total entre propuestas provisionales y resultados oficiales (`Match`/`Set` intactos hasta confirmación o resolución admin); soporta nativamente versión A (`proposedSets`) y versión B opcional (`counterSets`) sin tablas auxiliares adicionales; garantiza como máximo una propuesta activa por partido en PostgreSQL; mantiene `verify-schema-sync.js` simple y estricto (1 sola tabla nueva).

## Decisión
Adoptar la **Opción B**:
1. Crear la tabla `MatchResultProposal` almacenando los parciales propuestos (`proposedSets JSONB`) y el contramarcador opcional (`counterSets JSONB`) validados siempre por `class-validator` y `MatchesService.determineWinnerFromSets()`.
2. Garantizar a nivel de motor PostgreSQL **máximo una propuesta activa** (`PENDING_CONFIRMATION` o `DISPUTED`) por partido mediante el índice único parcial:
   ```sql
   CREATE UNIQUE INDEX MatchResultProposal_ActiveMatch_UQ
       ON MatchResultProposal (Match_matchKey)
       WHERE status IN ('PENDING_CONFIRMATION', 'DISPUTED');
   ```
3. Persistir `proposerSlot SMALLINT NOT NULL CHECK (proposerSlot IN (1, 2))` para resolver de manera determinista la autorización tanto en Singles como en Dobles: cualquier jugador cuyo slot coincida con `proposerSlot` (proponente o su compañero) queda bloqueado para confirmar o rechazar (`403 Forbidden`); cualquier 1 integrante del slot opuesto puede confirmar o disputar.
4. Extraer `MatchesService.recordResultWithManager(manager, tourKey, matchKey, dto)` para ejecutar en una **única transacción** con bloqueo `pessimistic_write` sobre `Match`:
   - Confirmación por rival (`PENDING_CONFIRMATION → CONFIRMED` + oficialización + `ProgressionService`).
   - Resolución administrativa de disputa (`DISPUTED → RESOLVED_BY_ADMIN` + oficialización + `ProgressionService`).
   - Sobrescritura directa por `ADMIN`/`STAFF` (oficialización inmediata + cierre automático de cualquier propuesta activa a `RESOLVED_BY_ADMIN`).

## Consecuencias
- **Positivas**:
  - Cero contaminación de tablas, estadísticas, historial o PDFs con marcadores sin confirmar.
  - Garantía fuerte contra condiciones de carrera (propuestas duplicadas, doble confirmación simultánea o cruce entre confirmación de jugador y edición del admin) gracias a `pessimistic_write` + índice único parcial.
  - Comparativa nativa lado a lado (Versión A vs. Versión B) en la bandeja de disputas.
  - Reutilización directa del motor oficial de validación y propagación (`MatchesService` / `ProgressionService`).
- **Negativas / Trade-offs**:
  - Los parciales dentro de `JSONB` no tienen FK por set (mitigado porque siempre se validan al escribir y solo se copian a la tabla normalizada `Set` al oficializarse).
  - Requiere aplicar `sql/apply-match-proposals-update.sql` de forma aditiva en Neon antes de desplegar `api-tamanaco`.
- **Acciones requeridas**:
  - Actualizar `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `sql/insert-rbac.sql` y crear `sql/apply-match-proposals-update.sql`.
  - Reflejar `MatchResultProposal` en `api-tamanaco/src/tournaments/entities/match-result-proposal.entity.ts` y validar con `verify-schema-sync.js`.
