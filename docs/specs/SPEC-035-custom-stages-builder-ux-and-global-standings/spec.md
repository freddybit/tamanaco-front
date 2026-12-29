# [SPEC-035] Rediseño UX del Constructor de Fases Personalizadas (Sin Plantilla) y Tabla General del Torneo

- **Estado**: `Aprobado` (Gate 1 aprobado el 2026-12-28)
- **Fecha**: 2026-12-28
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44539948fd44814d8372f6e124d7f816?pvs=204 *(Nota: la propiedad de texto `Spec en Git` se omitió por quirk de validación MCP en nombres con espacios; la ruta exacta consta en el cuerpo de la página).*
- **Rama objetivo**: `feature/SPEC-035-custom-stages-builder-ux-and-global-standings`
- **Secuencia**: SPEC 2 de 3 (`SPEC-034` → `SPEC-035` → `SPEC-036`)
- **Dependencia**: `SPEC-034` (identidad visual base y estabilidad de Dobles)

---

## 1. Problema y Objetivo

El módulo de Torneos actual (`SPEC-020..022`) resuelve muy bien el caso rápido mediante plantillas predefinidas (`GROUPS_TO_KNOCKOUT`, `QUALY_TO_MAIN`, etc.), pero presenta dos limitaciones importantes para organizadores que gestionan competencias reales del Club Tamanaco:

1. **Crear fases personalizadas sin plantilla es confuso y poco descubrible**: el modal `+ Nueva fase` en `StagePipelineMap` solo pide `Nombre`, `Formato` y `Modo`, sin explicar qué implica cada formato o modo de control, sin permitir configurar las reglas de puntuación/clasificación (`stageConfig`) en el mismo flujo, sin guiar la asignación de inscritos ni explicar visualmente cómo conectar `source → target` en el DAG. Además, `StagePipelineMap` y `GroupsBoard` conservan estilos legados y glifos `✕` fuera del sistema `.ui-*` / `<app-icon>` (`SPEC-030`).
2. **Falta una Tabla General del Torneo (Global Standings)**: cuando un torneo tiene varios grupos (p. ej. Grupo A, Grupo B, Grupo C, Grupo D), hoy el organizador solo ve una tabla separada por cada grupo. **No existe una sola tabla unificada** donde todos los jugadores (Singles) o parejas (Dobles) aparezcan juntos y ordenados para poder comparar su rendimiento global lado a lado y decidir cruces manuales en fases posteriores (ej. el mejor 1ro contra el peor 2do, o armar el cuadro manualmente con criterios claros).

## 2. Alcance

### Incluido (In Scope)

1. **Rediseño UX del Constructor de Fases Personalizadas (Sin Plantilla) en `StagePipelineMap`**:
   - Reemplazar el modal mínimo de `+ Nueva fase` por un **flujo guiado / wizard paso a paso** (accesible con barra de progreso y botones *Anterior / Siguiente / Guardar*):
     - **Paso 1 — Datos, Formato y Modo**: nombre de fase, selector visual por tarjetas de **formato** (`ROUND_ROBIN`, `SINGLE_ELIMINATION`, `DOUBLE_ELIMINATION`, `SWISS`, `CUSTOM`) con descripción clara de cuándo usarlo, y selector visual de **modo de control** (`AUTO`, `SEMI_MANUAL`, `MANUAL`) explicando qué automatiza y qué permite editar manualmente.
     - **Paso 2 — Reglas de la fase (`stageConfig`) adaptadas al formato**:
       - En `ROUND_ROBIN`: cantidad de grupos, vueltas (1 o 2), clasificados por grupo, mejores 2dos/3ros, puntuación (V/D/WO+/WO-) y orden reordenable de criterios de desempate.
       - En `SINGLE_ELIMINATION` / `DOUBLE_ELIMINATION`: partido por 3er puesto (si aplica) y criterio de seeding en Dobles (`AVG`/`SUM`/`MANUAL`).
       - En `SWISS`: puntuación y criterios de desempate.
       - En `CUSTOM`: explicación clara de que el organizador creará partidos y cruces manualmente.
     - **Paso 3 — Participantes iniciales (opcional pero guiado)**: selector con buscador y botones rápidos (*Todos los inscritos*, *Ninguno / Asignar luego*, o selección individual) con indicador de *seed* opcional.
     - **Paso 4 — Conexiones DAG (`source → target`, opcional)**: si ya existen otras fases, permite conectar de dónde vienen o hacia dónde van los clasificados (`QUALIFIERS`, `BEST_RUNNERS_UP`, `LOSERS`, `MANUAL`), mostrando una **vista previa en lenguaje natural** (ej. *"Los clasificados de Fase de Grupos avanzan hacia Cuadro Principal"*) y validando ciclos antes de enviar.
   - **Edición de fases existentes**: abrir el mismo wizard/editor en modo edición para ajustar reglas, nombre o modo de control sin perder el contexto.
   - **Vista clara de conexiones y nodos DAG**: mejorar el mapa visual con etiquetas comprensibles de enlace (en lugar de códigos crudos), **empty state accionable** (`<app-empty-state>`) con dos rutas claras (*Usar plantilla rápida* vs *Crear fase personalizada paso a paso*), y mensajes comprensibles ante errores de ciclo o intentos de borrar fases con partidos jugados.
   - **Migración UI de `StagePipelineMap` y `GroupsBoard`**: usar tokens y componentes `.ui-*`, `<app-icon>`, `<app-skeleton>`, `<app-empty-state>` y `<app-error-state>` (`SPEC-030`), eliminando glifos `✕`, `↑`, `↓`.

2. **Tabla General del Torneo (Global Standings)**:
   - **¿Qué es en términos simples?** Es **una única tabla unificada** que reúne a todos los jugadores (Singles) o parejas (Dobles) que juegan en los distintos grupos de una fase (por ejemplo, juntar Grupo A + B + C + D en una sola lista) —o de todas las fases de grupos/suizo del torneo— mostrando su **Grupo de origen**, su **Posición dentro de su grupo** y todas sus estadísticas (PJ, PG, PP, Sets, Games, Diferencias, Puntos) para compararlos lado a lado y facilitar cruces manuales.
   - **Backend (`StandingsService` + `MatchesController`)**:
     - Nuevo endpoint autenticado `GET /tournaments/:tourKey/global-standings` (con query params opcionales: `stageKey` para ver la tabla unificada de una sola fase de grupos, y `normalizeByPlayed=true|false` para comparar por promedio por partido cuando los grupos tienen distinto número de integrantes).
     - **Ordenamiento fiel a las reglas del organizador**: aplica estrictamente los puntos (`pointsWin`, `pointsLoss`, `pointsWalkoverWin`, `pointsWalkoverLoss`) y el **orden exacto de desempates configurado/modificado por el organizador** en `stageConfig.tiebreakers` (`POINTS`, `WINS`, `HEAD_TO_HEAD`, `SETS_DIFF`, `GAMES_DIFF`, `SETS_WON`, `GAMES_WON`, `RANKING`, `MANUAL`).
     - Cuando compara participantes que pertenecen a **grupos distintos** y no se han enfrentado entre sí, el criterio `HEAD_TO_HEAD` se omite de forma natural y pasa al siguiente criterio configurado por el organizador (sin romper el orden ni inventar enfrentamientos).
     - Cuando se consulta consolidando **varias** fases de grupos/suizo del torneo, usa las reglas de la primera fase de grupos (o la que el organizador elija como referencia) y devuelve metadatos claros de qué `appliedTiebreakers` y `stageKeys` se usaron.
     - Funciona de forma idéntica para **Singles** y **Dobles**.
   - **Coexistencia obligatoria (tablas separadas + tabla conjunta)**: las **tablas separadas por grupo** (*Grupo A*, *Grupo B*, etc., con su matriz cruzada y partidos en `GroupsBoard`) **se mantienen intactas y visibles** — la Tabla General **nunca las reemplaza**. Ambas vistas conviven en el workspace mediante un selector claro dentro de *Fase de Grupos* (**Por grupo** / **Tabla General** / **Ver ambas**) y/o una pestaña dedicada **Tabla General** en `TournamentWorkspace`, permitiendo verlas por separado o juntas en la misma pantalla.
   - **Frontend (`tournament-workspace` + `groups-board` / nuevo componente `global-standings-table`)**:
     - Acceso claro desde `tournament-workspace` (nueva pestaña **Tabla General**) y selector de vista en `groups-board` (**Separadas por grupo** / **Tabla General** / **Ambas vistas**) para consultar las tablas separadas y la tabla unificada sin perder ninguna.
     - Selector de alcance (**Todas las fases de grupos/suizo** o una fase específica), toggle **Normalizar por partido jugado** (útil cuando un grupo tiene 3 jugadores y otro 4), indicador visible de las **reglas y orden de desempates aplicados** (con enlace rápido a modificarlos), y tabla `.ui-table` con columnas: `#`, `Participante`, `Grupo`, `Pos. Grupo`, `PJ`, `G-P`, `Sets (G-P / Dif)`, `Games (G-P / Dif)`, `Pts`, `Ranking`, `Clasif. / Empate`.
     - Respetar el color primario y estilo visual del torneo (`SPEC-034`).
   - Dejar el servicio backend `getGlobalStandings()` listo y reutilizable para la exportación PDF de **`SPEC-036`**.

### Excluido (Out of Scope)

- Cambios en el esquema DDL (`sql/`): se usan íntegramente `TournamentStage`, `TournamentStageLink`, `StageParticipation`, `Match`, `Set` y `stageConfig` JSONB.
- Exportación a PDF de tablas, Tabla General y llaves (`SPEC-036`).
- Arrastrar y soltar nodos en canvas libre (el layout topológico determinístico SVG actual se mantiene y se mejora en legibilidad).
- Incluir partidos de llaves de eliminación directa dentro de la Tabla General (queda enfocado en fases de grupos / liga / sistema suizo para no distorsionar estadísticas de fase clasificatoria).

## 3. Actores y Permisos (RBAC)

No se requieren nuevos permisos RBAC (se mantienen los **28 permisos existentes**).

| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| **`ADMIN`** | Crear/editar/conectar fases mediante el wizard (`tournaments:create`/`tournaments:update`/`tournaments:delete`), modificar reglas/desempates y consultar la Tabla General (`tournaments:read`) | — |
| **`STAFF`** | Mismas facultades operativas que `ADMIN` sobre fases, reglas y Tabla General | — |
| **`PLAYER`** | Sin acceso a wizard ni edición de fases | `403 Forbidden` en endpoints de gestión y `GET /tournaments/:tourKey/global-standings` (el acceso de `PLAYER` en solo lectura sigue acotado a `/tournaments/my-tournaments` de `tournaments:read_self`) |
| **No autenticado** | Ninguna | `401 Unauthorized` |

## 4. Historias de Usuario

- **HU-1**: Como `ADMIN` o `STAFF`, quiero crear una fase personalizada sin plantilla mediante un wizard guiado que me explique cada formato, modo y regla, para no perder tiempo adivinando qué configurar después.
- **HU-2**: Como `ADMIN` o `STAFF`, quiero asignar inscritos y conectar `source → target` dentro del mismo flujo (viendo una vista previa clara en español y errores comprensibles si intento crear un ciclo), para armar torneos no estándar sin errores.
- **HU-3**: Como `ADMIN` o `STAFF`, quiero consultar la **Tabla General del Torneo** para ver en una sola lista a todos los jugadores o parejas de todos los grupos ordenados según **mis propias reglas y desempates**, y así decidir fácilmente los cruces manuales de la siguiente fase.
- **HU-4**: Como `ADMIN` o `STAFF`, cuando tengo grupos de distinto tamaño (ej. un grupo de 3 y otro de 4), quiero activar la opción **Normalizar por partido jugado** para comparar el rendimiento global de manera justa.

## 5. Reglas de Negocio

1. **RN-1 (Validación de pasos en wizard)**: El paso 1 exige nombre (`1..100` caracteres), formato y modo válidos. No se permite avanzar al resumen/guardado con datos inválidos. Si falla la creación de un enlace DAG después de crear la fase, la UI informa con claridad que la fase fue creada y permite reintentar únicamente el enlace sin duplicar la fase.
2. **RN-2 (Prevención de ciclos DAG)**: Tanto el wizard en UI (deshabilitando opciones que formen ciclo o el mismo nodo) como el backend (`dag-validator.util.ts`) rechazan cualquier conexión `source → target` que introduzca un ciclo o auto-referencia con un mensaje claro en español (`400 Bad Request`).
3. **RN-3 (Reglas adaptadas por formato)**: El wizard oculta o desactiva parámetros irrelevantes según el formato elegido (p. ej. `groupCount` solo aplica en `ROUND_ROBIN`; `hasThirdPlaceMatch` solo en `SINGLE_ELIMINATION`).
4. **RN-4 (Cálculo de Tabla General fiel al organizador)**: `StandingsService.getGlobalStandings()` reutiliza los puntos y el arreglo `stageConfig.tiebreakers` definidos por el organizador en la fase correspondiente. Cualquier cambio del organizador en puntos o en el orden de desempates se refleja de inmediato al recargar la Tabla General.
5. **RN-5 (Tratamiento de `HEAD_TO_HEAD` entre grupos distintos)**: Si un empate global involucra participantes que pertenecen a grupos diferentes (0 partidos directos entre todo el subconjunto empatado), `HEAD_TO_HEAD` no altera el orden y cede la evaluación al siguiente criterio en `stageConfig.tiebreakers`. Si todos los empatados sí jugaron entre sí (mismo grupo), `HEAD_TO_HEAD` sí aplica normalmente.
6. **RN-6 (Normalización opcional por partido jugado)**: Con `normalizeByPlayed=true`, los criterios comparativos `POINTS`, `SETS_DIFF`, `GAMES_DIFF`, `SETS_WON`, `GAMES_WON` y `WINS` se dividen por `played` (si `played === 0`, el valor es `0` para evitar división por cero), manteniendo visibles tanto los totales brutos como el indicador de promedio por partido (`Pts/PJ`).
7. **RN-7 (Compatibilidad Singles y Dobles)**: La Tabla General identifica cada fila por `participationKey`, mostrando el nombre completo del jugador (Singles) o de ambos integrantes de la pareja (Dobles), sin mezclar criterios entre modalidades.
8. **RN-8 (Alcance de fases en Tabla General)**: Por defecto incluye únicamente fases raíz de formato `ROUND_ROBIN` o `SWISS` (y sus sub-grupos). Si el torneo no tiene fases de ese tipo todavía, el endpoint retorna `rows: []` con `200 OK` y la UI muestra un `<app-empty-state>` accionable.
9. **RN-9 (Coexistencia de tablas separadas y tabla conjunta)**: La Tabla General es **aditiva** y jamás reemplaza las tablas individuales por grupo (`Grupo A`, `Grupo B`, etc.) ni su matriz cruzada ni lista de partidos. El organizador debe poder visualizar tanto las tablas separadas como la tabla conjunta (y la opción **Ambas** en la misma vista de *Fase de Grupos*).

## 6. Criterios de Aceptación (Given / When / Then)

### Escenario 1: Creación guiada de fase personalizada sin plantilla (flujo completo)
- **Given** un `ADMIN` o `STAFF` en la pestaña **Mapa de Fases** de un torneo sin fases
- **When** elige **Crear fase personalizada**, completa Paso 1 (`"Liga Inicial"`, `ROUND_ROBIN`, `SEMI_MANUAL`), Paso 2 (3 grupos, 2 clasificados/grupo, orden de desempate personalizado), Paso 3 (selecciona *Todos los inscritos*) y guarda
- **Then** la fase se crea con su `stageConfig` exacto, los inscritos quedan asignados en `StageParticipation`, el modal se cierra con un `ToastService.success` y el mapa DAG muestra el nuevo nodo.

### Escenario 2: Conexión `source → target` y rechazo comprensible de ciclo
- **Given** dos fases `Fase A → Fase B` ya conectadas en el DAG
- **When** el organizador intenta conectar `Fase B → Fase A` desde el constructor
- **Then** la UI advierte en lenguaje claro que la conexión crearía un ciclo (y si se envía igual a la API, `POST /tournaments/:tourKey/stages/links` responde `400 Bad Request` con mensaje legible sin dejar estados corruptos).

### Escenario 3: Coexistencia de tablas separadas por grupo y Tabla General unificada
- **Given** una fase `ROUND_ROBIN` con `Grupo A` y `Grupo B` finalizados, donde el organizador configuró `tiebreakers: ['POINTS', 'GAMES_DIFF', 'SETS_DIFF']`
- **When** el organizador abre *Fase de Grupos* o la pestaña **Tabla General** (`GET /tournaments/:tourKey/global-standings`)
- **Then** conserva completamente visibles las tablas separadas de `Grupo A` y `Grupo B` (con matriz cruzada y partidos) y, sin reemplazarlas, puede consultar también la **Tabla General** unificada (o **Ver ambas** en la misma pantalla) ordenada primero por `POINTS` y luego por `GAMES_DIFF`, mostrando `Grupo`, `Pos. Grupo`, `PJ`, `G-P`, `Sets`, `Games` y `Pts`.

### Escenario 4: Cambio dinámico del orden de desempates en Tabla General
- **Given** dos participantes de distintos grupos empatados en puntos, donde `P1` tiene mejor `SETS_DIFF` y `P2` tiene mejor `GAMES_DIFF`
- **When** el organizador cambia el orden de desempates poniendo `GAMES_DIFF` antes que `SETS_DIFF` y vuelve a consultar la Tabla General
- **Then** `P2` pasa automáticamente por encima de `P1` en la Tabla General sin modificar ningún partido.

### Escenario 5: Normalización por partido jugado con grupos de distinto tamaño
- **Given** `Grupo A` (4 participantes, 3 partidos jugados c/u) y `Grupo B` (3 participantes, 2 partidos jugados c/u) donde un participante de `Grupo B` ganó 2/2 (`6 pts`, `3.00 pts/PJ`) y uno de `Grupo A` ganó 2/3 (`7 pts`, `2.33 pts/PJ`)
- **When** el organizador activa **Normalizar por partido jugado** (`normalizeByPlayed=true`)
- **Then** el participante de `Grupo B` (`3.00 pts/PJ`) se posiciona por encima del de `Grupo A` (`2.33 pts/PJ`), y la tabla muestra claramente la columna `Pts/PJ` y los totales reales.

### Escenario 6: Tabla General en torneo Dobles y torneo sin fases de grupos
- **Given** un torneo `DOUBLES` con grupos y otro torneo que solo tiene `SINGLE_ELIMINATION`
- **When** se consulta `GET /tournaments/:tourKey/global-standings` en ambos
- **Then** el de Dobles lista correctamente cada pareja (`Jugador 1 / Jugador 2`) con sus métricas; el de solo eliminación retorna `200 OK` con `rows: []` y la UI muestra un `<app-empty-state>` invitando a crear una fase de grupos.

### Escenario 7: Protección RBAC para `PLAYER`
- **Given** un usuario autenticado con rol `PLAYER`
- **When** llama `GET /tournaments/:tourKey/global-standings`
- **Then** el backend responde `403 Forbidden`.

## 7. Impacto Estimado por Capa

- **BD (`sql/`)**: **sin cambios** (se reutiliza el esquema de `SPEC-034`).
- **Backend (`api-tamanaco/`)**:
  - `src/tournaments/dto/global-standings-query.dto.ts` (o dentro de `match-result.dto.ts`): validación de `stageKey` y `normalizeByPlayed`.
  - `src/tournaments/services/standings.service.ts` + `standings.service.spec.ts`: nuevo método `getGlobalStandings()` reutilizando `rankRows()` con soporte de `normalizeByPlayed` y salto seguro de `HEAD_TO_HEAD` entre grupos distintos.
  - `src/tournaments/controllers/matches.controller.ts`: nuevo endpoint `GET /tournaments/:tourKey/global-standings` (`tournaments:read`).
  - `src/tournaments/interfaces/tournament.interfaces.ts`: tipos `GlobalStandingRowDto` / `GlobalStandingsResponseDto`.
- **Frontend (`front-tamanaco/`)**:
  - `src/app/features/tournaments/components/stage-wizard-modal/` (nuevo componente wizard paso a paso).
  - `src/app/features/tournaments/components/stage-pipeline-map/`: integración del wizard, mejoras de legibilidad DAG y migración completa a `.ui-*`/`<app-icon>`.
  - `src/app/features/tournaments/components/groups-board/`: migración a `.ui-*`/`<app-icon>` y acceso rápido a Tabla General.
  - `src/app/features/tournaments/components/global-standings-table/` (nuevo componente reutilizable con filtros, toggle de normalización y desempates visibles).
  - `src/app/features/tournaments/pages/tournament-workspace/`: nueva pestaña **Tabla General** y conexión con el servicio.
  - Pruebas Vitest para el wizard y la tabla general.

## 8. Preguntas Abiertas y Aprobación (Gate 1)

- [x] Todas las decisiones de negocio confirmadas con el Product Owner (wizard sin plantilla + Tabla General unificada respetando las reglas modificables del organizador).
- [x] Sincronizado con Notion (`Pendiente Gate 1`): https://app.notion.com/p/44539948fd44814d8372f6e124d7f816?pvs=204
- [x] **Aprobado por el usuario (Gate 1)** para pasar a Equipo 2 (`team-2-design`).
