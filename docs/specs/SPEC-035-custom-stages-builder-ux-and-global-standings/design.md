# [DESIGN-035] Diseño Técnico — Rediseño UX del Constructor de Fases Personalizadas (Sin Plantilla) y Tabla General del Torneo

- **Spec asociado**: `docs/specs/SPEC-035-custom-stages-builder-ux-and-global-standings/spec.md`
- **Estado**: `Aprobado` (Gate 2 aprobado el 2026-12-29)
- **Fecha**: 2026-12-29
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0003-tournaments-dag-engine-and-bracket-architecture.md`, `docs/adr/0007-frontend-design-system-and-inline-lucide-icons.md` *(no se requiere un nuevo ADR; extiende el motor DAG de Torneos y el sistema de diseño `.ui-*`/`<app-icon>`)*
- **Rama objetivo (post Gate 2)**: `feature/SPEC-035-custom-stages-builder-ux-and-global-standings` *(desde `dev` tras merge de PR #20 de `SPEC-034`)*

---

## 1. Arquitectura General y Flujo

`SPEC-035` evoluciona el módulo de **Torneos** en dos frentes cohesivos sin alterar el esquema de base de datos:

1. **Constructor guiado de fases personalizadas (`StageWizardModal`) + mapa DAG mejorado (`StagePipelineMap`)**:
   - Reemplaza el modal mínimo de `+ Nueva fase` por un **wizard paso a paso de 4 pasos** (modo creación y modo edición) que orquesta los endpoints REST ya existentes (`POST /stages`, `PATCH /stages/:stageKey`, `POST /stages/:stageKey/participants`, `POST /stages/links`).
   - Incorpora validación anti-ciclo en cliente (`dag-cycle.util.ts`, espejo puro de `dag-validator.util.ts`) para advertir y prevenir ciclos `source → target` antes de llamar a la API (`RN-2`), junto con resiliencia ante fallos parciales si la fase se creó pero falló un enlace (`RN-1`).
   - Migra `StagePipelineMap` y `GroupsBoard` al sistema de diseño `.ui-*` + `<app-icon>` (`SPEC-030` / `ADR-0007`), eliminando glifos `✕`, `↑`, `↓` y bajando ambos archivos CSS bajo el presupuesto de advertencia de **`4.00 kB`**.

2. **Tabla General del Torneo (`StandingsService.getGlobalStandings` + `GlobalStandingsTable`) con coexistencia obligatoria (`RN-9`)**:
   - Añade el endpoint autenticado `GET /tournaments/:tourKey/global-standings` (`tournaments:read`) sobre `StandingsService`, reutilizando los puntos y el orden exacto de `stageConfig.tiebreakers` definidos por el organizador, con soporte opcional de normalización por partido jugado (`normalizeByPlayed=true`) y omisión segura de `HEAD_TO_HEAD` entre grupos distintos (`RN-5`).
   - **Coexistencia estricta**: las tablas individuales por grupo (`Grupo A`, `Grupo B`, matriz cruzada, `Swap`, `Desempate manual` y pills de partidos en `GroupsBoard`) se mantienen **100% intactas y visibles**. En `GroupsBoard` se agrega un selector de 3 modos (**Por grupo** | **Tabla General** | **Ambas vistas**), y en `TournamentWorkspace` se añade una pestaña dedicada **Tabla General** (`'global-standings'`).
   - El método `StandingsService.getGlobalStandings()` queda diseñado como fuente de datos única y reutilizable para los PDFs institucionales de **`SPEC-036`**.

### Flujo 1 — Wizard de Fases Personalizadas (`StageWizardModal`) y Resiliencia ante Fallo Parcial

```mermaid
sequenceDiagram
    participant U as "ADMIN / STAFF"
    participant W as "StageWizardModal (4 pasos)"
    participant DAG as "dag-cycle.util.ts"
    participant API as "StagesController / StagesService"
    participant DB as "PostgreSQL"

    U->>W: Completa Paso 1 (Nombre, Formato, Modo)
    U->>W: Completa Paso 2 (Reglas stageConfig por formato)
    U->>W: Completa Paso 3 (Participantes y seeds)
    U->>W: Configura Paso 4 (Enlaces source → target)
    W->>DAG: wouldCreateCycle(existingLinks, src, dst)
    DAG-->>W: Habilita o deshabilita opciones con aviso claro
    U->>W: Confirmar y Guardar
    W->>API: POST /tournaments/:tourKey/stages
    API->>DB: INSERT TournamentStage (stageConfig JSONB)
    DB-->>API: stage (tournamentStageKey)
    API-->>W: 201 Created
    opt Hay participantes seleccionados
        W->>API: POST /tournaments/:tourKey/stages/:stageKey/participants
        API->>DB: INSERT/UPSERT StageParticipation
        API-->>W: 201 Created
    end
    opt Hay enlaces DAG seleccionados
        W->>API: POST /tournaments/:tourKey/stages/links
        alt Enlace válido
            API->>DB: INSERT TournamentStageLink
            API-->>W: 201 Created
            W-->>U: Toast success + cierra modal + recarga mapa DAG
        else Error 400 (ciclo / enlace inválido)
            API-->>W: 400 Bad Request
            W-->>U: Conserva createdStageKey y permite reintentar solo el enlace (sin duplicar fase)
        end
    end
```

### Flujo 2 — Tabla General del Torneo (`GlobalStandings`) y Coexistencia con Tablas por Grupo

```mermaid
sequenceDiagram
    participant U as "ADMIN / STAFF"
    participant WS as "TournamentWorkspace / GroupsBoard"
    participant GST as "GlobalStandingsTable"
    participant API as "MatchesController / StandingsService"
    participant DB as "PostgreSQL"

    U->>WS: Elige pestaña "Tabla General" o modo "Ambas vistas"
    par Tablas separadas intactas
        WS->>API: GET /tournaments/:tourKey/stages/:stageKey/standings
        API-->>WS: StageStandings (Grupo A, Grupo B, ...)
    and Tabla General unificada
        WS->>GST: Renderiza con (tourKey, stageKey?, reloadToken)
        GST->>API: GET /tournaments/:tourKey/global-standings?stageKey=&normalizeByPlayed=
        API->>DB: Carga Tournament, Stages (ROUND_ROBIN/SWISS), Participations, Matches, Sets
        DB-->>API: Entidades
        API->>API: Calcula posiciones por grupo -> agrega por participationKey -> rankRows(strictCrossGroupH2H, normalizeByPlayed)
        API-->>GST: 200 GlobalStandingsResponseDto
        GST-->>U: Tabla .ui-table + desempates aplicados + Pts/PJ (si aplica)
    end
    opt Organizador cambia orden de desempates
        U->>GST: Click "Modificar reglas"
        GST->>WS: Emite editRules(referenceStageKey)
        WS->>API: PATCH /tournaments/:tourKey/stages/:stageKey (stageConfig.tiebreakers)
        API-->>WS: 200 OK
        WS->>GST: Incrementa reloadToken -> recarga inmediata de ambas vistas
    end
```

---

## 2. Diseño de Base de Datos (`sql/`)

- **Cambios en `sql/create.sql`**: **ninguno**.
- **Cambios en `sql/alter.sql`**: **ninguno**.
- **Cambios en `sql/drop.sql` / `sql/insert-*.sql`**: **ninguno**.
- **Impacto en entidades TypeORM**: **ninguno**.
- **Totales vigentes**: se mantienen **40 tablas, 57 FKs y 28 permisos RBAC**.

### Tablas y columnas existentes reutilizadas (solo lectura/escritura vía API actual)

| Tabla | Uso en `SPEC-035` |
| :--- | :--- |
| `TournamentStage` | `tournamentStageKey`, `stageName`, `format`, `controlMode`, `status`, `stageOrder`, `tournamentStage_tournamentStageKey` (sub-grupos) y `stageConfig` JSONB (`groupCount`, `roundsPerPair`, `advanceCount`, `bestRunnersUpCount`, `hasThirdPlaceMatch`, `doublesSeedingMode`, `pointsWin`, `pointsLoss`, `pointsWalkoverWin`, `pointsWalkoverLoss`, `tiebreakers`). |
| `TournamentStageLink` | `stageLinkKey`, `sourceStageKey`, `targetStageKey`, `linkType`, `linkRule` JSONB. |
| `StageParticipation` | `Participation_parKey`, `TournamentStage_tournamentStageKey`, `seedNumber`, `entryType`, `manualSlot`, `manualTiebreakRank`. |
| `Participation` | Arco XOR (`Player_profileKey` vs `Double_doubleKey`) para etiquetar Singles y Dobles sin mezclar criterios (`RN-7`). |
| `Match` / `PlayerMatch` / `Set` / `RecordStatusMatch` | Cálculo de partidos terminales (`COMPLETED`, `WALKOVER`, `RETIRED`; excluye `BYE`), sets y games. |

---

## 3. Contratos de API Backend (`api-tamanaco/`)

### Endpoints

| Método | Ruta | Auth / Permiso | Query / Request DTO | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **GET** *(nuevo)* | `/tournaments/:tourKey/global-standings` | `@RequirePermissions('tournaments:read')` | `GlobalStandingsQueryDto` (`stageKey?`, `normalizeByPlayed?`) | `GlobalStandingsResponseDto` | `200`, `400`, `401`, `403`, `404` |
| POST *(reusado)* | `/tournaments/:tourKey/stages` | `tournaments:create` | `CreateStageDto` | `TournamentStage` | `201`, `400`, `401`, `403`, `404` |
| PATCH *(reusado)* | `/tournaments/:tourKey/stages/:stageKey` | `tournaments:update` | `UpdateStageDto` | `TournamentStage` | `200`, `400`, `401`, `403`, `404` |
| POST *(reusado)* | `/tournaments/:tourKey/stages/:stageKey/participants` | `tournaments:update` | `AssignStageParticipantsDto` | Participantes asignados | `201`, `400`, `401`, `403`, `404` |
| POST *(reusado)* | `/tournaments/:tourKey/stages/links` | `tournaments:create` | `CreateStageLinkDto` | `TournamentStageLink` | `201`, `400`, `401`, `403`, `404`, `409` |
| DELETE *(reusado)* | `/tournaments/:tourKey/stages/links/:linkKey` | `tournaments:delete` | — | Resultado | `200`, `401`, `403`, `404` |

> **RBAC (`SPEC-035`)**: `ADMIN` y `STAFF` tienen `tournaments:read` (`200 OK`); `PLAYER` recibe **`403 Forbidden`**; usuario sin JWT recibe **`401 Unauthorized`**.

### Nuevo DTO de consulta — `api-tamanaco/src/tournaments/dto/global-standings-query.dto.ts`

```ts
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';

export class GlobalStandingsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  stageKey?: number;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    return value;
  })
  @IsBoolean()
  normalizeByPlayed?: boolean;
}
```

- Bajo el `ValidationPipe` global (`whitelist: true, forbidNonWhitelisted: true`), cualquier query param desconocido (p. ej. `?foo=bar`) o tipo inválido (p. ej. `?normalizeByPlayed=maybe` o `?stageKey=0`) retorna **`400 Bad Request`**.

### Nuevas interfaces — `api-tamanaco/src/tournaments/interfaces/tournament.interfaces.ts`

```ts
export interface GlobalStandingGroupRef {
  stageKey: number;
  stageName: string;
  groupStageKey: number;
  groupName: string;
  groupPosition: number;
}

export interface GlobalStandingRowDto extends StandingRowDto {
  groupPosition: number;
  stageKey: number;
  stageName: string;
  groupsSummary?: GlobalStandingGroupRef[];
  pointsPerMatch: number;
  setsDiffPerMatch: number;
  gamesDiffPerMatch: number;
}

export interface GlobalStandingsResponseDto {
  tourKey: number;
  tourName: string;
  modality: TournamentModality;
  scope: 'ALL_GROUP_STAGES' | 'SINGLE_STAGE';
  stageKeys: number[];
  availableStages: Array<{
    stageKey: number;
    stageName: string;
    format: 'ROUND_ROBIN' | 'SWISS';
  }>;
  referenceStageKey: number | null;
  referenceStageName: string | null;
  normalizeByPlayed: boolean;
  appliedTiebreakers: TiebreakerCriterion[];
  appliedPoints: {
    pointsWin: number;
    pointsLoss: number;
    pointsWalkoverWin: number;
    pointsWalkoverLoss: number;
  };
  rows: GlobalStandingRowDto[];
}
```

### Algoritmo exacto en `StandingsService` (`api-tamanaco/src/tournaments/services/standings.service.ts`)

1. **Extensión retrocompatible de `metricValue(row, criterion, normalizeByPlayed = false)`**:
   - Helper `perMatch(value: number, played: number): number`: si `played <= 0` retorna `0`; si no, `Math.round((value / played) * 1_000_000) / 1_000_000` (6 decimales en la clave de ordenamiento para evitar ruido de punto flotante).
   - Cuando `normalizeByPlayed === true`, divide por `row.played` los criterios: `POINTS`, `WINS`, `SETS_DIFF`, `GAMES_DIFF`, `SETS_WON`, `GAMES_WON`.
   - `RANKING` y `MANUAL` **nunca** se dividen por `played`.

2. **Extensión retrocompatible de `rankRows(rows, matches, cfg, options?)`**:
   - Firma: `rankRows(rows: StandingRowDto[], matches: MatchSummaryForStandings[], cfg: Required<StageConfig>, options?: { normalizeByPlayed?: boolean; strictCrossGroupH2H?: boolean }): StandingRowDto[]`.
   - Cuando `strictCrossGroupH2H === true` y `criterion === 'HEAD_TO_HEAD'`:
     - **Empate de 2**: aplica H2H solo si existe al menos 1 partido directo en `h2hMatches` (`h2hMatches.length > 0`). Si nunca jugaron entre sí (distintos grupos), omite `HEAD_TO_HEAD` y continúa con `criterionIdx + 1`.
     - **Empate de 3+**: verifica que todos los participantes del subconjunto pertenezcan al mismo `groupStageKey` **o** que cada par distinto `(i, j)` dentro de `subset` tenga al menos un partido directo en `h2hMatches`. Si falta algún cruce (empate inter-grupos parcial), omite `HEAD_TO_HEAD` limpiamente y cede la evaluación a `criterionIdx + 1` (`RN-5`).
   - Las llamadas existentes de `getStageStandings()` mantienen el comportamiento exacto por defecto (`normalizeByPlayed: false`, `strictCrossGroupH2H: false`).

3. **Nuevo método `getGlobalStandings(tourKey: number, options?: { stageKey?: number; normalizeByPlayed?: boolean }): Promise<GlobalStandingsResponseDto>`**:
   - Verifica que `Tournament` exista (`404 NotFoundException` si no).
   - Obtiene todas las fases raíz del torneo (`tournamentStage_tournamentStageKey IS NULL`) con formato `ROUND_ROBIN` o `SWISS`, ordenadas por `stageOrder ASC, tournamentStageKey ASC`, construyendo `availableStages`.
   - Si se envía `stageKey`:
     - Busca la fase en el torneo (`404` si no existe o pertenece a otro torneo).
     - Valida que sea fase raíz de formato `ROUND_ROBIN` o `SWISS` (`400 BadRequestException` con mensaje claro en español si es eliminación directa o sub-grupo).
     - `scope = 'SINGLE_STAGE'`, `targetStages = [selectedStage]`.
   - Si no se envía `stageKey`:
     - `scope = 'ALL_GROUP_STAGES'`, `targetStages = availableStages`.
   - Si `targetStages.length === 0`: retorna `200 OK` con `rows: []`, `stageKeys: []`, `referenceStageKey: null`, `appliedTiebreakers: DEFAULT_TIEBREAKERS` y `appliedPoints` por defecto (`RN-8`).
   - Toma la primera fase de `targetStages` como `referenceStage` (su `stageConfig` define `appliedTiebreakers` y `appliedPoints`; si hay varias fases y se usa `normalizeByPlayed=false`, cada fase aporta sus partidos y el total de puntos se recalcula de forma consistente con `referenceCfg` para que la comparación sea justa).
   - Para cada fase de `targetStages`, reutiliza el cálculo de grupos (cargando sus `SubStages`, `StageParticipations`, `matches`, `sets`, `playerMatches`, `recordStatusMatches`) para obtener exactamente la misma `groupPosition`, `qualified` y `qualifiedVia` que muestran las tablas individuales.
   - Agrega/consolida por `participationKey`:
     - **1 sola fase (`SINGLE_STAGE`)**: relación 1:1 directa con su grupo y posición en grupo (`groupsSummary` opcional con 1 elemento).
     - **Varias fases (`ALL_GROUP_STAGES`)**: acumula `played`, `won`, `lost`, `walkoverWins`, `walkoverLosses`, `setsWon`, `setsLost`, `gamesWon`, `gamesLost`, `points` (según `referenceCfg`), conserva el `groupStageKey`/`groupName`/`groupPosition` de la fase más reciente en la que participó, y puebla `groupsSummary` con el historial por fase/grupo. `qualified` es `true` si calificó en la última fase; `manualTiebreakRank` se toma de la `referenceStage` (si existe) o la última fase donde tenga valor.
   - Ordena la lista consolidada con `this.rankRows(aggregated, allMatchSummaries, referenceCfg, { normalizeByPlayed, strictCrossGroupH2H: true })`.
   - Asigna `position = idx + 1` y calcula con redondeo a 2 decimales (evitando división por cero si `played === 0`):
     - `pointsPerMatch`: `played > 0 ? round2(points / played) : 0`
     - `setsDiffPerMatch`: `played > 0 ? round2(setsDiff / played) : 0`
     - `gamesDiffPerMatch`: `played > 0 ? round2(gamesDiff / played) : 0`
   - Compatibilidad **Singles y Dobles**: las etiquetas usan `formatParticipationLabel(participation)` (nombre completo del jugador o `Jugador 1 / Jugador 2`), garantizando `RN-7`.

### Endpoint en `MatchesController` (`api-tamanaco/src/tournaments/controllers/matches.controller.ts`)

```ts
@RequirePermissions('tournaments:read')
@Get('global-standings')
getGlobalStandings(
  @Param('tourKey', ParseIntPipe) tourKey: number,
  @Query() query: GlobalStandingsQueryDto,
) {
  return this.standingsService.getGlobalStandings(tourKey, {
    stageKey: query.stageKey,
    normalizeByPlayed: query.normalizeByPlayed,
  });
}
```

*(Sin colisiones de ruta: `@Controller('tournaments/:tourKey')` solo define `matches/...` y `stages/...`.)*

---

## 4. Diseño Frontend (`front-tamanaco/`)

### Rutas y RenderMode
- **0 rutas nuevas**: toda la funcionalidad vive dentro de `/backoffice/tournaments/:id` (`RenderMode.Client`).

### Sistema de Diseño e Iconos (`SPEC-030` / `ADR-0007`)
- **`front-tamanaco/src/app/shared/ui/atoms/app-icon/icon-registry.ts`**: añadir el icono `'chevron-up'` (necesario para reemplazar el glifo `↑` en el reordenamiento de criterios de desempate; `'chevron-down'` ya existe):
  ```ts
  'chevron-up': [{ tag: 'path', d: 'm18 15-6-6-6 6' }],
  ```
- **Presupuesto estricto de CSS (`< 4.00 kB` por componente)**:
  - `stage-wizard-modal.css` (nuevo): objetivo **`< 3.80 kB`** (apoyándose en `.ui-btn`, `.ui-input`, `.ui-badge`, `.ui-field`).
  - `global-standings-table.css` (nuevo): objetivo **`< 3.50 kB`** (apoyándose en `.ui-table-card`, `.ui-table-scroll`, `.ui-table`, `.ui-badge`).
  - `stage-pipeline-map.css` (refactorizado de `4.33 kB`): objetivo **`< 3.80 kB`**.
  - `groups-board.css` (refactorizado de `4.74 kB`): objetivo **`< 3.90 kB`**.

### Modelos y Servicio
- **`front-tamanaco/src/app/features/tournaments/models/tournament.model.ts`**: añadir `GlobalStandingGroupRef`, `GlobalStandingRow` y `GlobalStandingsResponse` (espejo 1:1 de las interfaces backend).
- **`front-tamanaco/src/app/features/tournaments/services/tournaments.service.ts`**:
  - Añadir `getGlobalStandings(tourKey: number, options?: { stageKey?: number | null; normalizeByPlayed?: boolean }): Observable<GlobalStandingsResponse>`.
  - Tipar el retorno de `createStage()` con `{ tournamentStageKey: number; stageName: string; ... }` para encadenar de forma segura Paso 3 y Paso 4 en `StageWizardModal`.

### Utilidades puras
- **`front-tamanaco/src/app/features/tournaments/utils/dag-cycle.util.ts`** *(nuevo)*:
  - `wouldCreateCycle(edges, sourceStageKey, targetStageKey): boolean` (DFS puro idéntico al backend).
  - `wouldDuplicateLink(edges, sourceStageKey, targetStageKey): boolean`.
  - `describeLinkNaturalLanguage(sourceName, targetName, linkType): string` (ej. *"Los clasificados de Fase de Grupos avanzan hacia Cuadro Principal"*).
- **`front-tamanaco/src/app/features/tournaments/utils/tournament-labels.util.ts`** *(extensión)*:
  - `STAGE_FORMAT_META`: `{ format, label, shortDescription, bestFor, icon }[]` para las tarjetas del Paso 1 del wizard.
  - `CONTROL_MODE_META`: `{ mode, label, description, icon }[]` (`AUTO`, `SEMI_MANUAL`, `MANUAL`).
  - `LINK_TYPE_LABELS`: `{ QUALIFIERS: 'Clasificados', BEST_RUNNERS_UP: 'Mejores 2°/3°', LOSERS: 'Consolación', MANUAL: 'Manual' }`.
  - `ALL_TIEBREAKER_OPTIONS`: los 9 criterios permitidos (`ALLOWED_TIEBREAKERS`) para permitir añadir/quitar/reordenar en Paso 2 y en el modal de reglas.

### Componentes nuevos

1. **`StageWizardModal`** (`front-tamanaco/src/app/features/tournaments/components/stage-wizard-modal/`)
   - Inputs: `open`, `mode` (`'create' | 'edit'`), `tourKey`, `editingStage` (`TournamentStageNode | null`), `existingStages`, `existingLinks`, `participations`.
   - Outputs: `closed`, `saved`.
   - Contenedor: `<app-finance-modal size="lg">` con barra de progreso de 4 pasos (en `mode === 'edit'` permite saltar directamente entre pasos editables: Paso 1 *Datos/Formato/Modo*, Paso 2 *Reglas* y Paso 4 *Conexiones* —o los 4 pasos indicando cuáles ya existen—).
   - **Paso 1 — Datos, Formato y Modo**: `stageName` (1..100 chars), selector visual por tarjetas de formato (`STAGE_FORMAT_META`) y selector visual de modo de control (`CONTROL_MODE_META`).
   - **Paso 2 — Reglas (`stageConfig`) adaptadas al formato (`RN-3`)**:
     - `ROUND_ROBIN`: `groupCount`, `roundsPerPair` (1 o 2), `advanceCount`, `bestRunnersUpCount`, `pointsWin`/`pointsLoss`/`pointsWalkoverWin`/`pointsWalkoverLoss`, lista reordenable de `tiebreakers` (con iconos `chevron-up` / `chevron-down`).
     - `SINGLE_ELIMINATION`: `hasThirdPlaceMatch`, `doublesSeedingMode` (`AVG`/`SUM`/`MANUAL`).
     - `DOUBLE_ELIMINATION`: `includeConsolation`, `doublesSeedingMode`.
     - `SWISS`: puntuación y lista reordenable de `tiebreakers`.
     - `CUSTOM`: nota informativa clara explicando que los cruces y partidos se crearán manualmente.
   - **Paso 3 — Participantes iniciales** *(en modo creación)*: buscador por nombre/cédula, botones rápidos **Todos los inscritos** y **Ninguno (asignar luego)**, checkbox por participante y campo opcional `seedNumber`.
   - **Paso 4 — Conexiones DAG (`source → target`, opcional)**: lista de enlaces propuestos (entrantes *← desde otra fase* o salientes *→ hacia otra fase*) con selector `linkType`, **vista previa en lenguaje natural** (`describeLinkNaturalLanguage`) y bloqueo/advertencia inline si `wouldCreateCycle()` o `wouldDuplicateLink()` es `true` (`RN-2`).
   - **Resiliencia ante fallo parcial (`RN-1`)**: si `POST /stages` tiene éxito pero falla `POST /stages/links` (o `/participants`), el modal guarda `createdStageKey` en un signal, muestra alerta clara (`"La fase '<nombre>' fue creada, pero falló una conexión..."`) y transforma el botón primario en **Reintentar enlaces pendientes** / **Cerrar y ver mapa**, sin volver a invocar `POST /stages`.

2. **`GlobalStandingsTable`** (`front-tamanaco/src/app/features/tournaments/components/global-standings-table/`)
   - Inputs: `tourKey`, `tournament` (`TournamentDetail | null`), `lockedStageKey` (`number | null`, usado cuando se embebe dentro de `GroupsBoard` en modo *Tabla General* / *Ambas vistas*), `reloadToken` (`number`), `showScopeSelector` (`boolean`, default `true`).
   - Outputs: `editRules` (`number` — `stageKey` de referencia).
   - Controles superiores:
     - Selector de alcance (*Todas las fases de grupos/suizo* o fase específica) cuando `showScopeSelector && lockedStageKey == null`.
     - Toggle/checkbox **Normalizar por partido jugado** (`normalizeByPlayed`, `RN-6`).
     - Franja informativa visible con `appliedTiebreakers` numerados (p. ej. `1. Puntos · 2. H2H · 3. Dif. Sets · 4. Dif. Games`), resumen de puntos (`V/D/WO+/WO-`), nota breve *"H2H se omite entre grupos distintos"* cuando `HEAD_TO_HEAD` está activo, y botón **Modificar reglas** (que emite `editRules(referenceStageKey)`).
   - Tabla `.ui-table-card > .ui-table-scroll > .ui-table` con columnas: `#`, `Participante`, `Grupo` *(+ chip historial si multi-fase)*, `Pos. Grupo`, `PJ`, `G-P`, `Sets (G-P / Dif)`, `Games (G-P / Dif)`, `Pts`, `Pts/PJ` *(mostrada cuando `normalizeByPlayed()` es `true`)*, `Ranking`, `Estado` (`.ui-badge` para `Clasif.`, `M2°`, `Empate`).
   - Tematización: aplica `[style]="buildThemeVars(tournament)"` en el borde/acento del encabezado manteniendo contraste **WCAG 2.1** (`SPEC-034`).
   - Estados completos: `<app-skeleton variant="table">`, `<app-error-state (retry)="load()">` y `<app-empty-state>` accionable (`"Sin fases de grupos o sistema suizo"`).

### Componentes refactorizados

3. **`StagePipelineMap`** (`components/stage-pipeline-map/`)
   - Elimina `stageForm` legado y lo sustituye por `<app-stage-wizard-modal>` (modo `'create'` y modo `'edit'`).
   - Añade botón **Editar** (`<app-icon name="pencil">`) en cada nodo del mapa DAG.
   - Reemplaza `.empty-card` por `<app-empty-state>` con **doble acción**: *Aplicar plantilla rápida* (`sparkles`) y *Crear fase personalizada* (`plus`).
   - Mejora `links-strip` usando `LINK_TYPE_LABELS[l.linkType]` (en vez de códigos crudos) y `<app-icon name="x">`.
   - En el modal `+ Conectar fases`, valida `wouldCreateCycle()` en tiempo real, deshabilita combinaciones cíclicas y muestra aviso comprensible en español + `describeLinkNaturalLanguage()`.
   - Migra botones, alertas, modales y badges a `.ui-*` + `<app-icon>`, eliminando todos los glifos `✕`.

4. **`GroupsBoard`** (`components/groups-board/`)
   - Inputs nuevos: `tournament` (`TournamentDetail | null`), `reloadToken` (`number`), `openRulesRequest` (`{ stageKey: number; seq: number } | null`).
   - Outputs nuevos: `rulesUpdated` (`void`).
   - Añade selector segmentado de **3 modos de vista** (`standingsViewMode = signal<'groups' | 'global' | 'both'>('groups')`):
     - **`Por grupo`**: tablas separadas (`Grupo A`, `Grupo B`, matriz cruzada, `Swap`, `Desempate manual`, pills de partidos).
     - **`Tabla General`**: `<app-global-standings-table>` acotado a `currentStage()?.tournamentStageKey`.
     - **`Ambas vistas`**: muestra las **tablas separadas por grupo** y la **Tabla General unificada** simultáneamente en la misma pantalla (`RN-9`).
   - Migra `↑`/`↓` a `<app-icon name="chevron-up">` / `<app-icon name="chevron-down">`, y migra estilos a `.ui-*`, `<app-skeleton>`, `<app-empty-state>` y `<app-error-state>` (`groups-board.css < 4.00 kB`).
   - `effect()` sobre `openRulesRequest`: al venir desde el botón **Modificar reglas** de la pestaña *Tabla General*, selecciona la fase y abre automáticamente `configModalOpen`.

5. **`TournamentWorkspace`** (`pages/tournament-workspace/`)
   - Añade pestaña `'global-standings'` (**Tabla General**) en `activeTab` (entre *Fase de Grupos* y *Árbol de Llaves (SVG)*).
   - Añade `reloadCounter = signal(0)` (se incrementa tras `reloadAll()` y tras cambios de reglas/resultados) para refrescar `<app-global-standings-table>`.
   - Añade `openRulesRequest = signal<{ stageKey: number; seq: number } | null>(null)` y handler `onEditGroupRules(stageKey)` que cambia a `'groups'` y dispara la apertura del modal de reglas.

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)

### Estáticas y build
- `node .agents/scripts/verify-schema-sync.js`: confirmar **40/40 tablas, 57/57 FKs, 0 errores**.
- `api-tamanaco`: `nest build` exit `0`.
- `front-tamanaco`: `tsc -p tsconfig.app.json --noEmit` exit `0` + `ng build --configuration production` exit `0` verificando que **todos** los CSS de `features/tournaments/` queden `< 4.00 kB`.
- Revisión de seguridad: `0` glifos `✕`/`↑`/`↓` en `stage-pipeline-map` y `groups-board`, `0` sinks XSS, `forbidNonWhitelisted: true` en `GlobalStandingsQueryDto`.

### Mapeo de los 7 escenarios *Given / When / Then* (`SPEC-035/spec.md`)

| Escenario | Capa / Suite de Pruebas | Qué verifica exactamente |
| :--- | :--- | :--- |
| **Esc. 1**: Creación guiada de fase personalizada sin plantilla (Pasos 1–3) | Vitest: `stage-wizard-modal.spec.ts` | Completa pasos 1–3, envía `stageConfig` exacto a `createStage`, asigna participantes con `assignParticipants`, emite `saved` y muestra toast. También cubre **fallo parcial** en `createLink` sin duplicar `createStage`. |
| **Esc. 2**: Conexión `source → target` y rechazo comprensible de ciclo | Vitest: `dag-cycle.util.spec.ts` + `stage-wizard-modal.spec.ts` (+ Jest existente `dag-validator.util.spec.ts`) | `Fase A → Fase B` bloquea y advierte al intentar `Fase B → Fase A` o auto-enlace; mensaje claro en español. |
| **Esc. 3**: Coexistencia de tablas separadas por grupo y Tabla General unificada | Jest: `standings.service.spec.ts` + Vitest: `groups-board.spec.ts` + `global-standings-table.spec.ts` | Respuesta ordena por `POINTS` → `GAMES_DIFF` e incluye `groupName`, `groupPosition`, `setsDiff`, `gamesDiff`, `points`. `GroupsBoard` mantiene intactas las tablas separadas (`Grupo A`/`Grupo B`), matriz cruzada y pills, y permite modos `Por grupo`, `Tabla General` y `Ambas vistas`. |
| **Esc. 4**: Cambio dinámico del orden de desempates | Jest: `standings.service.spec.ts` | Invierte `SETS_DIFF` ↔ `GAMES_DIFF` en `stageConfig.tiebreakers` y verifica que `P2` supera a `P1` sin alterar partidos. También verifica omisión limpia de `HEAD_TO_HEAD` entre participantes de distintos grupos (`RN-5`). |
| **Esc. 5**: Normalización por partido jugado (`normalizeByPlayed=true`) | Jest: `standings.service.spec.ts` + Vitest: `global-standings-table.spec.ts` | Grupo B `2/2` (`6 pts`, `3.00 Pts/PJ`) supera a Grupo A `2/3` (`7 pts`, `2.33 Pts/PJ`); guardia `played === 0` retorna `0` sin `NaN`; columna `Pts/PJ` visible solo al activar toggle. |
| **Esc. 6**: Torneo Dobles y torneo sin fases de grupos | Jest: `standings.service.spec.ts` + Vitest: `global-standings-table.spec.ts` | `DOUBLES` lista parejas `Jugador 1 / Jugador 2`; torneo solo `SINGLE_ELIMINATION` retorna `200 OK` con `rows: []` y UI renderiza `<app-empty-state>`. |
| **Esc. 7**: Protección RBAC para `PLAYER` | Jest HTTP: `global-standings-rbac.integration.spec.ts` *(nuevo)* | `GET /tournaments/:tourKey/global-standings` devuelve `401` sin JWT, `403` con `PLAYER`, `200` con `ADMIN`/`STAFF`, y `400` con query params inválidos (`normalizeByPlayed=abc`, `stageKey=0`, `?extra=1`). |

---

## 6. Checklist de Aprobación (Gate 2)

- [x] Alineado con `docs/PROJECT_CONTEXT.md`, `AGENTS.md`, `ADR-0003` y `ADR-0007`.
- [x] Sin cambios DDL (40 tablas, 57 FKs, 28 permisos RBAC).
- [x] Contratos BD ↔ TypeORM ↔ API (`GlobalStandingsQueryDto`, `GlobalStandingsResponseDto`) ↔ Angular (`tournament.model.ts`, `TournamentsService`) consistentes.
- [x] Coexistencia obligatoria de tablas separadas y Tabla General (`RN-9`) garantizada.
- [x] Presupuesto CSS `< 4.00 kB` definido para todos los componentes nuevos y refactorizados.
- [x] Preparado para reutilización directa en `SPEC-036` (exportación PDF).
- [x] **Aprobado por el usuario (Gate 2)**.
