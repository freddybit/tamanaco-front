# [DESIGN-041] Diseño Técnico — Flyers Propios, Rachas, Estadísticas Generales y Resumen de Torneo

- **Spec asociado**: `docs/specs/SPEC-041-player-flyers-streaks-stats-summary/spec.md` (`Aprobado` Gate 1)
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-29
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: [ADR-0011](../../adr/0011-player-stats-recomputation-streaks-and-tournament-summary.md)

---

## 1. Arquitectura General y Flujo

### 1.1 Sincronización idempotente de `Stats` y lectura con rachas
```mermaid
sequenceDiagram
    participant Mut as Matches/Stages/Tournaments Service
    participant Sync as PlayerStatsSyncService
    participant DB as PostgreSQL (Match, Set, Stats)
    participant PAPI as PlayersService / Portal
    participant UI as Angular (Details / Portal / History)

    Mut->>DB: BEGIN + mutate Match/Set/Stage/Tournament
    Mut->>Sync: extractMatchPlayerKeys(manager, matchKeys)
    Sync->>DB: Resolve direct & Double players
    Mut->>Sync: syncPlayersStatsWithManager(manager, playerKeys)
    Sync->>DB: Batch query terminal non-BYE matches + sets
    Sync->>DB: Upsert Stats rows (totals & percentages)
    Mut->>DB: COMMIT

    UI->>PAPI: GET player / directory / match-history
    PAPI->>Sync: computeForPlayers(manager, playerKeys)
    Sync->>DB: Batch query terminal non-BYE matches + sets
    PAPI-->>UI: stats + averageMatchesWon + currentWinStreak + bestWinStreak
```

### 1.2 Generación del Resumen Automático del Torneo (`9:16` PNG)
```mermaid
sequenceDiagram
    participant Admin as ADMIN / STAFF (TournamentWorkspace)
    participant Modal as TournamentSummaryModal
    participant API as GET /tournaments/:tourKey/summary
    participant Svc as TournamentSummaryService
    participant Canvas as tournament-summary-renderer.util.ts

    Admin->>Modal: Click "Resumen del torneo"
    Modal->>API: GET /tournaments/:tourKey/summary (JWT)
    API->>Svc: check tournaments:read (403 si PLAYER)
    Svc-->>API: TournamentSummaryResponse
    API-->>Modal: 200 OK (podio, partido más cerrado, totales)
    Modal->>Canvas: renderTournamentSummaryToPngBlob(data, loadMediaBlob)
    Canvas-->>Modal: PNG 1080×1920 Blob (fallback inicial/CORS)
    Modal-->>Admin: Descarga local PNG lista para compartir
```

---

## 2. Diseño de Base de Datos (`sql/`)
- **Cero cambios DDL en esquema**: `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql` y `sql/insert-rbac.sql` permanecen sin cambios (**41 tablas, 61 FKs, 33 permisos RBAC**). `node .agents/scripts/verify-schema-sync.js` debe mantenerse en `SCHEMA_SYNC_PASS` (`0` errores).
- **Nuevo script DML idempotente `sql/backfill-player-stats.sql`** (sin `drop.sql`, seguro para Neon dev/prod):
  - Usa CTEs sobre `Match`, el registro más reciente de `RecordStatusMatch` + `MatchStatus`, `PlayerMatch`, `PlayerDouble`, `Set` y `Participation` (`winnerParticipationKey`).
  - Filtra partidos terminales (`COMPLETED`, `WALKOVER`, `RETIRED`) excluyendo `isBye = true` y estado `BYE`.
  - Unifica Singles y Dobles por `player_profileKey` y calcula: `matchesPlayed`, `matchesWon`, `matchesLost`, `averageMatchesWon`, `setsWon`, `setsLost`, `averageSetsWon`, `gamesWon`, `gamesLost`, `averageGamesWon`.
  - Ejecuta `INSERT INTO Stats (...) SELECT ... ON CONFLICT (Player_profileKey) DO UPDATE SET ...` para alinear las filas persistidas en BD de jugadores históricos existentes (dejando en `0` a jugadores sin partidos jugados).
- **Impacto en entidades TypeORM**: ninguno. `Stats` (`api-tamanaco/src/shared/entities/stats.entity.ts`) permanece idéntica al DDL.

---

## 3. Contratos de API Backend (`api-tamanaco/`)

### 3.1 Nuevo servicio compartido `PlayerStatsSyncService`
- **Archivo**: `api-tamanaco/src/shared/services/player-stats-sync.service.ts`
- **Registro**: registrado y exportado en `SharedModule` (`api-tamanaco/src/shared/shared.module.ts`), disponible para `PlayersModule` y `TournamentsModule`.
- **Interfaz `ComputedPlayerStats`**:
  ```ts
  export interface ComputedPlayerStats {
    matchesPlayed: number;
    matchesWon: number;
    matchesLost: number;
    averageMatchesWon: number;
    setsWon: number;
    setsLost: number;
    averageSetsWon: number;
    gamesWon: number;
    gamesLost: number;
    averageGamesWon: number;
    currentWinStreak: number;
    bestWinStreak: number;
  }
  ```
- **Métodos públicos**:
  1. `computeForPlayers(manager: EntityManager, playerKeys: number[]): Promise<Map<number, ComputedPlayerStats>>`
     - Deduplica y filtra `playerKeys` enteros `> 0`. Si está vacío, retorna mapa vacío.
     - Ejecuta carga batch (sin N+1):
       - `PlayerDouble` de todos los `playerKeys` para mapear `doubleKey -> playerKeys[]`.
       - `PlayerMatch` de los `playerKeys` y `doubleKeys` para obtener `matchKeys` únicos.
       - `Match` (`where: { matchKey: In(matchKeys) }`) con relaciones `tournamentStage`, `playerMatches`, `sets`, `recordStatusMatches.matchStatus`, `winnerParticipation`.
     - Filtra partidos oficiales terminales: `TERMINAL_MATCH_STATUSES.has(status) && !isBye && status !== 'BYE'`.
     - Ordena cronológicamente ASC por:
       1. `matchDate` ASC (nulos ordenados consistentemente con `Number.NEGATIVE_INFINITY`, inverso exacto de `getPlayerMatchHistory()`).
       2. `tourKey` ASC.
       3. `roundNumber` ASC.
       4. `matchKey` ASC.
     - Por cada jugador y partido:
       - Determina orientación (`isSlot1 = myPm.slotNumber === 1`).
       - Acumula `setsWon`/`setsLost`/`gamesWon`/`gamesLost` (en `superTieBreak`, `1` set ganado/perdido; en `tieBreak` empatado en games, desempata por `tiePlayerOne`/`tiePlayerTwo`; `WALKOVER` sin sets suma `0` sets/games; `RETIRED` suma sets parciales cargados).
       - Determina `didWin` desde `winnerParticipation` (o `setsWon > setsLost` si no existiera ganador explícito).
       - Actualiza racha corriendo (`run = didWin ? run + 1 : 0`, `best = Math.max(best, run)`). Al final, `currentWinStreak = run`, `bestWinStreak = best`.
       - Calcula porcentajes `0.00..100.00` redondeados a 2 decimales (`roundPct(won, won + lost)`).
  2. `syncPlayersStatsWithManager(manager: EntityManager, playerKeys: number[]): Promise<void>`
     - Calcula `computeForPlayers(manager, playerKeys)` y actualiza/inserta en `Stats` (buscando por `player_profileKey`) dentro del mismo `EntityManager` transaccional.
  3. `extractMatchPlayerKeys(manager: EntityManager, matchKeys: number[]): Promise<number[]>`
     - Resuelve `player_profileKey` directos y miembros de `PlayerDouble` para los partidos indicados.

### 3.2 Puntos obligatorios de sincronización automática
| Flujo / Servicio | Momento de invocación | Alcance de `playerKeys` |
| :--- | :--- | :--- |
| `MatchesService.recordResultWithManager()` | Tras guardar sets, ganador y `RecordStatusMatch` (cubre `PUT .../result`, `MatchProposalsService.confirmProposal()` y `MatchProposalsService.resolveDispute()`). | `extractMatchPlayerKeys(manager, [matchKey])` |
| `MatchesService.updateStatus()` | Cuando `dto.status` es `'PENDING'` o `'CANCELLED'` (tras limpiar sets y ganador). | `extractMatchPlayerKeys(manager, [matchKey])` |
| `StageEngineService.replaceParticipantInStage()` y `swapParticipants()` | Tras aplicar reemplazo/intercambio y reseteos de partidos. | Unión de `playerKeys` previos y nuevos de los partidos afectados |
| `StagesService.deleteStage()` | Antes del `DELETE` recolecta `playerKeys` de todos los partidos de la fase y subfases; tras el `DELETE` resincroniza dentro de la misma transacción. | Todos los jugadores con partidos en la fase/subfases |
| `TournamentsService.remove()` | Antes del `DELETE` recolecta `playerKeys` de todos los partidos del torneo; tras el `DELETE` resincroniza dentro de la misma transacción. | Todos los jugadores con partidos en el torneo |

### 3.3 Enriquecimiento de endpoints de Jugadores (`PlayersService`)
- `findById(id)` y `getMyProfile(user)`: obtienen `ComputedPlayerStats` vía `playerStatsSyncService.computeForPlayers` y exponen en `player.stats` los totales reales unificados + `averageMatchesWon`, `currentWinStreak`, `bestWinStreak`.
- `listDirectory(filters)`: 1 sola llamada batch `computeForPlayers(dataSource.manager, playerKeys)` (**0 N+1**), adjuntando `averageMatchesWon`, `currentWinStreak`, `bestWinStreak` a cada jugador.
- `getDirectoryProfile(profileKey)`: adjunta `averageMatchesWon`, `currentWinStreak`, `bestWinStreak`.
- `getPlayerMatchHistory(playerKey)` / `getMyMatchHistory(user)`: calcula `currentWinStreak` y `bestWinStreak` sobre la lista ya filtrada en orden inverso (cronológico ASC) y los agrega a `summary: { ..., currentWinStreak, bestWinStreak }`.

### 3.4 Nuevo servicio `TournamentSummaryService` y endpoint REST
- **Archivo**: `api-tamanaco/src/tournaments/services/tournament-summary.service.ts` (registrado en `TournamentsModule`).
- **Endpoint en `TournamentsController`** (declarado **antes** de `@Get(':id')`):

| Método | Ruta | Auth / Permiso | Request | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/tournaments/:tourKey/summary` | `@RequirePermissions('tournaments:read')` | `tourKey` (`ParseIntPipe`) | `TournamentSummaryResponse` | `200`, `401`, `403`, `404` |

- **Contrato `TournamentSummaryResponse`**:
  ```ts
  export interface TournamentSummaryPlayerInfo {
    profileKey: number;
    fullName: string;
    photoUrl: string | null;
  }

  export interface TournamentSummaryPodiumEntry {
    participationKey: number;
    label: string;
    players: TournamentSummaryPlayerInfo[];
  }

  export interface TournamentSummaryClosestMatch {
    matchKey: number;
    stageName: string;
    roundNumber: number;
    slot1Label: string;
    slot2Label: string;
    winnerLabel: string | null;
    scoreFormatted: string;
    setsCount: number;
    tieBreaksCount: number;
    totalGamesDiff: number;
    isRetired: boolean;
  }

  export interface TournamentSummaryResponse {
    tournament: {
      tourKey: number;
      tourName: string;
      status: string;
      modality: string;
      categoryName: string | null;
      startDate: string | null;
      endDate: string | null;
      logo: string;
      logoUrl: string | null;
      sponsorImage: string | null;
      sponsorImageUrl: string | null;
      primaryColor: string;
      secondaryColor: string | null;
      tertiaryColor: string | null;
    };
    isPreliminary: boolean;
    participantsCount: number;
    totals: {
      totalScheduledMatches: number;
      matchesPlayed: number;
      matchesPending: number;
      walkovers: number;
      retirements: number;
      totalSets: number;
      totalGames: number;
    };
    podiumSource: 'ELIMINATION_FINAL' | 'STANDINGS' | 'PENDING';
    champion: TournamentSummaryPodiumEntry | null;
    runnerUp: TournamentSummaryPodiumEntry | null;
    closestMatch: TournamentSummaryClosestMatch | null;
  }
  ```
- **Reglas del algoritmo**:
  1. **Podio**:
     - `ELIMINATION_FINAL`: busca fases principales (`parentStageKey == null`) de formato `SINGLE_ELIMINATION` o `DOUBLE_ELIMINATION` (excluyendo sub-fases de consolación o 3er puesto). Identifica la ronda máxima (`maxRound`) del cuadro principal y su partido final (`isBye = false`). Si su estado es terminal (`COMPLETED`, `WALKOVER`, `RETIRED`) y tiene `winnerParticipationKey`, asigna `champion` (ganador) y `runnerUp` (otro slot).
     - `STANDINGS`: si no hay fase eliminatoria principal y el torneo tiene `status === 'COMPLETED'` o todos sus partidos computables terminaron (y `matchesPlayed > 0`), consulta `StandingsService.getGlobalStandings(tourKey, {})` y toma `#1` y `#2`.
     - `PENDING`: en cualquier otro caso, `champion = null`, `runnerUp = null`.
     - `isPreliminary`: `tournament.status !== 'COMPLETED' || podiumSource === 'PENDING'`.
  2. **Partido más cerrado (`closestMatch`)**:
     - Solo evalúa partidos en estado terminal (`COMPLETED` o `RETIRED`) con `sets.length > 0` (excluye `BYE` y `WALKOVER` sin sets).
     - Para cada set: `tieBreaksCount += (tieBreak || superTieBreak) ? 1 : 0`. Para `totalGamesDiff`, un `superTieBreak` aporta `1-0` game al ganador del set (convención ATP/WTA) para no distorsionar la diferencia de games.
     - Orden de selección:
       1. `setsCount DESC`
       2. `tieBreaksCount DESC`
       3. `totalGamesDiff ASC`
       4. `lastSetDiff ASC` (`|g1 - g2|` del último set, o `|t1 - t2|` si empataron en games con TB/STB)
       5. `roundNumber DESC`
       6. `matchKey DESC`
  3. **Totales**: `matchesPlayed` cuenta partidos terminales no-`BYE` (`COMPLETED`, `WALKOVER`, `RETIRED`); `matchesPending` cuenta `PENDING`, `SCHEDULED`, `IN_PROGRESS` no-`BYE`; `totalSets` y `totalGames` se suman sobre todos los sets registrados de partidos computables.

---

## 4. Diseño Frontend (`front-tamanaco/`)
- **Rutas**: sin nuevas rutas ni cambios en `app.routes.server.ts`.
- **Iconos**: agregar `'flame'` en `front-tamanaco/src/app/shared/ui/atoms/app-icon/icon-registry.ts`.
- **Estilos globales (`front-tamanaco/src/styles.css`)**:
  - Añadir clases compactas `.ui-streak-bar`, `.ui-streak-pill` y `.ui-streak-pill.is-hot` (para racha actual `>= 2`).
  - **Presupuesto CSS**: `details-player.css` (`4031 B`) y `tournament-workspace.css` (`3920 B`) no reciben reglas nuevas pesadas, manteniéndose bajo `anyComponentStyle: 4.00 kB`.
- **Modelos actualizados**:
  - `shared/models/player.model.ts`: añadir `averageMatchesWon?: number`, `currentWinStreak?: number`, `bestWinStreak?: number` en `Stats`.
  - `shared/models/player-portal.model.ts`: añadir `averageMatchesWon?: number`, `currentWinStreak?: number`, `bestWinStreak?: number` en `DirectoryStats` y `currentWinStreak?: number`, `bestWinStreak?: number` en `PlayerMatchHistorySummary`.
  - `features/tournaments/models/tournament.model.ts`: añadir `TournamentSummaryResponse`, `TournamentSummaryPodiumEntry`, `TournamentSummaryClosestMatch`.

### 4.1 Pilar 1 — Flyers propios para jugadores (descarga directa)
- **`match-flyer-renderer.util.ts`**: definir `MatchFlyerTournamentInput` (subconjunto común entre `TournamentDetail` y `PortalTournamentSummary`) y aceptarlo en `buildMatchFlyerData()`.
- **`MatchDetailModal`** (`shared/ui/organisms/match-detail-modal/`):
  - Nuevos inputs: `canDownloadFlyer = input<boolean>(false)`, `downloadingFlyer = input<boolean>(false)`.
  - Nuevo output: `downloadFlyer = output<MatchNode>()`.
  - Footer: muestra botón **`Descargar flyer`** (con `<app-icon name="download" />`) únicamente cuando `canDownloadFlyer()` es `true`.
- **`PortalTournamentDetail`**:
  - Helper `canDownloadMatchFlyer(m: MatchNode): boolean`: retorna `true` solo si `d.isEnrolled`, `d.myParticipationKey != null`, el partido contiene `d.myParticipationKey` en slot 1 o 2, ambos slots tienen `participationKey != null`, y `!m.isBye && m.status !== 'BYE'`.
  - Signal `downloadingFlyerMatchKey = signal<number | null>(null)`.
  - Método `downloadOwnMatchFlyer(m: MatchNode)`: construye `MatchFlyerData` directamente con los datos oficiales del partido (fecha/cancha existentes, **sin inputs editables**), invoca `renderMatchFlyerToPngBlob` con `StorageUploadService.getMediaBlob()` y descarga el PNG `1080×1920` con notificación toast.
  - Pestaña **`Mis Partidos`**: añade botón compacto **`Flyer`** cuando `canDownloadMatchFlyer(m)` es `true` (con `stopPropagation()` para no abrir el modal accidentalmente).
  - Conecta `[canDownloadFlyer]`, `[downloadingFlyer]` y `(downloadFlyer)` en `<app-match-detail-modal>`.

### 4.2 Pilares 2 y 3 — Rachas y Estadísticas Generales
- **`details-player`**: debajo de `.stats-grid`, renderiza `.ui-streak-bar` con `Racha actual` (icono `flame` + clase `is-hot` si `>= 2`) y `Mejor racha` (icono `trophy`). `winRate()` prioriza `st.averageMatchesWon` redondeado si está presente.
- **`portal-player-detail`**: añade el tile **`Efectividad %`** en `.stats-grid` (junto a Jugados, Victorias, Derrotas, Sets, Games) y la barra `.ui-streak-bar` (`Racha actual` + `Mejor racha`).
- **`player-match-history`**: añade pills compactas de `Racha actual` y `Mejor racha` junto a los filtros cuando `summary().played > 0`.

### 4.3 Pilar 4 — Resumen Automático del Torneo (`ADMIN`/`STAFF`)
- **`TournamentsService`**: nuevo método `getTournamentSummary(tourKey: number): Observable<TournamentSummaryResponse>`.
- **Nuevo renderer Canvas puro**: `front-tamanaco/src/app/features/tournaments/utils/tournament-summary-renderer.util.ts`
  - Dimensiones `1080×1920` (`9:16`), 0 dependencias npm externas.
  - Paleta dinámica (`primaryColor`, `secondaryColor`, `tertiaryColor`) con contraste WCAG (`getContrastTextColor`).
  - Secciones:
    1. Encabezado: logo del torneo, nombre, categoría/modalidad/fechas y badge `RESUMEN OFICIAL` o `PRELIMINAR`.
    2. Podio: tarjeta destacada **Campeón** (corona/borde terciario) y tarjeta **Finalista**, con foto vía `/storage/media` o avatar circular con iniciales ante error/CORS (o `"Por definir"` si `null`).
    3. Destacado: **Partido más cerrado** (equipos, fase/ronda, marcador formateado, o estado `"Sin partidos con marcador aún"`).
    4. Grilla 2×2 de métricas: `Partidos jugados`, `Inscritos`, `Sets`, `Games`.
    5. Pie institucional: patrocinante (si existe) + sello circular de Tamanaco Asociación Deportiva.
- **Nuevo modal standalone**: `front-tamanaco/src/app/features/tournaments/components/tournament-summary-modal/` (`.ts`, `.html`, `.css`, `.spec.ts`)
  - Reutiliza `FinanceModal`, `AppSkeleton`, `ErrorState`, `AppIcon`, `ImgFallbackDirective`.
  - Carga `GET /tournaments/:tourKey/summary` al abrirse, muestra vista previa HTML fiel al diseño `9:16`, aviso si `isPreliminary`, y botón **`Descargar PNG (9:16)`**.
  - CSS `< 3.5 kB`.
- **`TournamentWorkspace`**:
  - Botón **`Resumen del torneo`** en `.topbar` visible solo cuando `authService.hasPermission('tournaments:read')` es `true`.
  - Conecta `<app-tournament-summary-modal>` con `[open]="summaryModalOpen()"`, `[tourKey]="tourKey()"`.

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)

| Escenario (`spec.md`) | Tipo de Prueba | Archivo / Comando |
| :--- | :--- | :--- |
| Sincronización BD ↔ ORM (`0` cambios DDL) | Estática | `node .agents/scripts/verify-schema-sync.js` |
| Builds y presupuesto CSS `4.00 kB` | Estática | `nest build`, `tsc --noEmit`, `ng build --configuration production` |
| Escenarios 3 y 4 (rachas + recálculo unificado Singles/Dobles/WO/Retiro/BYE) | Unitaria Backend (Jest) | `api-tamanaco/src/shared/services/player-stats-sync.service.spec.ts` |
| Escenario 4 (sync en `recordResult`, `updateStatus` PENDING/CANCELLED) | Unitaria Backend (Jest) | `api-tamanaco/src/tournaments/services/matches.service.spec.ts` (ampliada) |
| Escenarios 5, 6 y 7 (podio eliminatoria, preliminar, liga, partido más cerrado sin WO/BYE) | Unitaria Backend (Jest) | `api-tamanaco/src/tournaments/services/tournament-summary.service.spec.ts` |
| Escenario 8 (`ADMIN` `200`, `PLAYER` `403`, inexistente `404`) | Integración HTTP (Supertest/Jest) | `api-tamanaco/src/tournaments/controllers/tournament-summary-rbac.integration.spec.ts` |
| Escenarios 5, 6 y 7 (renderer + modal resumen) | Unitaria Frontend (Vitest) | `tournament-summary-renderer.util.spec.ts`, `tournament-summary-modal.spec.ts` |
| Escenarios 1 y 2 (flyer propio descarga directa vs oculto en terceros/BYE/TBD) | Unitaria Frontend (Vitest) | `portal-tournament-detail.spec.ts`, `match-detail-modal.spec.ts` |
| Escenario 3 (pills de racha en historial y fichas) | Unitaria Frontend (Vitest) | `player-match-history.spec.ts` |

---

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md` y reglas de cada capa (`AGENTS.md`).
- [x] Contratos BD ↔ TypeORM ↔ API ↔ Angular consistentes (0 cambios DDL).
- [x] ADR-0011 documentado en `docs/adr/0011-player-stats-recomputation-streaks-and-tournament-summary.md`.
- [x] **Aprobado por el usuario (Gate 2)**.
