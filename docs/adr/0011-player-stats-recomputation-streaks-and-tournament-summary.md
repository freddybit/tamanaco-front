# ADR-0011: Recálculo Idempotente de Estadísticas Generales, Rachas sin DDL y Resumen Automático de Torneo

- **Fecha**: 2026-12-29
- **Estado**: `Aceptado`
- **Contexto / Spec**: `docs/specs/SPEC-041-player-flyers-streaks-stats-summary/`

## Contexto
Durante la auditoría de `SPEC-041` se detectó que la tabla `Stats` únicamente se inicializa con ceros en `PlayersService.create()` y ningún flujo de partidos o torneos (`MatchesService`, `MatchProposalsService`, `StageEngineService`, `StagesService`, `TournamentsService`) la actualiza. Además, se requiere:
1. Exponer **racha actual (`currentWinStreak`)** y **mejor racha histórica (`bestWinStreak`)** combinando Singles y Dobles (excluyendo `BYE`, contando `WALKOVER`/`RETIRED`).
2. Permitir a `PLAYER` descargar **flyers propios PNG `9:16` (`1080×1920`)** sin campos editables de fecha/cancha.
3. Generar una tarjeta visual descargable PNG `9:16` de **Resumen Automático del Torneo** para `ADMIN`/`STAFF` (campeón, finalista, partido más cerrado y total de partidos jugados).
4. Mantener **cero riesgo DDL en producción** y respetar el presupuesto **`anyComponentStyle: 4.00 kB`** en `front-tamanaco/` (donde `details-player.css` ya mide `4031 B` y `tournament-workspace.css` `3920 B`).

## Opciones Consideradas
1. **Opción A — Deltas incrementales (`+= 1` / `-= 1`) en `Stats` + nuevas columnas de racha en DDL**:
   - *Ventajas*: escrituras puntuales rápidas sobre la fila de `Stats`.
   - *Desventajas*: altamente frágil ante edición de marcadores, reversión de partidos (`COMPLETED → PENDING/CANCELLED`), reemplazo/intercambio en grupos y borrado en cascada de fases o torneos; calcular `bestWinStreak` tras revertir un partido intermedio exige igualmente releer el historial; además obligaría a migraciones DDL (`ALTER TABLE`) en Neon dev/prod.
2. **Opción B — Recálculo idempotente por `playerKey` en `PlayerStatsSyncService` + cálculo en lectura de rachas + 0 cambios DDL**:
   - *Ventajas*: inmune a desincronizaciones ante cualquier mutación (alta, edición, confirmación de propuesta, disputa, reversión, reemplazo o borrado en cascada); retroactividad inmediata sobre datos históricos existentes al leer perfiles/directorio/historial incluso antes de ejecutar el backfill DML opcional `sql/backfill-player-stats.sql`; **cero cambios DDL** (`41` tablas, `61` FKs y `33` permisos RBAC intactos); 1 sola consulta batch sin N+1.
   - *Desventajas*: cada mutación de partido/torneo realiza una lectura agregada de los partidos de los `playerKeys` afectados (volumen acotado por jugador/torneo en un club).

## Decisión
Se adopta la **Opción B** en los 4 ejes arquitectónicos:

1. **Recálculo idempotente de `Stats` vía `PlayerStatsSyncService`** (`api-tamanaco/src/shared/services/player-stats-sync.service.ts`, exportado por `SharedModule`):
   - Recalcula en **1 consulta batch** (sin N+1) los totales unificados (Singles + Dobles, excluyendo `BYE`, incluyendo `COMPLETED`, `WALKOVER`, `RETIRED`) y las rachas (`currentWinStreak`, `bestWinStreak`) para un arreglo de `playerKeys`.
   - Persiste atómicamente en `Stats` (`UPDATE`/`INSERT` vía `EntityManager`) dentro de las transacciones de `MatchesService.recordResultWithManager`, `MatchesService.updateStatus`, `StageEngineService.replaceParticipantInStage`/`swapParticipants`, `StagesService.deleteStage` y `TournamentsService.remove`.
   - En lecturas (`PlayersService.findById`, `getMyProfile`, `getDirectoryProfile`, `listDirectory`, `getPlayerMatchHistory`), adjunta `currentWinStreak`, `bestWinStreak` y los totales autoritativos calculados por el mismo algoritmo determinista, garantizando consistencia inmediata sobre el historial previo en producción.
2. **Cero cambios DDL en esquema (`41` tablas, `61` FKs, `33` permisos RBAC intactos)**:
   - No se agregan tablas ni columnas a `Stats`, evitando migraciones DDL en producción.
   - Se provee el script DML idempotente **`sql/backfill-player-stats.sql`** (solo `INSERT ... ON CONFLICT (Player_profileKey) DO UPDATE` sobre `Stats`, sin `drop.sql`) para sincronizar de una vez las filas persistidas en Neon dev/prod.
3. **Algoritmo determinista de Resumen Automático del Torneo (`TournamentSummaryService`)**:
   - **Podio**: `ELIMINATION_FINAL` (Gran Final resuelta del cuadro principal) → `STANDINGS` (Top 2 de Tabla General cuando no hay eliminatoria y el torneo/grupos concluyeron) → `PENDING` (`"Por definir"` + `isPreliminary: true`).
   - **Partido más cerrado**: evaluado solo sobre partidos terminales con `sets.length > 0`, priorizando `setsCount DESC` → `tieBreaksCount DESC` → `totalGamesDiff ASC` (contando `superTieBreak` como `1-0` game al estilo ATP/WTA) → `lastSetDiff ASC` → `roundNumber DESC` → `matchKey DESC`.
4. **Reutilización de HTML5 Canvas `9:16` (`1080×1920`) y presupuesto CSS (`4.00 kB`)**:
   - Se reutiliza `match-flyer-renderer.util.ts` aceptando `MatchFlyerTournamentInput` para descarga directa sin edición desde el Portal del Jugador.
   - Se crea `tournament-summary-renderer.util.ts` en Canvas nativo (0 dependencias npm nuevas).
   - Las utilidades visuales de rachas (`.ui-streak-bar`, `.ui-streak-pill`, `.ui-streak-pill.is-hot`) viven en `front-tamanaco/src/styles.css` para no exceder `anyComponentStyle: 4.00 kB` en `details-player.css` ni `tournament-workspace.css`.

## Consecuencias
- **Positivas**:
  - Consistencia matemática garantizada al 100% entre `Stats`, fichas de perfil, directorio e historial de partidos.
  - Despliegue en producción sin DDL destructivo ni `ALTER TABLE`.
  - Código de renderizado `9:16` unificado y 0 dependencias externas adicionales.
- **Negativas / Trade-offs**:
  - Al borrar un torneo completo (`TournamentsService.remove`), se consulta previamente la lista de jugadores participantes para recalcular sus filas `Stats` tras el `DELETE`.
  - `currentWinStreak` y `bestWinStreak` no están indexados como columnas físicas en SQL (aceptable dado el tamaño del dominio de un club deportivo; si en el futuro se requieren rankings globales por racha, se podrá evaluar materialización).
- **Acciones requeridas**:
  - Implementar `PlayerStatsSyncService`, `TournamentSummaryService`, utilidades Canvas y suites de pruebas en Equipo 3.
  - Ejecutar `sql/backfill-player-stats.sql` en Neon dev/prod tras el despliegue (opcional para lecturas, recomendado para alinear las filas persistidas en BD).
