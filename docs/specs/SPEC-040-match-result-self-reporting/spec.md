# [SPEC-040] Autorregistro de Resultados, Doble Confirmación y Disputas

- **Estado**: `Aprobado`
- **Fecha**: 2026-12-29
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44639948fd4481a09110c4c8bed87022?pvs=204
- **Rama objetivo**: `feature/SPEC-040-match-result-self-reporting`

---

## 1. Problema y Objetivo
Actualmente solo `ADMIN` y `STAFF` pueden registrar resultados oficiales de partidos desde el backoffice. En torneos con alta actividad, esto genera un cuello de botella operativo y retrasa la actualización de tablas y llaves.

Esta especificación habilita que los jugadores (`PLAYER`) registren el resultado **exclusivamente de sus propios partidos** (Singles y Dobles) mediante un flujo de **doble confirmación**: el resultado solo se vuelve oficial (recalculando tablas de posiciones y propagando llaves) cuando el rival lo confirma. Si el rival no coincide, el caso se escala automáticamente como **disputa** (con motivo obligatorio y contramarcador opcional) para que `ADMIN`/`STAFF` resuelva viendo ambas versiones lado a lado. **El administrador siempre conserva la máxima autoridad** para cargar o sobrescribir cualquier resultado oficial en cualquier momento.

## 2. Alcance
### Incluido (In Scope)
1. **Autorregistro de resultados propios (`PLAYER`)**: proponer marcadores `COMPLETED`, `WALKOVER` o `RETIRED` únicamente sobre partidos propios en estado `PENDING` o `IN_PROGRESS` con ambos slots asignados (nunca `BYE`, `CANCELLED` ni ya finalizados).
2. **Edición y cancelación previa**: el jugador que envió la propuesta (o en Dobles, el mismo proponente) puede **editar o cancelar** su propuesta mientras permanezca en estado `PENDING_CONFIRMATION` y el rival no haya respondido.
3. **Confirmación por el rival**:
   - En **Singles**: únicamente el jugador rival.
   - En **Dobles**: basta con **1 integrante** de la pareja rival (el compañero de quien propuso no puede auto-confirmar).
   - Al confirmarse, se ejecuta atómicamente el registro oficial vía `MatchesService.recordResult()`, recalculando estadísticas/tablas y disparando `ProgressionService.propagateOutcome()`.
4. **Rechazo y disputa con contramarcador opcional**: el rival puede rechazar indicando un **motivo obligatorio** y, de forma opcional, su **contramarcador** (estado, ganador y sets). La propuesta pasa a `DISPUTED` y queda visible para `ADMIN`/`STAFF`.
5. **Supremacía absoluta del Administrador**: `ADMIN`/`STAFF` (con permiso `matches:update`) puede registrar o modificar cualquier resultado en cualquier momento. Si existe una propuesta activa (`PENDING_CONFIRMATION` o `DISPUTED`) sobre ese partido, se cierra automáticamente como `RESOLVED_BY_ADMIN` y prevalece el resultado oficial del administrador.
6. **UX para Administración**:
   - Nueva pestaña **`Disputas (N)`** en `TournamentWorkspace` mostrando ambas versiones lado a lado con acciones rápidas: **Aceptar versión A (proponente)**, **Aceptar versión B (contramarcador del rival, si existe)** o **Ingresar resultado oficial personalizado**.
   - Badge/alerta en las tarjetas de **`ManageTournaments`** indicando la cantidad de disputas abiertas por torneo.
7. **UX para Portal del Jugador**:
   - Acciones directas (`Reportar resultado`, `Editar/Cancelar propuesta`, `Confirmar`, `Reportar discrepancia`) en la pestaña **`Mis Partidos`** de `PortalTournamentDetail`.
   - Acceso rápido **`Resultados pendientes`** (con badge contador) en el Portal del Jugador (`PlayerSidebar` / vista consolidada) para localizar de un vistazo todos los partidos que esperan confirmación del jugador o tienen una propuesta activa.
8. **Fuente única de verdad SQL**: actualización obligatoria en `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql` y `sql/insert-rbac.sql` (nuevo permiso `matches:report_self`) **más** el script aditivo e idempotente `sql/apply-match-proposals-update.sql` para Neon (sin `drop.sql`).

### Excluido (Out of Scope)
- Notificaciones externas (correo electrónico, push, SMS o WhatsApp).
- Rondas de contrapropuestas tipo *ping-pong* entre jugadores (cualquier rechazo escala directamente a disputa para `ADMIN`/`STAFF`).
- Edición o reapertura por parte de jugadores de partidos ya finalizados (`COMPLETED`, `WALKOVER`, `RETIRED` oficiales) o resueltos por el administrador.
- Reprogramación de fechas, horarios o asignación de canchas por parte del jugador.
- Exportaciones PDF para el rol `PLAYER`.

## 3. Actores y Permisos (RBAC)
| Rol | Permisos relevantes | Acciones permitidas | Restricciones |
| :--- | :--- | :--- | :--- |
| `ADMIN` | `matches:update`, `matches:read`, `matches:report_self`, `tournaments:read` | Ver bandeja de disputas y conteos, resolver disputas (aceptar A/B o personalizado), registrar o sobrescribir **cualquier** partido en cualquier momento (`RESOLVED_BY_ADMIN`). | Ninguna sobre resultados oficiales. |
| `STAFF` | `matches:update`, `matches:read`, `tournaments:read` | Mismas capacidades operativas que `ADMIN` sobre partidos y resolución de disputas dentro del backoffice. | Sin cambios respecto a la matriz de cuentas/RBAC. |
| `PLAYER` | `matches:report_self` (nuevo), `tournaments:read_self`, `tournaments:read_portal` | Proponer, editar/cancelar (mientras pendiente), confirmar o disputar **únicamente sus propios partidos** elegibles. Ver sus pendientes por confirmar en el portal. | **Anti-IDOR estricto**: identidad derivada solo de `@CurrentUser()` (`playerKey`). Prohibido tocar partidos de terceros (`403`), auto-confirmar (incl. compañero en Dobles), acceder a bandeja admin de disputas (`403`) o sobrescribir partidos oficiales (`400`/`409`). |

## 4. Historias de Usuario
- **HU-1**: Como **jugador**, quiero reportar el resultado (`COMPLETED`, `WALKOVER` o `RETIRED`) de uno de mis partidos pendientes o en curso, para agilizar la actualización del torneo sin esperar al administrador.
- **HU-2**: Como **jugador proponente**, quiero editar o cancelar mi propuesta mientras el rival aún no haya respondido, para corregir un error de tipeo antes de generar una disputa innecesaria.
- **HU-3**: Como **jugador rival** (o integrante de la pareja rival en Dobles), quiero confirmar un resultado propuesto correcto, para que se oficialice automáticamente en tablas y llaves.
- **HU-4**: Como **jugador rival** (o integrante de la pareja rival en Dobles), quiero rechazar un resultado incorrecto escribiendo un motivo obligatorio y opcionalmente mi contramarcador, para que el administrador pueda revisar ambas versiones.
- **HU-5**: Como **jugador**, quiero ver un acceso rápido de **"Resultados pendientes"** en mi portal con todos los partidos que esperan mi confirmación o respuesta, para no tener que buscarlos torneo por torneo.
- **HU-6**: Como **administrador o staff**, quiero ver un badge de disputas en la lista de torneos y una pestaña `Disputas (N)` dentro de cada torneo comparando ambas versiones lado a lado, para resolver rápidamente aceptando la versión A, la versión B o cargando un resultado oficial personalizado.
- **HU-7**: Como **administrador o staff**, quiero poder cargar o corregir el resultado oficial de cualquier partido en cualquier momento aunque exista una propuesta o disputa abierta, para mantener siempre la máxima autoridad sobre la competencia.

## 5. Reglas de Negocio
1. **RN-1 (Elegibilidad del partido)**: Un jugador solo puede crear una propuesta sobre un partido donde participe directamente (`PlayerMatch.player_profileKey = playerKey` o mediante `PlayerDouble`), ambos slots (`1` y `2`) estén asignados, `isBye = false`, y su estado actual sea `PENDING` o `IN_PROGRESS`.
2. **RN-2 (Única propuesta activa)**: Cada partido admite **como máximo una** propuesta activa (`PENDING_CONFIRMATION` o `DISPUTED`) simultáneamente (garantizado a nivel de BD con índice único parcial).
3. **RN-3 (Prohibición de auto-confirmación — Singles y Dobles)**: El jugador que propuso el resultado **y su compañero de Dobles** (si aplica) tienen estrictamente prohibido confirmar o rechazar esa propuesta (`403 Forbidden`).
4. **RN-4 (Regla de Dobles 2 vs 2)**: En partidos de Dobles, basta que **1 integrante** de la pareja rival confirme (pasa a oficial) o rechace (pasa a `DISPUTED`).
5. **RN-5 (Validación de marcador)**: Toda propuesta (y todo contramarcador opcional en una disputa) aplica exactamente las mismas reglas de validación de `MatchesService.determineWinnerFromSets()` (sets no duplicados, tie-break/super tie-break con puntajes `>= 0` sin empates, ganador único en `COMPLETED`, `winnerSlot` obligatorio en `WALKOVER`/`RETIRED`).
6. **RN-6 (Edición y cancelación previa)**: Solo el lado proponente puede editar o cancelar su propuesta mientras el estado sea `PENDING_CONFIRMATION`. Al cancelar, la propuesta pasa a `CANCELLED` (o queda liberado el índice único parcial) y el partido vuelve a quedar disponible para nuevas propuestas.
7. **RN-7 (Disputa con motivo obligatorio)**: Al rechazar una propuesta, el motivo (`disputeReason`) es obligatorio (texto no vacío, longitud máxima acotada); el contramarcador es opcional, pero si se envía debe cumplir **RN-5**.
8. **RN-8 (Oficialización atómica)**: Al confirmarse una propuesta por el rival (o al resolverse por `ADMIN`/`STAFF`), el cambio de estado de la propuesta y la persistencia oficial del resultado (`Match`/`Set`/`RecordStatusMatch` + `ProgressionService.propagateOutcome()`) ocurren dentro de la **misma transacción** con bloqueo `pessimistic_write` sobre el partido.
9. **RN-9 (Supremacía del Administrador)**: Cuando `ADMIN`/`STAFF` ejecuta `PUT /tournaments/:tourKey/matches/:matchKey/result` o cambia el estado a `CANCELLED`, si existe una propuesta activa (`PENDING_CONFIRMATION` o `DISPUTED`), esta se actualiza automáticamente a `RESOLVED_BY_ADMIN` registrando quién y cuándo la cerró. El resultado oficial del admin prevalece siempre.
10. **RN-10 (Integridad de propagación downstream)**: Si al confirmar o resolver una disputa `ProgressionService` detecta un conflicto `409` en un partido posterior ya jugado, la transacción completa se revierte y la propuesta conserva su estado previo sin corromper sets ni tablas.
11. **RN-11 (Seguridad Anti-IDOR y Privacidad)**: Todos los endpoints de autoservicio derivan la identidad **exclusivamente** de `@CurrentUser()` (nunca aceptan `playerKey`/`profileKey` arbitrarios en body/query/params para mutaciones). La información mostrada en propuestas/disputas solo expone nombres deportivos públicos (sin correos, teléfonos, cédulas ni finanzas).
12. **RN-12 (Fuente Única de Verdad SQL)**: Todo cambio de esquema se actualiza en `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql` y `sql/insert-rbac.sql` (verificado por `verify-schema-sync.js`) y cuenta además con el script aditivo idempotente `sql/apply-match-proposals-update.sql` para Neon dev/prod.

## 6. Criterios de Aceptación (Given / When / Then)

### Escenario 1: Propuesta y confirmación exitosa en Singles
- **Given** un partido Singles en estado `PENDING` entre Jugador A (slot 1) y Jugador B (slot 2)
- **When** Jugador A propone `COMPLETED` con sets `6-4, 6-3`
- **Then** la propuesta queda en `PENDING_CONFIRMATION`, el partido oficial sigue `PENDING` (sin alterar tablas ni llaves), y cuando Jugador B la confirma, la propuesta pasa a `CONFIRMED`, el partido pasa a `COMPLETED` con ganador A, y se recalculan tablas y progresión de llaves.

### Escenario 2: Prohibición de auto-confirmación en Singles y Dobles
- **Given** un partido de Dobles entre (A1, A2) y (B1, B2) donde A1 propuso el resultado
- **When** A1 o su compañero A2 intentan confirmar o rechazar la propuesta
- **Then** el backend responde `403 Forbidden` y la propuesta permanece en `PENDING_CONFIRMATION`.

### Escenario 3: Confirmación por un solo integrante rival en Dobles
- **Given** el mismo partido de Dobles con propuesta activa de A1
- **When** B2 (uno de los 2 integrantes rivales) confirma la propuesta
- **Then** el resultado se confirma oficialmente y dispara el recálculo de tablas y llaves sin esperar a B1.

### Escenario 4: Edición y cancelación de propuesta pendiente
- **Given** una propuesta en `PENDING_CONFIRMATION` creada por Jugador A antes de que Jugador B responda
- **When** Jugador A edita el marcador a `7-5, 6-2` (o cancela la propuesta)
- **Then** si edita, se actualiza la propuesta y sigue `PENDING_CONFIRMATION`; si cancela, pasa a `CANCELLED` y ambos jugadores pueden volver a reportar el partido.

### Escenario 5: Rechazo con motivo obligatorio y contramarcador opcional
- **Given** una propuesta activa de Jugador A en `PENDING_CONFIRMATION`
- **When** Jugador B intenta rechazar sin motivo → recibe `400 Bad Request`; luego rechaza con motivo `"El segundo set terminó 6-4 para mí"` y contramarcador `4-6, 6-4, [10-8]`
- **Then** la propuesta pasa a `DISPUTED`, el partido oficial permanece sin cambios, y la disputa aparece en la pestaña `Disputas (N)` del torneo y como alerta en `ManageTournaments`.

### Escenario 6: Resolución administrativa desde la bandeja de disputas
- **Given** una disputa abierta con versión A (proponente) y versión B (contramarcador del rival)
- **When** un `ADMIN` o `STAFF` elige **Aceptar versión A**, **Aceptar versión B** o **Resultado personalizado**
- **Then** el resultado seleccionado se registra oficialmente vía `MatchesService.recordResult()`, la disputa se cierra con resolución y auditoría (`resolvedByProfileKey`, `resolvedAt`), y el contador de disputas del torneo disminuye en 1.

### Escenario 7: Supremacía directa del Administrador sobre propuesta o disputa
- **Given** un partido con propuesta `PENDING_CONFIRMATION` o `DISPUTED`
- **When** un `ADMIN` o `STAFF` guarda un resultado oficial directamente desde `MatchResultModal`
- **Then** el resultado oficial prevalece de inmediato y la propuesta activa se cierra automáticamente como `RESOLVED_BY_ADMIN`.

### Escenario 8: Bloqueo de partidos no elegibles (`BYE`, `CANCELLED` o ya finalizados)
- **Given** un partido en estado `BYE`, `CANCELLED` o `COMPLETED` oficial
- **When** un jugador intenta crear una propuesta sobre ese partido
- **Then** el backend rechaza la solicitud (`400 Bad Request` o `409 Conflict`).

### Escenario 9: Aislamiento Anti-IDOR y RBAC
- **Given** un jugador C que no participa en el partido entre A y B
- **When** C intenta proponer, editar, cancelar, confirmar, disputar o consultar la bandeja administrativa de disputas
- **Then** el backend responde `403 Forbidden`.

### Escenario 10: Propuesta de `WALKOVER` y `RETIRED`
- **Given** un partido propio en `PENDING` o `IN_PROGRESS`
- **When** un jugador propone `WALKOVER` o `RETIRED` indicando `winnerSlot` (y sets opcionales en `RETIRED`)
- **Then** la propuesta se almacena correctamente y al ser confirmada por el rival actualiza las banderas `isWalkover`/`isRetired` y el estado oficial del partido.

### Escenario 11: Sincronización de esquema SQL
- **Given** la actualización de `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `sql/insert-rbac.sql` y la entidad TypeORM correspondiente
- **When** se ejecuta `node .agents/scripts/verify-schema-sync.js`
- **Then** retorna `SCHEMA_SYNC_PASS` con `0` errores.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**:
  - Nueva tabla `MatchResultProposal` (PK, FK a `Match` y `Profile`/`Player`, estado `PENDING_CONFIRMATION | CONFIRMED | DISPUTED | CANCELLED | RESOLVED_BY_ADMIN`, datos de propuesta A, motivo de disputa, contramarcador opcional B, campos de auditoría y resolución, `CHECK` constraints + índice único parcial para máx. 1 propuesta activa por partido).
  - Nuevo permiso `matches:report_self` en `sql/insert-rbac.sql` (asignado a `ADMIN` y `PLAYER`; total `32 → 33` permisos).
  - Actualización en `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql` y script aditivo idempotente `sql/apply-match-proposals-update.sql` para Neon.
- **Backend (`api-tamanaco/`)**:
  - Entidad TypeORM `MatchResultProposal` en `tournaments/entities/`.
  - DTOs validados (`class-validator`) y servicio/controlador de propuestas y disputas en `tournaments/` (autoservicio bajo `/tournaments/portal/...` y administración bajo `/tournaments/:tourKey/disputes...` + conteo de disputas en resumen de torneos).
  - Integración en `MatchesService.recordResult()` y `updateStatus()` para cierre automático `RESOLVED_BY_ADMIN` dentro de la misma transacción.
  - Tests unitarios + suite de integración HTTP RBAC/Anti-IDOR.
- **Frontend (`front-tamanaco/`)**:
  - Portal del Jugador: botones y modal reutilizable para reportar/editar/confirmar/disputar en `PortalTournamentDetail` (`Mis Partidos`) + acceso rápido **"Resultados pendientes"** con contador en `PlayerSidebar` / nueva vista consolidada `/portal/pending-results`.
  - Backoffice Admin: pestaña `Disputas (N)` en `TournamentWorkspace` (comparativa lado a lado con acciones A / B / personalizado) + badge/alerta en tarjetas de `ManageTournaments`.
  - Cumplimiento estricto del presupuesto `anyComponentStyle < 4.00 kB` y diseño responsive móvil.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Rechazo/disputa: motivo obligatorio + contramarcador opcional (confirmado por PO).
- [x] Edición/cancelación por el proponente mientras siga pendiente (confirmado por PO).
- [x] Dobles: basta 1 integrante rival para confirmar/rechazar; compañero no auto-confirma (confirmado por PO).
- [x] Tipos permitidos: `COMPLETED`, `WALKOVER` y `RETIRED` sobre `PENDING`/`IN_PROGRESS` (confirmado por PO).
- [x] UX de disputas y pendientes: pestaña `Disputas (N)` + alerta en lista de torneos (admin) y acceso rápido `"Resultados pendientes"` + `Mis Partidos` (jugador) (confirmado por PO).
- [x] Supremacía absoluta del administrador y reflejo completo en `sql/create.sql` / `sql/alter.sql` (confirmado por PO).
- [x] Sincronizado con Notion (https://app.notion.com/p/44639948fd4481a09110c4c8bed87022?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)**.
