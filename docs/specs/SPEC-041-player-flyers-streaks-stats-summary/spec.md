# [SPEC-041] Flyers Propios para Jugadores, Rachas de Victorias, Estadísticas Generales y Resumen de Torneo

- **Estado**: `Aprobado`
- **Fecha**: 2026-12-29
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44639948fd448132876ac781a8bdbc4f?pvs=204
- **Rama objetivo**: `feature/SPEC-041-player-flyers-streaks-stats-summary`

---

## 1. Problema y Objetivo
El Club Tamanaco necesita cerrar cuatro mejoras concretas de valor deportivo y operativo sobre el Portal del Jugador y el Backoffice de Torneos:

1. **Flyers propios para jugadores**: actualmente solo el backoffice (`ADMIN`/`STAFF`) puede generar y descargar el flyer vertical PNG `9:16` (`1080×1920`) de un partido desde `MatchFlyerModal`. Los jugadores quieren compartir únicamente **sus propios partidos** directamente desde el portal.
2. **Racha de victorias del jugador**: ni la ficha deportiva ni el historial muestran cuántas victorias consecutivas lleva actualmente un jugador (`currentWinStreak`) ni su mejor racha histórica (`bestWinStreak`).
3. **Estadísticas generales atascadas en `0`**: durante la auditoría se confirmó la **causa raíz**: la tabla `Stats` únicamente se inicializa con ceros al crear un jugador en `PlayersService.create()`, y **ningún flujo de partidos o torneos** (`MatchesService`, `MatchProposalsService`, `StagesService`, `StageEngineService`, `TournamentsService`) actualiza `Stats`. Por ello, tanto `details-player` como `portal-player-detail` muestran `0` en partidos, victorias, derrotas, sets y games aunque el jugador ya tenga historial real en torneos.
4. **Resumen automático del torneo**: al cerrar un evento (o preparar su comunicación previa), el administrador no cuenta con una tarjeta visual automática que resuma campeón, finalista, partido más cerrado y total de partidos jugados lista para compartir.

El objetivo de `SPEC-041` es resolver los cuatro puntos reutilizando la identidad visual dinámica de los torneos, la infraestructura de renderizado HTML5 Canvas (`match-flyer-renderer.util.ts`) y el proxy autenticado `/storage/media`, sin romper el presupuesto `anyComponentStyle: 4.00 kB` ni la seguridad RBAC/Anti-IDOR.

---

## 2. Alcance
### Incluido (In Scope)
1. **Flyers de partidos propios para jugadores (`PLAYER`)**:
   - Botón de **descarga directa** del flyer PNG `1080×1920` (9:16) en `PortalTournamentDetail` (pestaña `Mis Partidos`) y en `MatchDetailModal` **únicamente cuando el partido pertenezca al jugador autenticado**.
   - Reutilización de `match-flyer-renderer.util.ts` y proxy `/storage/media` para imágenes gestionadas con fallback de iniciales ante error/CORS.
   - **Sin campos editables** de fecha o cancha para `PLAYER` (el backoffice conserva su flujo editable actual en `MatchFlyerModal`).
   - Habilitado en partidos propios pendientes, en curso o finalizados que tengan **ambos slots asignados** y `isBye = false`.
2. **Racha de victorias del jugador**:
   - Cálculo de **`currentWinStreak`** (racha actual consecutiva) y **`bestWinStreak`** (mejor racha histórica) sobre partidos oficiales terminales (`COMPLETED`, `WALKOVER`, `RETIRED`), combinando **Singles y Dobles** y excluyendo `BYE`.
   - Visualización en `details-player`, `portal-player-detail` y `player-match-history`.
3. **Reparación de Estadísticas Generales del Jugador**:
   - Cálculo/sincronización real y unificada (Singles + Dobles, excluyendo `BYE`) de `matchesPlayed`, `matchesWon`, `matchesLost`, `averageMatchesWon` (efectividad `%`), `setsWon`, `setsLost`, `averageSetsWon`, `gamesWon`, `gamesLost`, `averageGamesWon`.
   - Retroactividad garantizada sobre **todo el historial real ya jugado** en producción (backfill/migración idempotente o recálculo verificado).
   - Actualización automática ante cualquier registro, edición, confirmación por jugador, resolución de disputa, reversión/cancelación de resultado, reemplazo en grupo o eliminación de fase/torneo.
   - Visualización de efectividad `%` y rachas tanto en `details-player` como en `portal-player-detail`.
4. **Resumen Automático del Torneo (Tarjeta Visual Compartible `9:16` para `ADMIN`/`STAFF`)**:
   - Nuevo endpoint `GET /tournaments/:tourKey/summary` protegido con `tournaments:read`.
   - Nuevo modal de vista previa + descarga PNG **`1080×1920` (9:16)** en `TournamentWorkspace`, generado con HTML5 Canvas nativo sin dependencias npm externas, aplicando paleta dinámica del torneo, logo, patrocinante (si existe) y sello institucional de Tamanaco.
   - Habilitado incluso antes de marcar el torneo como `COMPLETED` (mostrando aviso visual de **preliminar** cuando faltan partidos o aún no hay final resuelta).
   - Contenido principal: **Campeón**, **Finalista (subcampeón)**, **Partido más cerrado** y **Total de partidos jugados** (complementado con nombre, categoría, modalidad, fechas, participantes inscritos y totales de sets/games).

### Excluido (Out of Scope)
- Descarga de flyers de partidos de **terceros** por parte de `PLAYER`.
- Edición de fecha, horario o cancha dentro del flyer por parte de `PLAYER`.
- Desglose separado de estadísticas generales Singles vs. Dobles en las tarjetas de perfil.
- Acceso de `PLAYER` al resumen automático compartible del torneo o a un formato cuadrado `1:1` adicional.
- Publicación directa en APIs externas de redes sociales (Instagram, WhatsApp, etc.); el entregable es descarga local de PNG lista para compartir.
- Nuevas exportaciones PDF para `PLAYER`.

---

## 3. Actores y Permisos (RBAC)
No se requieren **nuevos permisos RBAC** en `sql/insert-rbac.sql`; se reutilizan los existentes bajo estricta validación de alcance:

| Rol | Permisos relevantes | Acciones permitidas | Restricciones |
| :--- | :--- | :--- | :--- |
| `ADMIN` | `tournaments:read`, `players:read`, `matches:read`, `matches:update` | Ver y descargar resumen automático del torneo (`GET /tournaments/:tourKey/summary`), ver flyers editables de cualquier partido, consultar estadísticas generales y rachas de cualquier jugador. | Ninguna sobre resumen/flyers/estadísticas. |
| `STAFF` | `tournaments:read`, `players:read`, `matches:read`, `matches:update` | Mismas capacidades que `ADMIN` sobre resumen del torneo, flyers y visualización de estadísticas/rachas. | Sin cambios en matriz RBAC existente. |
| `PLAYER` | `tournaments:read_portal`, `tournaments:read_self`, `players:read_directory`, `players:read_self` | Descargar directamente el flyer PNG `9:16` **únicamente de sus propios partidos** (`isBye = false`, ambos slots definidos); ver estadísticas generales actualizadas y rachas en su perfil, directorio público e historial. | **Anti-IDOR estricto**: prohibido generar/descargar flyers de partidos ajenos, prohibido editar fecha/cancha del flyer, y **`403 Forbidden`** en `GET /tournaments/:tourKey/summary` (el botón tampoco se renderiza en el portal). |

---

## 4. Historias de Usuario
- **HU-1**: Como **jugador**, quiero descargar con un clic el flyer PNG `9:16` de cualquiera de mis propios partidos (desde `Mis Partidos` o al abrir el detalle del partido), para compartirlo fácilmente sin tener que pedirle la imagen al administrador.
- **HU-2**: Como **jugador o administrador**, quiero ver la racha actual de victorias y la mejor racha histórica en la ficha deportiva e historial del jugador, para reconocer el momento competitivo de cada participante.
- **HU-3**: Como **jugador o administrador**, quiero ver estadísticas generales reales (partidos jugados/ganados/perdidos, efectividad `%`, sets y games) sincronizadas con todo el historial oficial ya disputado, para confiar en los números mostrados en el perfil.
- **HU-4**: Como **administrador o staff**, quiero que las estadísticas y rachas se actualicen automáticamente cuando se carga, corrige, confirma, cancela o elimina un partido/fase/torneo, para no tener datos desactualizados ni realizar recálculos manuales.
- **HU-5**: Como **administrador o staff**, quiero generar una vista previa y descargar una tarjeta PNG `9:16` de resumen automático del torneo (campeón, finalista, partido más cerrado y total de partidos jugados), incluso en modo preliminar antes de marcarlo como `COMPLETED`, para compartir el cierre o avance en redes del club.
- **HU-6**: Como **administrador de seguridad**, quiero que el resumen compartible y los flyers sigan las reglas RBAC y Anti-IDOR vigentes, para evitar acceso de jugadores a funciones administrativas o a partidos que no les pertenecen.

---

## 5. Reglas de Negocio
1. **RN-1 (Elegibilidad y exclusividad del flyer de jugador)**: En el Portal del Jugador, la acción de descarga de flyer solo está disponible si: (a) el partido involucra directamente al jugador autenticado (`myParticipationKey` presente en `slot1` o `slot2` en `PortalTournamentDetail`, incluyendo parejas de Dobles), (b) ambos slots tienen participante asignado (no `TBD`), y (c) `isBye = false` y `status !== 'BYE'`. Aplica para partidos pendientes, en curso o finalizados.
2. **RN-2 (Descarga directa sin edición para `PLAYER`)**: El jugador descarga el PNG `1080×1920` directamente con los datos oficiales del partido (torneo, fase/ronda, jugadores, marcador si ya finalizó, fecha/cancha programadas si existen, logos y paleta dinámica), sin formulario para editar fecha ni cancha. `ADMIN`/`STAFF` mantienen `MatchFlyerModal` con campos editables.
3. **RN-3 (Partidos computables para estadísticas generales y rachas)**: Computan únicamente partidos oficiales en estado terminal **`COMPLETED`**, **`WALKOVER`** o **`RETIRED`**, unificando **Singles y Dobles**. Quedan excluidos `BYE`, `PENDING`, `SCHEDULED`, `IN_PROGRESS` y `CANCELLED`.
4. **RN-4 (Conteo de sets y games)**:
   - Los sets y games se acumulan desde `Set` orientados al lado del jugador (`slot 1` vs `slot 2`).
   - En `superTieBreak`, cuenta como `1` set ganado/perdido y sus puntos se suman conforme al criterio vigente en `getPlayerMatchHistory` / `StandingsService`.
   - En `WALKOVER` sin sets registrados, cuenta como partido jugado + victoria/derrota (`0` sets/games añadidos); en `RETIRED` con sets parciales, los sets/games disputados se suman y el ganador/perdedor se define por `winnerParticipationKey`.
5. **RN-5 (Algoritmo determinista de rachas)**:
   - Los partidos computables del jugador se ordenan cronológicamente de más antiguo a más reciente por: `matchDate ASC` (nulos al final o priorizando orden determinista), `tourKey ASC`, `roundNumber ASC`, `matchKey ASC` (coherente con el orden inverso mostrado en `getPlayerMatchHistory`).
   - **`currentWinStreak`**: cantidad consecutiva de `WIN` desde el partido computable más reciente hacia atrás (si el último partido fue `LOSS` o no tiene partidos, vale `0`).
   - **`bestWinStreak`**: longitud máxima de una secuencia consecutiva de `WIN` en todo el historial computable del jugador (`0` si nunca ganó).
   - `WALKOVER` y `RETIRED` cuentan como `WIN`/`LOSS` y por tanto **suman o cortan** la racha.
6. **RN-6 (Consistencia y retroactividad de estadísticas generales)**:
   - `averageMatchesWon`, `averageSetsWon` y `averageGamesWon` se calculan como porcentaje `0.00`–`100.00` (`won / (won + lost) * 100`, redondeado a 2 decimales; `0` si el denominador es `0`).
   - Los partidos históricos ya registrados en BD deben verse reflejados correctamente en `Stats` desde el despliegue (mediante script/backfill idempotente o estrategia equivalente definida en Equipo 2).
   - Toda mutación que cambie el resultado o existencia de un partido oficial (registro/edición admin, confirmación de propuesta, resolución de disputa, cancelación/reversión de partido, reemplazo en grupo que reinicia partidos, borrado de fase o torneo) mantiene `Stats` sincronizada con la realidad.
7. **RN-7 (Determinación de Campeón y Finalista en Resumen del Torneo)**:
   - Si existe una fase principal de eliminación directa (`SINGLE_ELIMINATION` o `DOUBLE_ELIMINATION`, no consolación) con una **Gran Final** (última ronda del cuadro principal) finalizada (`COMPLETED`, `WALKOVER` o `RETIRED`), el **Campeón** es el ganador y el **Finalista** el perdedor de ese partido.
   - Si el torneo solo tiene fases de grupos/liga (`ROUND_ROBIN`/`SWISS`) y ya concluyó (`COMPLETED` o todos los partidos computables finalizados), el **Campeón** y **Finalista** corresponden a las posiciones `#1` y `#2` de la Tabla General.
   - Si aún no se define (torneo en curso o sin final resuelta), se muestra **`"Por definir"`** y la tarjeta incluye una insignia visual **`PRELIMINAR`**.
8. **RN-8 (Algoritmo determinista de "Partido más cerrado")**:
   - Solo se evalúan partidos oficiales finalizados con **al menos 1 set registrado** (`COMPLETED` o `RETIRED` con sets; excluye `BYE` y `WALKOVER` sin sets).
   - Orden de prioridad para seleccionar el más cerrado:
     1. Mayor cantidad de sets disputados.
     2. Mayor cantidad de sets definidos por `superTieBreak` o `tieBreak`.
     3. Menor diferencia absoluta total de games (`|totalGames1 - totalGames2|`).
     4. Menor diferencia absoluta en el último set disputado (`|lastSetG1 - lastSetG2|`, o puntos de tie-break si empatan en games).
     5. Desempate determinista por ronda más avanzada (`roundNumber DESC`) y `matchKey DESC`.
   - Si no existen partidos con sets aún, la tarjeta muestra un estado explícito (`"Sin partidos con marcador aún"`).
9. **RN-9 (Acceso restringido al Resumen del Torneo)**:
   - `GET /tournaments/:tourKey/summary` exige permiso `tournaments:read` (`ADMIN`/`STAFF`).
   - `PLAYER` recibe **`403 Forbidden`** en dicho endpoint y no dispone de acceso visual al modal ni al botón en el portal.
10. **RN-10 (Fidelidad visual y resiliencia CORS en Canvas `9:16`)**:
    - Las tarjetas PNG (`1080×1920`) respetan la paleta dinámica (`primaryColor`, `secondaryColor`, `tertiaryColor`) garantizando contraste legible (`getContrastTextColor`), usan el proxy `/storage/media` para imágenes gestionadas y degradan con elegancia (avatar con iniciales / ocultamiento limpio) si una imagen externa falla o bloquea CORS.

---

## 6. Criterios de Aceptación (Given / When / Then)

### Escenario 1: Descarga directa de flyer en partido propio
- **Given** un jugador `PLAYER` autenticado inscrito en un torneo con un partido propio (Singles o Dobles) en estado `PENDING`, `IN_PROGRESS` o `COMPLETED`, con ambos slots definidos e `isBye = false`
- **When** pulsa **Descargar flyer** desde la pestaña `Mis Partidos` de `PortalTournamentDetail` o desde `MatchDetailModal` al abrir ese partido
- **Then** se descarga directamente un archivo PNG `1080×1920` (sin mostrar campos editables de fecha/cancha) con la paleta, logos, nombres y marcador (si aplica) correctos.

### Escenario 2: Restricción de flyer en partidos de terceros, `BYE` o sin rival
- **Given** un jugador `PLAYER` navegando el torneo (grupos, matriz cruzada, tabla de partidos o llaves)
- **When** abre un partido donde no participa, un partido `BYE` o un partido con un slot `"Por definir"`
- **Then** el botón de descargar flyer **no se muestra** ni se ejecuta descarga alguna.

### Escenario 3: Racha actual y mejor racha histórica
- **Given** un jugador con historial cronológico de partidos computables `[WIN, WIN, WIN, LOSS, WIN, WIN]` (excluyendo `BYE`, incluyendo 1 `WALKOVER` ganado en la primera seguidilla)
- **When** se consulta su ficha en `details-player`, `portal-player-detail` o `player-match-history`
- **Then** se muestra **Racha actual: `2`** y **Mejor racha: `3`**; si luego pierde su siguiente partido, **Racha actual** pasa a **`0`** y **Mejor racha** se conserva en **`3`**.

### Escenario 4: Reparación y sincronización de estadísticas generales
- **Given** un jugador con partidos oficiales ya existentes en BD (Singles y Dobles) cuyas filas en `Stats` estaban en `0`
- **When** se aplica la sincronización y luego se consulta `details-player` y `portal-player-detail`
- **Then** ambas vistas muestran los totales reales unificados (`matchesPlayed`, `matchesWon`, `matchesLost`, efectividad `%`, `setsWon-setsLost`, `gamesWon-gamesLost`) y rachas coherentes con `player-match-history`; al editar, cancelar o eliminar un partido/torneo, las métricas se actualizan automáticamente.

### Escenario 5: Resumen automático de torneo finalizado con llave eliminatoria
- **Given** un `ADMIN` o `STAFF` en un torneo `COMPLETED` con fase eliminatoria cuya Final ya tiene ganador oficial
- **When** abre **Resumen del Torneo** en `TournamentWorkspace` y descarga el PNG
- **Then** `GET /tournaments/:tourKey/summary` retorna `200 OK` con el Campeón, el Finalista, el Partido más cerrado y el Total de partidos jugados correctos, y se descarga una tarjeta PNG `1080×1920` con la identidad visual del torneo y el sello de Tamanaco.

### Escenario 6: Vista previa preliminar en torneo en curso
- **Given** un `ADMIN` o `STAFF` en un torneo en estado `IN_PROGRESS` que aún no tiene final resuelta
- **When** abre **Resumen del Torneo** en `TournamentWorkspace`
- **Then** el modal permite previsualizar y descargar la tarjeta PNG `9:16` mostrando una insignia **`PRELIMINAR`**, **`"Por definir"`** en Campeón/Finalista y los datos reales acumulados hasta el momento.

### Escenario 7: Selección determinista del partido más cerrado
- **Given** un torneo con un partido `WALKOVER` sin sets, un `BYE`, un partido `6-1, 6-1` y un partido `6-4, 4-6, [10-8]`
- **When** se calcula el resumen del torneo
- **Then** el **Partido más cerrado** seleccionado es **`6-4, 4-6, [10-8]`**, ignorando `BYE` y `WALKOVER` sin sets.

### Escenario 8: Seguridad RBAC en Resumen del Torneo
- **Given** un usuario autenticado con rol `PLAYER`
- **When** intenta invocar `GET /tournaments/:tourKey/summary`
- **Then** el backend responde **`403 Forbidden`** y la interfaz del portal no muestra el botón de resumen del torneo.

---

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin nuevas tablas obligatorias inicialmente; Equipo 2 evaluará si las rachas (`currentWinStreak`, `bestWinStreak`) se calculan en servicio o se persisten en `Stats` (en cuyo caso se reflejará en `create.sql`, `alter.sql` y script aditivo). Se incluirá además un script/backfill idempotente para recalcular `Stats` en Neon dev/prod con todo el historial real existente.
- **Backend (`api-tamanaco/`)**:
  - Servicio/método central de recálculo de `Stats` + cálculo de `currentWinStreak` y `bestWinStreak` invocado de forma consistente desde flujos de escritura de partidos, fases y torneos (`MatchesService`, `MatchProposalsService`, `StageEngineService`, `StagesService`, `TournamentsService`).
  - Exposición de `currentWinStreak`, `bestWinStreak` y porcentajes en endpoints de jugador (`players/:id`, `players/my-profile`, `players/directory`, `players/directory/:id`, `.../matches`).
  - Nuevo endpoint `GET /tournaments/:tourKey/summary` (`tournaments:read`) para Campeón, Finalista, Partido más cerrado, Total de partidos jugados y metadatos de tarjeta.
- **Frontend (`front-tamanaco/`)**:
  - Descarga directa de flyer PNG `9:16` para `PLAYER` en `PortalTournamentDetail` (`Mis Partidos`) y en `MatchDetailModal` (solo partidos propios elegibles), reutilizando `match-flyer-renderer.util.ts`.
  - Visualización de `currentWinStreak`, `bestWinStreak` y efectividad `%` en `details-player`, `portal-player-detail` y `player-match-history`.
  - Nuevo modal y utilitario Canvas `9:16` (`tournament-summary-renderer.util.ts`) para **Resumen del Torneo** en `TournamentWorkspace` (`ADMIN`/`STAFF`).

---

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner:
  - Racha actual + mejor racha histórica (Singles y Dobles, excluyendo `BYE`, `W.O.`/`RETIRED` cuentan).
  - Estadísticas generales unificadas (Singles + Dobles, excluyendo `BYE`) sincronizadas con todo el historial real ya jugado.
  - Flyers para jugadores con descarga directa sin campos editables de fecha/cancha (solo partidos propios, desde `Mis Partidos` y `MatchDetailModal`).
  - Resumen automático del torneo exclusivo `ADMIN`/`STAFF`, PNG `9:16` (`1080×1920`), con vista previa habilitada antes de marcar `COMPLETED`.
- [x] Sincronizado con Notion: https://app.notion.com/p/44639948fd448132876ac781a8bdbc4f?pvs=204
- [x] **Aprobado por el usuario (Gate 1)**.
