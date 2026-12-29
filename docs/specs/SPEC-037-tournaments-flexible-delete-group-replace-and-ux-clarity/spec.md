# [SPEC-037] Eliminación Libre de Torneos y Fases, Reemplazo Flexible en Grupos y UX Autoexplicativa

- **Estado**: `Aprobado` (Gate 1 aprobado el 2026-12-29)
- **Fecha**: 2026-12-29
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44539948fd4481e9bee1c03b3210df19?pvs=204 *(Nota: la propiedad de texto `Spec en Git` se omitió por quirk de validación MCP en nombres con espacios; la ruta exacta consta en el cuerpo de la página).*
- **Rama objetivo**: `feature/SPEC-037-tournaments-flexible-delete-group-replace-and-ux-clarity`
- **Relación con specs previos**: Posterior a `SPEC-034` y `SPEC-035` (mergeados en `dev`). Se ejecuta **antes** de `SPEC-036` (exportación PDF), según decisión del Product Owner.

---

## 1. Problema y Objetivo

Durante la operación real del módulo de Torneos se identificaron 3 bloqueos operativos rígidos y 1 fricción importante de usabilidad para administradores y staff del Club Tamanaco:

1. **Bloqueo al eliminar torneos**: `TournamentsService.remove()` lanza `409 Conflict` cuando existe al menos un partido finalizado, impidiendo limpiar torneos de prueba, duplicados o cancelados incluso cuando el administrador desea borrarlos por completo.
2. **Bloqueo al eliminar fases**: `StagesService.deleteStage()` lanza `409 Conflict` si la fase tiene partidos finalizados, obligando a editar manualmente resultados o impidiendo reestructurar una fase.
3. **Rigidez al reemplazar/cambiar jugadores en Fase de Grupos**: `StageEngineService.swapParticipants()` bloquea todo el intercambio si *cualquier* partido de la fase ya fue jugado —incluso cuando el jugador específico a reemplazar aún no ha jugado— y no existe una acción directa para reemplazar a un jugador de un grupo por otro inscrito (con o sin reinicio de resultados).
4. **Jerga técnica y botones crípticos en "Mapa de Fases" y asignación de jugadores**: etiquetas como `(Pipeline DAG)`, `+ Pase`, `Generar`, `Ver`, `Swap` y `Seed` no explican al administrador qué ocurre al hacer clic ni para qué sirve cada opción.

**Objetivo**: habilitar eliminación libre con confirmación clara (torneos y fases), reemplazo/intercambio flexible por jugador en Fase de Grupos (con advertencia explícita de reinicio de resultados cuando aplique) y transformar los textos, subtítulos y ayudas de la UI en un flujo humano y autoexplicativo.

---

## 2. Alcance

### Incluido (In Scope)

1. **Eliminación libre de torneos (cualquier estado)**:
   - Permitir eliminar cualquier torneo sin importar su estado (`DRAFT`, `OPEN`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`) ni si tiene fases, partidos finalizados, inscripciones o cargos generados.
   - **Backend (`TournamentsService.remove()`)**:
     - Eliminar la guarda `ConflictException` por partidos jugados (`hasPlayedMatch`).
     - Ejecutar el borrado en transacción (`QueryRunner`) aprovechando las FKs `ON DELETE CASCADE` vigentes en `sql/alter.sql` (`TournamentStage`, `TournamentStageLink`, `StageParticipation`, `Participation`, `Match`, `Set`, `PlayerMatch`, `RecordStatusMatch`, `PitchMatch`, `Stats`, `Charge`, `PaymentAllocation`).
     - **Consistencia financiera (decisión del administrador)**: antes de ejecutar `DELETE Tournament`, se obtiene el impacto financiero (`GET /tournaments/:id/delete-impact`). Si existen pagos aplicados a cargos del torneo, **el administrador elige explícitamente en el modal de confirmación** entre:
       - **`KEEP_CREDIT`** *(por defecto)*: conservar los pagos (`Payment`) del jugador como saldo a favor; solo se eliminan los cargos y asignaciones del torneo por cascada y se recalculan saldo/morosidad de cada cuenta afectada.
       - **`REVERSE_APPLIED_PAYMENTS`**: eliminar los pagos aplicados exclusivamente a cargos de este torneo, o descontar el monto aplicado en pagos compartidos (ajustando `paymentAmount` y `originalAmount` proporcionalmente), y luego recalcular saldo/morosidad de cada cuenta afectada.
     - Si el torneo tiene `0` pagos aplicados, el modal omite la selección de pagos y muestra únicamente el resumen de borrado irreversible.
     - Mantener el ciclo NOS de `SPEC-034`: marcar imágenes gestionadas (`logo`, `banner`, `sponsorImage`) como `PENDING_DELETE` dentro de la transacción y ejecutar `deleteObjectsBestEffort` solo post-commit.
   - **Frontend (`ManageTournaments` y `TournamentWorkspace`)**:
     - Incorporar acción **Eliminar torneo** (visible solo con permiso `tournaments:delete`).
     - Mostrar un **modal de confirmación explícito e irreversible** indicando nombre del torneo, estado actual, qué se eliminará (fases, partidos, inscripciones y cargos asociados) y, si hay pagos aplicados, las dos opciones para que el administrador decida (`KEEP_CREDIT` vs `REVERSE_APPLIED_PAYMENTS`), con botones claros (*Cancelar* vs *Sí, eliminar torneo*).

2. **Eliminación libre de fases (incluso con partidos jugados)**:
   - Permitir eliminar cualquier fase (`Fase de Grupos`, `Eliminación Directa`, `Doble Eliminación`, `Suizo`, `Personalizada`) aunque tenga sub-grupos, partidos creados o resultados registrados.
   - **Backend (`StagesService.deleteStage()`)**:
     - Eliminar la guarda `ConflictException` por partidos finalizados (`played`).
     - Ejecutar el borrado en transacción (`QueryRunner`) aprovechando `ON DELETE CASCADE` (`SubStages`, `TournamentStageLink`, `StageParticipation`, `Match`, `Set`, `PlayerMatch`, `RecordStatusMatch`, `PitchMatch`) y `ON DELETE SET NULL` en `Match.nextWinnerMatchKey` / `Match.nextLoserMatchKey`.
     - Devolver resumen exacto: `{ message, deletedSubStagesCount, deletedMatchesCount, deletedLinksCount }`.
   - **Frontend (`StagePipelineMap`)**:
     - Reemplazar el borrado instantáneo por un **modal de confirmación explícito** mostrando nombre de la fase, cantidad de sub-grupos, partidos totales/jugados y enlaces que se desconectarán.

3. **Reemplazo / cambio flexible de jugadores en Fase de Grupos**:
   - Permitir reemplazar a un jugador (o pareja en **Dobles**) dentro de un grupo tanto por un **participante inscrito en el torneo que aún no esté en ese grupo** como mediante **intercambio (swap) con otro participante de la fase**.
   - **Backend (`StageEngineService` + `StagesController`)**:
     - Nuevo endpoint `POST /tournaments/:tourKey/stages/:stageKey/replace-participant` (`@RequirePermissions('tournaments:update')`) con DTO validado: `{ groupStageKey, outgoingParticipationKey, incomingParticipationKey, confirmResetPlayedMatches?: boolean }`.
     - Actualizar `POST /tournaments/:tourKey/stages/:stageKey/swap` (`SwapParticipantsDto`) agregando `confirmResetPlayedMatches?: boolean` y cambiando la validación de partidos jugados para evaluar **únicamente los partidos en los que participaron los involucrados** (no toda la fase).
     - **Caso A — 0 partidos disputados por el/los salientes** (aunque otros jugadores del mismo grupo ya hayan jugado): ejecutar el cambio de inmediato sin tocar los partidos de los demás.
     - **Caso B — ≥ 1 partido disputado por el/los salientes**:
       - Si `confirmResetPlayedMatches !== true`: responder `409 Conflict` con `{ code: 'RESET_CONFIRMATION_REQUIRED', affectedMatchesCount, message }` para que la UI pida confirmación explícita antes de borrar resultados.
       - Si `confirmResetPlayedMatches === true`: en una sola transacción, borrar filas `Set` de los partidos afectados, limpiar `winnerParticipationKey = null`, `isWalkover = false`, `isRetired = false`, registrar nuevo estado `PENDING` en `RecordStatusMatch`, actualizar el slot correspondiente en `PlayerMatch` (respetando arco XOR `Player`/`Double`), actualizar `StageParticipation` (limpiando `manualTiebreakRank = null`) y devolver `{ resetMatchesCount, ... }`.
     - Al recargar la fase, la tabla del grupo, la matriz cruzada y la **Tabla General** se recalculan automáticamente.
   - **Frontend (`GroupsBoard`)**:
     - Reemplazar el botón críptico `Swap` por **`Reemplazar / Cambiar`** (en cada fila de grupo).
     - Abrir un **modal guiado** que muestre:
       1. Participante saliente (`Grupo`, nombre completo).
       2. Selector de candidato (separado en *"Otros inscritos del torneo"* e *"Intercambiar con jugador de esta fase"*).
       3. Aviso claro y visible antes de confirmar: *"Este jugador ha disputado X partido(s). Al reemplazarlo, se borrarán esos resultados y quedarán pendientes por jugar"* (o *"Sin partidos jugados: ningún resultado se verá afectado"*).
       4. Botón explícito de confirmación que envía `confirmResetPlayedMatches: true` cuando hay resultados por reiniciar.

4. **Interfaz intuitiva y autoexplicativa ("Mapa de Fases" y asignación de jugadores)**:
   - Eliminar jerga técnica innecesaria en títulos y controles: **`Mapa de Fases (Pipeline DAG)`** → **`Mapa de Fases del Torneo`**.
   - Renombrar botones y etiquetas en tarjetas de fase (`StagePipelineMap`) a lenguaje directo con tooltips (`title`/`aria-label`):
     - `+ Pase` → **`Agregar jugador`** (Singles) o **`Agregar pareja`** (Dobles); modal titulado *"Agregar jugador/pareja a esta fase"* con breve texto explicativo.
     - `Generar` → **`Generar partidos`** (`ROUND_ROBIN`/`SWISS`) o **`Generar cuadro`** (eliminación).
     - `Ver` → **`Ir a la fase`**.
     - `Confirmar` → **`Confirmar fase`** (tooltip: *"Cambia la fase de Borrador a Lista para jugar"*).
     - Mantener editar (lápiz) y eliminar (papelera) con `title` y `aria-label` claros (*"Editar reglas y datos de la fase"*, *"Eliminar fase"*).
   - Añadir un **subtítulo/ayuda breve (1 línea)** dentro de cada tarjeta de fase explicando qué hace el modo de control seleccionado (`Automático`, `Semi-manual`, `Manual`).
   - Reemplazar el término crudo **`Seed`** en `StageWizardModal`, `StagePipelineMap` (modal de agregar jugador/pareja) y ayudas por **`Cabeza de serie (posición inicial)`** con texto de ayuda o ícono `?` + tooltip en español claro (*"Opcional: 1, 2, 3… para ubicar favoritos y evitar que se crucen en las primeras rondas"*).
   - Priorizar claridad sobre brevedad en mensajes, subtítulos y confirmaciones de los flujos de fases y grupos.

### Excluido (Out of Scope)

- Cambios en el esquema DDL (`sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`) o semillas.
- Exportación a PDF de tablas y llaves (`SPEC-036`).
- Cambios en las vistas de autoservicio de `PLAYER` (`/my-profile`).

---

## 3. Actores y Permisos (RBAC)

No se crean nuevos permisos RBAC (se mantienen los **28 permisos existentes**).

| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| **`ADMIN`** | Eliminar torneos (`tournaments:delete`), eliminar fases (`tournaments:delete`), reemplazar/intercambiar participantes (`tournaments:update`), leer/gestionar fases y grupos (`tournaments:read`/`update`) | — |
| **`STAFF`** | Mismas facultades operativas que `ADMIN` sobre torneos, fases y grupos | — |
| **`PLAYER`** | Sin acceso a eliminación, reemplazo ni edición de fases | `403 Forbidden` en endpoints administrativos |
| **No autenticado** | Ninguna | `401 Unauthorized` |

---

## 4. Historias de Usuario

- **HU-1**: Como `ADMIN` o `STAFF`, quiero eliminar cualquier torneo sin importar su estado mediante una confirmación irreversible clara, para limpiar torneos obsoletos, de prueba o cancelados sin bloqueos artificiales.
- **HU-2**: Como `ADMIN` o `STAFF`, quiero eliminar cualquier fase aunque ya tenga partidos jugados, viendo antes cuántos partidos y enlaces se borrarán, para reestructurar un torneo sin trabas.
- **HU-3**: Como `ADMIN` o `STAFF`, quiero reemplazar a un jugador en Fase de Grupos que aún no ha jugado aunque otros compañeros sí hayan jugado, sin afectar los resultados ajenos.
- **HU-4**: Como `ADMIN` o `STAFF`, quiero reemplazar/intercambiar incluso a un jugador que ya disputó partidos, recibiendo una advertencia exacta de cuántos resultados se borrarán antes de confirmar, para manejar retiros, ausencias o errores de inscripción.
- **HU-5**: Como `ADMIN` o `STAFF`, quiero leer botones, modos de control y conceptos como *Cabeza de serie* en español claro con textos de ayuda, para operar el Mapa de Fases sin necesitar contexto técnico previo.

---

## 5. Reglas de Negocio

1. **RN-1 (Eliminación incondicional de torneos)**: `DELETE /tournaments/:id` funciona en cualquier estado (`DRAFT`, `OPEN`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`) y con cualquier cantidad de partidos jugados.
2. **RN-2 (Integridad financiera elegida por el administrador y NOS al eliminar torneo)**: Dentro de la misma transacción que elimina `Tournament`, se aplica la decisión explícita enviada en `paymentHandling` (`KEEP_CREDIT` por defecto conserva los `Payment` como saldo a favor; `REVERSE_APPLIED_PAYMENTS` elimina pagos exclusivos de este torneo o descuenta el monto exacto aplicado en pagos compartidos) y se recalculan saldos y morosidad (`Al día`/`Moroso`) de todas las `Account` afectadas. Las imágenes gestionadas en NOS se marcan `PENDING_DELETE` y se eliminan solo post-commit.
3. **RN-3 (Eliminación incondicional de fases sin huérfanos)**: `DELETE /tournaments/:tourKey/stages/:stageKey` elimina en cascada sub-grupos, enlaces DAG, participaciones de fase, partidos, sets y estados sin dejar filas huérfanas y retorna contadores de impacto.
4. **RN-4 (Evaluación de partidos jugados por participante, no por fase)**: Al reemplazar o intercambiar participantes en Fase de Grupos, solo se cuentan partidos terminales (`COMPLETED`, `WALKOVER`, `RETIRED`; excluye `BYE`) en los que participe el/los participante(s) involucrado(s).
5. **RN-5 (Confirmación explícita ante reinicio de resultados)**: Si `affectedMatchesCount >= 1` y no se envía `confirmResetPlayedMatches: true`, el backend responde `409 Conflict` (`code: 'RESET_CONFIRMATION_REQUIRED'`, `affectedMatchesCount`) sin modificar datos.
6. **RN-6 (Reinicio atómico de partidos afectados)**: Con `confirmResetPlayedMatches: true`, en una sola transacción se borran los `Set` de esos partidos, se limpia `winnerParticipationKey = null`, `isWalkover = false`, `isRetired = false`, se agrega estado `PENDING` en `RecordStatusMatch`, se reemplaza la referencia XOR (`Player`/`Double`) en `PlayerMatch` y se limpia `manualTiebreakRank = null` en `StageParticipation`.
7. **RN-7 (Seguridad XOR Singles/Dobles)**: En reemplazo e intercambio se valida que el participante entrante pertenezca al mismo torneo (por ende misma modalidad `SINGLES`/`DOUBLES`) y jamás se dejan ambos campos `player_profileKey` y `double_doubleKey` nulos o poblados simultáneamente en `PlayerMatch`.
8. **RN-8 (Recálculo inmediato)**: Tras reemplazar/intercambiar, la tabla del grupo, la matriz cruzada y la Tabla General reflejan los nuevos participantes y puntajes de inmediato.
9. **RN-9 (Lenguaje humano en UI)**: Se prohíbe jerga técnica (`Pipeline DAG`, `+ Pase`, `Swap`, `Seed` sin explicar) en títulos, botones y formularios de `StagePipelineMap`, `StageWizardModal` y `GroupsBoard`.

---

## 6. Criterios de Aceptación (Given / When / Then)

### Escenario 1: Eliminación libre de torneo en curso/finalizado con partidos y pagos (decisión del administrador)
- **Given** un torneo en estado `IN_PROGRESS` o `COMPLETED` con fases, partidos finalizados, un cargo pagado en la cuenta de un jugador y un logo en NOS
- **When** un `ADMIN`/`STAFF` abre el modal de eliminación (`GET /tournaments/:id/delete-impact`), elige `KEEP_CREDIT` o `REVERSE_APPLIED_PAYMENTS` y confirma (`DELETE /tournaments/:id?paymentHandling=...`)
- **Then** el backend elimina el torneo y sus cascadas (`200 OK`), aplica exactamente la decisión financiera elegida (conservando el `Payment` como saldo a favor con `KEEP_CREDIT`, o eliminándolo/descontándolo con `REVERSE_APPLIED_PAYMENTS`), recalcula el saldo y estado de morosidad de la cuenta, marca el logo como `PENDING_DELETE` post-commit y la UI lo retira del listado.

### Escenario 2: Eliminación libre de fase con partidos jugados
- **Given** una fase `Fase de Grupos` con sub-grupos, enlaces y partidos finalizados
- **When** el organizador pulsa la papelera, lee el modal de confirmación con el conteo de sub-grupos/partidos/enlaces y confirma (`DELETE /tournaments/:tourKey/stages/:stageKey`)
- **Then** el backend elimina la fase y sus dependencias sin dejar huérfanos (`200 OK`), devuelve `deletedSubStagesCount`, `deletedMatchesCount` y `deletedLinksCount`, y el Mapa de Fases se actualiza limpiamente.

### Escenario 3: Reemplazo en Fase de Grupos cuando el saliente NO ha jugado (pero otros sí)
- **Given** un `Grupo A` donde `P1 vs P2` ya terminó, pero `P3` no ha disputado ningún partido
- **When** el organizador reemplaza a `P3` por `P5` (inscrito no asignado al grupo)
- **Then** el reemplazo se ejecuta de inmediato (`200 OK`) sin exigir reinicio ni afectar el resultado de `P1 vs P2`, y la tabla del grupo y la matriz cruzada muestran a `P5` en lugar de `P3`.

### Escenario 4: Reemplazo en Fase de Grupos cuando el saliente SÍ ha jugado (confirmación + reinicio)
- **Given** un `Grupo A` donde `P1` ya jugó 2 partidos finalizados
- **When** el organizador intenta reemplazar a `P1` por `P5` sin `confirmResetPlayedMatches: true`
- **Then** el backend responde `409 Conflict` (`RESET_CONFIRMATION_REQUIRED`, `affectedMatchesCount: 2`) sin alterar datos; al confirmar en el modal (`confirmResetPlayedMatches: true`), se borran los sets de esos 2 partidos, vuelven a `PENDING` con `P5` asignado, se recalcula la tabla de posiciones y se conserva intacto el resto del grupo.

### Escenario 5: Intercambio (swap) entre jugadores evaluado solo por los involucrados
- **Given** un grupo con partidos jugados entre otros participantes, pero ni `P3` ni `P4` han jugado todavía
- **When** el organizador intercambia `P3 ↔ P4` desde el modal **Reemplazar / Cambiar**
- **Then** el intercambio se ejecuta con éxito (`200 OK`) sin afectar los partidos ajenos.

### Escenario 6: Reemplazo seguro en modalidad Dobles (arco XOR)
- **Given** un torneo `DOUBLES` donde se reemplaza la pareja `D1` por la pareja `D5`
- **When** se completa el reemplazo en el grupo
- **Then** en `PlayerMatch` de los partidos afectados se actualiza `double_doubleKey` a `D5` manteniendo `player_profileKey = null`, y la UI muestra correctamente los nombres de ambos integrantes.

### Escenario 7: Textos humanos, ayudas y explicación de "Cabeza de serie"
- **Given** un `ADMIN`/`STAFF` navegando en **Mapa de Fases** y abriendo los modales de fases/jugadores
- **When** inspecciona el título, las tarjetas de fase y los campos de asignación
- **Then** no aparece `(Pipeline DAG)`, `+ Pase`, `Swap` ni `Seed` sin explicar; aparecen **Mapa de Fases del Torneo**, **Agregar jugador/pareja**, **Generar partidos/cuadro**, **Ir a la fase**, **Confirmar fase**, **Reemplazar / Cambiar**, subtítulo explicativo del modo de control y **Cabeza de serie (posición inicial)** con ayuda visible.

### Escenario 8: Protección RBAC para `PLAYER`
- **Given** un usuario con rol `PLAYER`
- **When** invoca `DELETE /tournaments/:id`, `DELETE /tournaments/:tourKey/stages/:stageKey` o `POST /tournaments/:tourKey/stages/:stageKey/replace-participant`
- **Then** el backend responde `403 Forbidden`.

---

## 7. Impacto Estimado por Capa

- **BD (`sql/`)**: **0 cambios DDL ni semillas** (todas las FKs `ON DELETE CASCADE` y `ON DELETE SET NULL` requeridas ya existen en `sql/alter.sql`).
- **Backend (`api-tamanaco/`)**:
  - `src/tournaments/services/tournaments.service.ts`: eliminar bloqueo por partidos jugados en `remove()` + recálculo de saldos/morosidad en `Account` dentro de la misma transacción.
  - `src/tournaments/services/stages.service.ts`: eliminar bloqueo por partidos jugados en `deleteStage()` y retornar conteo de impacto en transacción.
  - `src/tournaments/dto/stage.dto.ts`: añadir `ReplaceParticipantDto` y `confirmResetPlayedMatches?: boolean` en `SwapParticipantsDto`.
  - `src/tournaments/services/stage-engine.service.ts`: nuevo `replaceParticipant()`, actualización por participante de `swapParticipants()` y helper transaccional de reinicio de partidos (`PENDING`, borrado de `Set`, XOR `Player`/`Double`).
  - `src/tournaments/controllers/stages.controller.ts`: nuevo `POST /tournaments/:tourKey/stages/:stageKey/replace-participant` (`tournaments:update`).
  - Tests Jest unitarios + integración RBAC para los nuevos flujos.
- **Frontend (`front-tamanaco/`)**:
  - `pages/manage-tournaments/` y `pages/tournament-workspace/`: botón **Eliminar torneo** + modal irreversible de confirmación.
  - `components/stage-pipeline-map/`: título humano, botones y tooltips claros, ayuda por modo de control, modal de confirmación al eliminar fase y reemplazo de `Seed` → *Cabeza de serie (posición inicial)*.
  - `components/stage-wizard-modal/`: explicación humana de *Cabeza de serie (posición inicial)* y textos claros en pasos 1–4.
  - `components/groups-board/`: reemplazar `Swap` por **Reemplazar / Cambiar** + modal guiado con advertencia exacta de partidos que se reiniciarán.
  - `services/tournaments.service.ts` y `models/tournament.model.ts`: `replaceParticipant()`, actualización de `swapParticipants()` y tipos de respuesta (`deleteStage`, `replaceParticipant`).
  - Pruebas Vitest actualizadas y nuevas.

---

## 8. Preguntas Abiertas y Aprobación (Gate 1)

1. **Finanzas al eliminar un torneo con pagos ya realizados**: **Resuelto** — el administrador decide en el propio modal entre **`KEEP_CREDIT`** (conservar pagos como saldo a favor) y **`REVERSE_APPLIED_PAYMENTS`** (eliminar/descontar los pagos aplicados a este torneo).
2. **Orden de ejecución respecto a `SPEC-036` (Exportación PDF)**: **Resuelto** — se ejecuta **`SPEC-037` primero** y luego `SPEC-036`.

- [x] Sincronizado con Notion: https://app.notion.com/p/44539948fd4481e9bee1c03b3210df19?pvs=204
- [x] Confirmación de las 2 preguntas breves con el Product Owner.
- [x] **Aprobado por el usuario (Gate 1)** (2026-12-29).
