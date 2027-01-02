# Bitácora del Proyecto — Tamanaco Tennis Management

> Registro cronológico inmutable de todo lo realizado en el proyecto (**entradas más recientes arriba**).
> **Regla obligatoria**: cada equipo/fase debe agregar una entrada aquí al cerrar trabajo, antes de abrir PR o pasar un Quality Gate.

## Plantilla de Entrada
```markdown
## YYYY-MM-DD — [ID-SPEC o Tarea] Título breve
- **Equipo / Fase**: (Análisis | Diseño | Implementación | Verificación | SQA | Despliegue)
- **Rama / PR**: `dev` o `feature/<ID>-<slug>` (#PR)
- **Spec / Diseño**: `docs/specs/<ID>-<slug>/spec.md` (o N/A)
- **Cambios realizados**:
  - **BD (`sql/`)**: ...
  - **Backend (`api-tamanaco/`)**: ...
  - **Frontend (`front-tamanaco/`)**: ...
  - **Infra / Agentes**: ...
- **Decisiones tomadas**: ...
- **Verificación y SQA**: (resultado de `verify-schema-sync`, builds, verificadores y tests)
- **Pendientes / Bloqueos**: ...
```

---

## 2027-01-02 — [TAM-19] Programación, reprogramación y confirmación de horarios (`tamanaco-front`)
- **Equipo / Fase**: Implementación + Pruebas Unitarias (`tamanaco-front`; sin cambios en `tamanaco-back` ni `tamanaco-app`)
- **Rama / PR**: `feature/TAM-19-match-scheduling-ui` (desde `dev`, sin push directo a `dev`/`main`)
- **Spec / Diseño**: Alineado con los contratos reales de `TAM-18` en `tamanaco-back` (`GET /headquarters`, `GET /pitches`, `PATCH /tournaments/:tourKey/matches/:matchKey/schedule`, `POST /tournaments/:tourKey/matches/:matchKey/reschedule`, `POST /tournaments/portal/:tourKey/matches/:matchKey/schedule/respond`).
- **Cambios realizados**:
  - **Modelos y servicios de sedes/canchas (`src/app/shared/`)**: creados `models/venue.model.ts` (`PitchOriginType`, `HeadquartersItem`, `PitchItem`) y `services/venue.service.ts` (`VenueService`, `formatPitchLabel`, `formatPitchVenueLabel`).
  - **Contratos y utilidades (`tournament.model.ts`, `tournaments.service.ts`, `player-portal.model.ts`, `player-portal.service.ts`, `tournament-labels.util.ts`)**: tipos `MatchScheduleStatus`, `MatchRescheduleReason`, `MatchScheduleRespondAction`, DTOs de respuesta, métodos `scheduleMatch()`, `rescheduleMatch()`, `respondMatchSchedule()`, campos opcionales de horario en `MatchNode`/`AdminPendingMatchItem`/`PortalUpcomingMatchItem` y helpers puros (`formatMatchDate`, `formatMatchTime`, `isScheduleAutoConfirmed`, `getEffectiveScheduleStatus`, `hasPlayerConfirmedSchedule`, `canPlayerRespondToSchedule`).
  - **Backoffice (`MatchResultModal` + nuevo `MatchScheduleTab`, `AdminPendingMatches`)**: modal dividido en dos pestañas independientes (**Programación** y **Resultado**). `MatchScheduleTab` (Reactive Forms tipado) implementa el selector XOR `Sede`/`Club`, filtrado de canchas por origen, fecha (`matchDate`) y hora (`matchTime`), estado de confirmación (`PENDING_CONFIRMATION` / `CONFIRMED` / `DECLINED`), conteo acumulado (`slot1RescheduleCount` / `slot2RescheduleCount`, `tabular-nums`), estados `loading`/`error` con reintento y sección **Reprogramar partido** (`SLOT_1`, `SLOT_2`, `CLUB`). `AdminPendingMatches` propaga el contexto completo de horario al modal.
  - **Portal del jugador (`PortalPendingResults`, `PortalTournamentDetail`)**: visualización de sede/club, cancha, fecha y hora (`tabular-nums`) en *Por jugar* y *Mis Partidos*, badge de estado y botones **Confirmar** / **No confirmo** cuando `scheduleStatus === 'PENDING_CONFIRMATION'` dentro de la ventana de 24 h sin respuesta previa del slot; se ocultan automáticamente tras responder o superar las 24 h.
  - **Pruebas Vitest**: nuevo `venue.service.spec.ts` y ampliados `match-result-modal.spec.ts`, `portal-pending-results.spec.ts` y `portal-tournament-detail.spec.ts`.
- **Verificación y SQA**:
  - `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`: `TSC_EXIT=0` (`0` errores).
  - `npx.cmd ng build --configuration development`: `BUILD_EXIT=0` (`0` errores, `0` warnings `anyComponentStyle > 4.00 kB`, 6 rutas SSR prerenderizadas).
  - `npx.cmd ng test --watch=false --include=...` (5 suites afectadas): **`5/5` archivos, `27/27` tests PASSED** (`TEST_EXIT=0`).
- **Pendientes / Bloqueos**: Sin push directo a `dev`/`main`; pendiente revisión y PR hacia `dev`.

---

## 2027-01-02 — [TAM-17] Categoría Tamanaco obligatoria en formulario y ficha de jugador (`tamanaco-front`)
- **Equipo / Fase**: Implementación + Pruebas Unitarias (`tamanaco-front`; sin cambios en `tamanaco-back` ni `tamanaco-app`)
- **Rama / PR**: `feature/TAM-17-tamanaco-category-ui` (desde `dev`, sin push directo a `dev`/`main`)
- **Spec / Diseño**: Alineado con el contrato real de `TAM-16` en `tamanaco-back` (`GET /tamanaco-categories`, `POST/PATCH /players` y respuesta de jugador).
- **Cambios realizados**:
  - **Modelos (`src/app/shared/models/`)**: creado `tamanaco-category.model.ts` (`TamanacoCategoryItem`); agregados `tamanacoCategoryKey` y `tamanacoCategory` en `Player`, `DirectoryPlayerSummary` y `MyPlayerProfile`, y `tamanacoCategoryKey: number` obligatorio en `CreatePlayerPayload`.
  - **Servicio (`src/app/shared/services/tamanaco-category.service.ts`)**: `TamanacoCategoriesService` (`findAll()` ordenado defensivamente por `weight ASC, tamanacoCategoryKey ASC` y `getOptions()` mapeado a `SelectOption[]`).
  - **UI compartida (`src/app/shared/ui/molecules/select-field/`)**: agregado `errorMessage = input<string>('Selecciona una opción válida')` retrocompatible.
  - **Formulario (`player-create-form`)**: selector obligatorio (`*` rojo, `Validators.required`) de **Categoría Tamanaco** con validación inline `"Debes seleccionar una Categoría Tamanaco"`, precarga de la categoría actual en edición (preservándola vía `upsertOption` incluso si falla el catálogo), estados `loading`/`error` independientes con botón **Reintentar** sin perder datos del formulario y regla compacta `.catalog-error-inline`.
  - **Ficha (`details-player`)**: badge con `tamanacoCategory.name` en `.hero-tags` y tarjeta **Categoría Tamanaco** (nombre, descripción y `Nivel <weight>`, con fallback `"Sin categoría Tamanaco asignada."`), reutilizando clases existentes sin modificar `details-player.css` (`4031` bytes).
  - **Pruebas Vitest**: nuevo `tamanaco-category.service.spec.ts` y actualizados `player-create-form.spec.ts`, `create-players.spec.ts` y `details-player.spec.ts`.
- **Verificación y SQA**:
  - `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`: exit `0` (`0` errores).
  - `npx.cmd ng build --configuration development`: exit `0` (`0` errores, `0` warnings `anyComponentStyle > 4.00 kB`, 6 rutas SSR prerenderizadas).
  - `npx.cmd ng test --watch=false --include=...` (4 suites afectadas): **`4/4` archivos, `20/20` tests PASSED** (`TEST_EXIT=0`).
- **Pendientes / Bloqueos**: Sin push directo a `dev`/`main`; pendiente revisión y PR hacia `dev`.

---

## 2027-01-02 — [P-TAM-1] Sesión 6 — TAM-7, TAM-8 y TAM-9 (`tamanaco-front`)
- **Equipo / Fase**: Implementación + Pruebas Unitarias (`tamanaco-front`; sin cambios en `tamanaco-back` ni `tamanaco-app`)
- **Rama / PR**: `feature/P-TAM-1-session-6` (desde `dev`, sin push directo a `dev`/`main`)
- **Commits**:
  - `e5e96d6` — `feat(tournaments): add tournament branch selector and inscription branch filter (TAM-7)`
  - `cab38af` — `feat(tournaments): add optional min/max age filters in inscription modal (TAM-8)`
  - `9169e9d` — `feat(portal): align pending results and report/review modals with mobile app (TAM-9)`
- **Spec / Diseño**: Plan aprobado P-TAM-1 (Sesión 6), alineado con `tamanaco-back` (`dev`, Sesión 4: `TAM-7`) y usando `tamanaco-app/lib/features/matches/` estrictamente como referencia de lectura.
- **Cambios realizados**:
  - **TAM-7 (`tournament.model`, `player-portal.model`, `tournament-labels.util`, `TournamentsService`, `ManageTournaments`, `TournamentWorkspace`, `InscriptionModal`)**:
    - Tipo `TournamentBranch = 'MALE' | 'FEMALE' | 'MIXED'`, `TOURNAMENT_BRANCH_LABELS`, `normalizePlayerSex()` e `isPlayerCompatibleWithBranch()` replicando la normalización del backend.
    - Campo opcional `branch` en `TournamentItem`, `PlayerTournamentView`, `PortalTournamentSummary`, `findAll`, `create` y `update`; `sex` en `PlayerOption` / `PlayerDetailsApiItem` mapeado en `TournamentWorkspace`.
    - Selector de rama (`Mixto` / `Masculino` / `Femenino`) en el modal de creación/edición de torneos (habilitado también en edición para delegar la validación `409` al backend), badge de rama en tarjetas y eyebrow del workspace.
    - Filtro de candidatos por rama en `InscriptionModal` con aviso contextual cuando `branch !== 'MIXED'` y limpieza de selecciones incompatibles al abrir.
  - **TAM-8 (`tournament.model`, `tournament-labels.util`, `TournamentWorkspace`, `InscriptionModal`)**:
    - Campo opcional `birthday` en `PlayerOption` / `PlayerDetailsApiItem` mapeado en `TournamentWorkspace` y utilidad `calculatePlayerAge()` segura ante zona horaria UTC y fechas inválidas/futuras.
    - Filtros opcionales `Edad mínima` y `Edad máxima` (rango inclusivo `[min, max]`) con validación estricta de enteros no negativos y `min > max`, exclusión + aviso de cantidad de jugadores sin `birthday` cuando hay filtro activo y visualización de edad (`· N años`) en las opciones.
  - **TAM-9 (`tournament-labels.util`, `player-portal.model`, `PlayerPortalService`, `PortalPendingResults`, `PlayerMatchReportModal`, `PlayerMatchReviewModal`)**:
    - Actualizado `formatSetSummary()` para soportar `superTieBreak` (`t1-t2`).
    - Agregado `PortalUpcomingMatchItem` y `PlayerPortalService.getMyTournamentsDetailed()` (`GET /tournaments/my-tournaments`).
    - `PortalPendingResults`: pestañas **Por jugar** y **Resultados** con carga paralela resiliente (`forkJoin` + `catchError` individual), extracción/deduplicación/ordenamiento replicando `UpcomingMatchItem.extractFromMyTournaments` (excluyendo partidos con propuesta activa), filtros por torneo (chips), tarjeta destacada de próximo partido / en juego, estados `loading`/`empty`/`error` por pestaña, secciones *Esperando tu confirmación*, *Enviados por ti* y *En disputa* (incl. contramarcador), botón `Actualizar` y diseño responsive móvil/desktop (`tabular-nums`, sin botones PDF).
    - `PlayerMatchReportModal`: control segmentado (`Normal` / `W.O.` / `Retiro`), límites `1..5` sets, exclusión mutua `Tie-break` / `Super TB`, etiquetas de rival por campo, vista previa de empate en sets (`warning`) y ganador previsto (`success`), modos crear y editar.
    - `PlayerMatchReviewModal`: límites `1..5` sets, exclusión mutua `TB` / `STB`, validaciones cliente del contramarcador alineadas con reporte y acciones responsive en móvil.
  - **Pruebas Vitest**: actualizadas/creadas 5 suites (`manage-tournaments.spec.ts`, `inscription-modal.spec.ts`, `portal-pending-results.spec.ts`, `player-match-report-modal.spec.ts`, `player-match-review-modal.spec.ts`).
- **Verificación y SQA**:
  - `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`: exit `0` (`0` errores).
  - `npx.cmd ng build --configuration development`: exit `0` (`0` errores, `0` warnings `anyComponentStyle > 4.00 kB`, 6 rutas SSR prerenderizadas).
  - `npx.cmd ng test --watch=false --include=...` (5 suites afectadas): **`5/5` archivos, `19/19` tests PASSED**.
  - `git status` en `tamanaco-back` limpio y sin modificaciones en `tamanaco-app/lib/`.
- **Pendientes / Bloqueos**: Sin push directo a `dev`/`main`; pendiente revisión y PR hacia `dev`.

---

## 2027-01-02 — [P-TAM-1] Sesión 5 — TAM-4, TAM-5, TAM-6, TAM-13 y TAM-15 (`tamanaco-front`)
- **Equipo / Fase**: Implementación + Pruebas Unitarias (`tamanaco-front`; sin cambios en `tamanaco-back` ni `tamanaco-app`)
- **Rama / PR**: `feature/P-TAM-1-session-5` (desde `dev`, sin push directo a `dev`/`main`)
- **Spec / Diseño**: Plan aprobado P-TAM-1 (Sesión 5), alineado con contratos reales de `tamanaco-back` (`dev`: PR #1, #2 y #3)
- **Cambios realizados**:
  - **TAM-4 y TAM-5 (`create-players`, `player-create-form`)**: manejo inline de `409 Conflict` para teléfono duplicado, documento duplicado y correo duplicado vía `PlayerFormServerErrors` (`serverFieldErrors` input + error `serverConflict` en el control correspondiente), con limpieza automática al editar el campo afectado y mensajes inline contextuales en `form-field`.
  - **TAM-6 (`player-create-form`, `create-players`, `details-player`)**: agregados `rankingPoints` (entero `>= 0`) y `lastUpdate` (fecha de verificación con validador `optionalValidDateValidator`) en el `FormArray` multi-categoría, envío de `tennisCategories` (junto con `tennisCategoriesKeys`) en create/update, precarga en edición y visualización de `Verificado: dd/MM/yyyy` (fallback `—`) junto a `<N> pts` (`tabular-nums`) en `details-player.html` sin añadir CSS a `details-player.css`.
  - **TAM-15 (`FinancesService`, `AccountDetails`)**: agregado `getAccountStatement(accountKey, filters)` consumiendo `GET /finances/accounts/:accountKey/statement` y pestaña **Libro Diario** cronológica (fecha, tipo, concepto/descripción, monto USD, saldo resultante, estado) con `.ui-table-scroll`, `tabular-nums`, `<app-empty-state>` y recarga al cambiar período o mutar cargos/pagos, sin añadir CSS a `account-details.css`.
  - **TAM-13 (`AdminPendingMatches`, `TournamentsService`, `app.routes.ts`, `backoffice-sidebar`)**: nueva vista global `/backoffice/tournaments/pending-matches` (registrada antes de `tournaments/:id`, `permissionGuard('tournaments:read')`) consumiendo `GET /tournaments/admin/pending-matches`, KPIs, filtro por torneo (preservando facetas completas), filtros de estado, distinción visual entre **Pendiente**, **Por confirmar** y **En disputa**, edición directa reutilizando `MatchResultModal` condicionada a `matches:update` y enlace en `backoffice-sidebar`.
  - **Pruebas Vitest**: ampliadas/creadas 6 suites (`create-players.spec.ts`, `player-create-form.spec.ts`, `details-player.spec.ts`, `account-details.spec.ts`, `admin-pending-matches.spec.ts`, `backoffice-sidebar.spec.ts`).
- **Verificación y SQA**:
  - `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`: exit `0` (`0` errores).
  - `npx.cmd ng build --configuration development`: exit `0` (`0` errores, `0` warnings `anyComponentStyle > 4.00 kB`, 6 rutas SSR prerenderizadas).
  - `npx.cmd ng test --watch=false --include=...` (6 suites afectadas): **`6/6` suites, `32/32` tests PASSED**.
- **Pendientes / Bloqueos**: Sin push directo a `dev`/`main`; pendiente revisión y PR hacia `dev`. Los cambios locales previos en `chore/deploy-docs-update` quedaron resguardados en `git stash`.

---

## 2027-01-02 — [TAM-6] Migración de contrato `rankingPosition` → `rankingPoints` y `lastUpdate` opcional
- **Equipo / Fase**: Implementación + Pruebas Unitarias (`tamanaco-front`; sin cambios en `tamanaco-back`)
- **Rama / PR**: `fix/TAM-6-ranking-points-contract` (desde `dev`, sin push directo a `dev`/`main`)
- **Spec / Diseño**: Alineación con `tamanaco-back` (`feature/TAM-4-5-6-player-validations-ranking`)
- **Cambios realizados**:
  - **Modelos**:
    - `src/app/shared/models/player.model.ts`: `PlayerTennisCategoryRelation.rankingPosition` → `rankingPoints`, `lastUpdate?: string | null`, y agregado `tennisCategories?` opcional en `CreatePlayerPayload` (conservando `tennisCategoriesKeys`).
    - `src/app/shared/models/player-portal.model.ts`: `DirectoryTennisCategory` y `MyPlayerProfile.playerTennisCategories` actualizados a `rankingPoints` + `lastUpdate?: string | null`.
    - `src/app/features/tournaments/models/tournament.model.ts`: `ParticipationPlayerInfo`, `StandingRow` y `ParticipantTournamentStats.players[]` actualizados a `rankingPoints: number | null`.
  - **Templates HTML**: actualizados `details-player.html`, `portal-player-detail.html`, `portal-profile.html`, `global-standings-table.html` y `participant-stats-modal.html` para mostrar puntos (`<N> pts`, sin `#`) y copy actualizado en `portal-profile.html` ("puntos de ranking").
  - **Tests Vitest**: actualizados los 13 archivos `.spec.ts` afectados (`player-self-profile`, `portal-directory`, `portal-profile`, `portal-tournament-detail`, `player-create-form`, `details-player`, `global-standings-table`, `groups-board`, `match-flyer-modal`, `participant-stats-modal`, `replace-participant-modal`, `stage-wizard-modal`, `match-flyer-renderer.util`).
- **Verificación y SQA**:
  - Búsqueda remanentes `rankingPosition` en `src/`: **0 referencias**.
  - `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`: exit `0` (`0` errores).
  - `npx.cmd ng build --configuration development`: exit `0` (**`0` errores, `0` warnings**, incl. eliminados los 3 avisos `NG8102` por `?? 0` redundante; 6 rutas prerenderizadas).
  - Vitest (13 suites afectadas): **`13/13` archivos, `48/48` tests PASSED**.
- **Pendientes / Bloqueos**: Abrir PR desde `fix/TAM-6-ranking-points-contract` hacia `dev` coordinado con el PR de `tamanaco-back` (`TAM-4/5/6`).

---

## 2027-01-02 — [P-TAM-1] Sesión 1 — TAM-1, TAM-3, TAM-10 y TAM-12
- **Equipo / Fase**: Implementación + Pruebas Unitarias (`tamanaco-front`; sin cambios en `tamanaco-back` ni `tamanaco-app`)
- **Rama / Commits**: `feature/P-TAM-1-session-1` (desde `dev`):
  - `136e09d` — `fix(players): normalize identity document search in players-table (TAM-1)`
  - `d23e85b` — `fix(portal): hide movement reference and rename column header to Tipo (TAM-3)`
  - `fc62497` — `feat(portal): reorder tournament detail tabs with Mis Partidos default for enrolled players (TAM-10)`
  - `b250525` — `feat(accounts): prefill activate-player temporary password from identity document (TAM-12)`
- **Spec / Diseño**: Plan aprobado P-TAM-1 (Sesión 1)
- **Cambios realizados**:
  - **TAM-1 (`players-table`)**: actualizado `PlayerTable` (`docType`, `docNumber: string | null`, `emails: string[] | null`) en `src/app/shared/models/player.model.ts`; agregado `globalFilterFn` case-insensitive que ignora `-`, `.` y espacios para cédula manteniendo búsqueda por nombre, correo, categorías y club; reinicio de paginación al buscar; placeholder actualizado a `"Buscar por nombre, cédula o correo..."`; `<app-empty-state>` preservado; suite `players-table.spec.ts` corregida y ampliada.
  - **TAM-3 (`portal-account.html`)**: encabezado `Tipo / Ref.` cambiado a `Tipo` y removido `m.reference` de la celda (solo muestra `Cargo` / `Pago`, manteniendo `track` y el resto intactos); agregado test en `portal-account.spec.ts`.
  - **TAM-10 (`portal-tournament-detail`)**: reordenadas pestañas a `Mis Partidos → Grupos → Tabla General → Llaves → Inscritos`, con `Mis Partidos` como pestaña inicial para jugadores inscritos y `Grupos` para no inscritos (con `@else if (activeTab() === 'my-matches')`); tests agregados en `portal-tournament-detail.spec.ts`.
  - **TAM-12 (`AccountActionModal`)**: en modo `activate-player`, pre-rellenado de `password` y `confirmPassword` con `type + docNumber` real (editable; vacío con placeholder si no tiene documento; sin `mustChangePassword`), manteniendo `Validators.minLength(8)` / `@MinLength(8)` en backend y mostrando aviso inline `.alert.alert-warning` si el documento tiene menos de 8 caracteres; 3 tests agregados en `account-action-modal.spec.ts`.
- **Verificación y SQA**:
  - `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`: exit `0` (`0` errores).
  - `npx.cmd ng build --configuration development`: exit `0` (`0` warnings `anyComponentStyle > 4.00 kB`, 6 rutas prerenderizadas).
  - `npx.cmd ng test --watch=false --include=...` (4 suites afectadas): **`4/4` archivos, `18/18` tests PASSED** (`portal-account`: 2, `players-table`: 4, `account-action-modal`: 7, `portal-tournament-detail`: 5).
- **Pendientes / Bloqueos**: Sin push directo a `dev`/`main`; pendiente revisión/PR hacia `dev`. Los cambios previos sin commitear en `chore/deploy-docs-update` quedaron resguardados en `git stash`.

---

## 2027-01-01 — [CI/CD] Guía de despliegue en Vercel actualizada a estructura en raíz (`tamanaco-front`)
- **Equipo / Fase**: Equipo 5 — Despliegue y CI/CD (`team-5-deploy`)
- **Rama / PR**: `chore/deploy-docs-update` (desde `dev`)
- **Cambios realizados**:
  - Actualizado [`docs/DEPLOY_CLOUD_RUN_VERCEL.md`](DEPLOY_CLOUD_RUN_VERCEL.md) para reflejar la estructura en raíz (sin `front-tamanaco/` ni `api-tamanaco/`), despliegues automáticos Production (`main`) + Preview/Staging (`dev`/PRs), notas de CORS/CSP y plan de rollback.
- **Pendientes / Bloqueos**: verificar en Vercel que el proyecto apunte a `freddybit/tamanaco-front` con Root Directory vacío (`./`).

---

## 2027-01-01 — [REPO-SPLIT] Separación desde monorepo, subida a raíz y adaptación agéntica (`tamanaco-front`)
- **Equipo / Fase**: Refactor / Infraestructura Agéntica
- **Rama / PR**: `main` y `dev` (historial completo heredado desde `tamanaco-tennis-management` `ffcbd93`, 238 commits)
- **Spec / Diseño**: N/A (solicitud directa del usuario)
- **Cambios realizados**:
  - **Estructura**: eliminados `api-tamanaco/`, `sql/`, `docker-compose*.yml`, `.agents/scripts/`, `docs/tamanaco_er.pdf` y `docs/TESTING_RBAC_GUIDE.md`; movido contenido de `front-tamanaco/*` a la raíz del repositorio (`src/`, `public/`, `angular.json`, `vercel.json`, etc.) con `git mv` preservando historial.
  - **CI**: actualizado `.github/workflows/ci.yml` dejando únicamente el job `frontend-check` en la raíz.
  - **Documentación Agéntica**: actualizados `AGENTS.md` (con reglas Angular 21 y prohibición estricta de tocar `tamanaco-back`), los 7 `SKILL.md` en `.agents/skills/`, `.agents/workflows/verify_implementation.py` (verificadores `frontend-architecture` + `frontend-contracts-ui`), `.agents/workflows/run_sqa_pipeline.py`, `docs/specs/_TEMPLATE_*.md`, `docs/PROJECT_CONTEXT.md` y `README.md`.
- **Verificación y SQA**: `npm ci`, `tsc -p tsconfig.app.json --noEmit` (`0` errores) y `ng test --watch=false --include=src/app/core/guards/auth.guard.spec.ts` (`6/6` passed).
- **Pendientes / Bloqueos**: push forzado autorizado a `origin/main` y `origin/dev`.

---

## 2026-12-31 — [PUSH-FCM] Notificaciones Push en Segundo Plano con FCM (Android) + APNs vía FCM (iOS)
- **Equipo / Fase**: Implementación + Pruebas Unitarias (Backend `sql/` + `api-tamanaco/` + Docs; sin cambios en `front-tamanaco/`)
- **Rama / PR**: `feature/push-notifications-fcm` desde `dev` (PR hacia `dev`; `main` intacto)
- **Spec / Diseño**: Solicitud directa autorizada por el usuario (alcance exclusivo push FCM + APNs vía FCM)
- **Cambios realizados**:
  - **BD (`sql/`)**:
    - `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`: agregada tabla `device_tokens` (`device_token_key BIGINT GENERATED BY DEFAULT AS IDENTITY PK`, `user_key INT NOT NULL FK -> Profile(profileKey) ON DELETE CASCADE`, `token TEXT UNIQUE`, `platform VARCHAR(16) CHECK (IN ('ANDROID','IOS','WEB'))`, `device_name`, `is_active`, `last_seen_at`, `created_at`, `updated_at`) e índice parcial `idx_device_tokens_user_active` sobre `(user_key) WHERE is_active = TRUE` (**42 tablas, 62 FKs**).
    - Creado script aditivo e idempotente `sql/apply-push-notifications-update.sql` para Neon dev/prod (sin `drop.sql`).
  - **Backend (`api-tamanaco/`)**:
    - Instalado `firebase-admin@14.7.0` (imports modulares `firebase-admin/app` y `firebase-admin/messaging`); actualizado `.env.example` sin valores reales y `.gitignore` defensivo para JSON de cuentas de servicio.
    - Nuevo módulo `src/notifications/` (`DeviceToken`, `RegisterDeviceTokenDto` estricto anti-IDOR, `DeviceTokenRepository`, `FcmService`, `NotificationsService`, `NotificationsController`, `NotificationsModule`) registrado en `AppModule`, `TournamentsModule` y `PaymentsModule`.
    - `FcmService`: inicialización tolerante desde `FIREBASE_PROJECT_ID`/`FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY` (normalizando `\\n`) o `GOOGLE_APPLICATION_CREDENTIALS`/ADC sin romper arranque si faltan credenciales; envíos multicast (`sendEachForMulticast`, lotes de 500) con `notification`, `data` en strings, `android.notification.channelId`, `android.notification.icon = 'ic_stat_tamanaco'` y `apns.payload.aps.sound = 'default'`.
    - Endpoints JWT (`@CurrentUser()`): `POST /notifications/devices` (`UPSERT` atómico por `token`) y `DELETE /notifications/devices/:token` (desactivación acotada a `user.profileKey`). Limpieza automática `is_active = false` ante `messaging/registration-token-not-registered` y `messaging/invalid-argument`.
    - Disparadores *fire-and-forget* post-commit (`@Optional()` en constructor para retrocompatibilidad): `MatchProposalsService` (`propose`, `updatePending`, `disputeProposal`, `confirmProposal`, `resolveDispute`), `MatchesService` (`recordResult` + propagación), `StageEngineService` (`generate`, `confirmStage`, `replaceParticipant`, `swapParticipants`, `generateSwissNextRound`), `StagesService` (`createManualMatch`, `updateManualMatch`), `FinancesLedgerService` (`transitionedToDelinquent`), `ChargesService` (`create`, `update`), `ParticipationsService` (`register`), `PaymentsService` (`update`, `remove`) y `FinancesAccountsService` (`updateAccount`). Textos de cuenta sin mencionar crédito ni límite de crédito.
    - Tests: nuevos `fcm.service.spec.ts`, `notifications.service.spec.ts`, `notifications.controller.spec.ts` + casos post-commit/rollback/resiliencia en `charges.service.spec.ts` y `match-proposals.service.spec.ts`.
  - **App Móvil (`tamanaco-app/`)**: implementada en paralelo en la misma rama `feature/push-notifications-fcm` desde `dev` (ver PR de `tamanaco-app`).
- **Decisiones tomadas**:
  - En este esquema no existe tabla `users(user_key)`; `Profile(profileKey INT)` es la tabla real de usuarios autenticados (`JwtPayload.sub`), por lo que `device_tokens.user_key` es `INT` con FK `ON DELETE CASCADE` hacia `Profile(profileKey)`.
  - Se usó `BIGINT GENERATED BY DEFAULT AS IDENTITY` para compatibilidad estricta con `verify-schema-sync.js`.
- **Verificación y SQA**:
  - `nest build`: exit `0` (`0` errores).
  - `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (`42/42` tablas, `42` drop tables, `62/62` FKs, `0` errores).
  - Jest Backend: **`53/53` suites, `288/288` tests PASSED**.
- **Pendientes / Bloqueos**: Ejecutar `sql/apply-push-notifications-update.sql` en Neon dev/prod, configurar variables Firebase/ADC en Cloud Run y completar archivos nativos en Firebase Console (`google-services.json`, `GoogleService-Info.plist`, clave `.p8` de APNs).

---

## 2026-12-29 — [SPEC-041] Implementación, Verificación Paralela y SQA en Verde (Flyers Propios, Rachas, Estadísticas Generales y Resumen de Torneo)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura) y Equipo 4 (SQA Estático y Dinámico) — **Pendiente Gate 3**
- **Rama / Commits**: `feature/SPEC-041-player-flyers-streaks-stats-summary` (`b572fbd` Gate 2 + `ADR-0011`, `a540d17` SQL backfill + Backend, `2e9f48f` Frontend, `b68395c` fixes de verificadores)
- **Spec / Diseño**: `docs/specs/SPEC-041-player-flyers-streaks-stats-summary/{spec,design}.md` · [ADR-0011](adr/0011-player-stats-recomputation-streaks-and-tournament-summary.md)
- **Notion**: https://app.notion.com/p/44639948fd448132876ac781a8bdbc4f?pvs=204 (`Listo para Despliegue`)
- **Cambios realizados**:
  - **BD (`sql/` — `a540d17`, `b68395c`)**: **0 cambios DDL** (`41` tablas, `61` FKs y `33` permisos RBAC intactos); creado script DML idempotente `sql/backfill-player-stats.sql` (CTEs sobre `Match`/`RecordStatusMatch`/`PlayerMatch`/`PlayerDouble`/`Set`/`Participation`, usando `recordStatusMatchKey`, `parKey` y `COALESCE(..., FALSE)` en lógica de 3 valores) para alinear filas históricas de `Stats` en Neon sin `drop.sql`.
  - **Backend (`api-tamanaco/` — `a540d17`, `b68395c`)**:
    - Nuevo `PlayerStatsSyncService` en `SharedModule` (importado por `TournamentsModule` y `PlayersModule`): recálculo batch idempotente (sin N+1) de `Stats` unificado (Singles + Dobles, excluye `BYE`, cuenta `COMPLETED`/`WALKOVER`/`RETIRED`) + cálculo de `currentWinStreak` y `bestWinStreak`.
    - Sincronización transaccional conectada en `MatchesService` (`recordResultWithManager`, `updateStatus` a `PENDING`/`CANCELLED`), `StageEngineService` (`replaceParticipant`, `swapParticipants`), `StagesService` (`deleteStage`) y `TournamentsService` (`remove`).
    - Enriquecimiento de `PlayersService` (`findById`, `getMyProfile`, `listDirectory`, `getDirectoryProfile`, `getPlayerMatchHistory`) con estadísticas reales y rachas.
    - Nuevo `TournamentSummaryService` y endpoint `GET /tournaments/:tourKey/summary` (`tournaments:read`; `403` para `PLAYER`) con algoritmo determinista de podio (`ELIMINATION_FINAL` → `STANDINGS` → `PENDING`) y partido más cerrado (priorizando sets, tie-breaks, diferencia de games con `superTieBreak = 1-0` y último set).
    - Tests: nuevos `player-stats-sync.service.spec.ts`, `tournament-summary.service.spec.ts`, `tournament-summary-rbac.integration.spec.ts` + ampliado `matches.service.spec.ts` y actualizados `player-match-history.spec.ts` y 4 specs de `TournamentsController`.
  - **Frontend (`front-tamanaco/` — `2e9f48f`, `b68395c`)**:
    - Descarga directa de flyer PNG `9:16` (`1080×1920`, sin campos editables) solo en partidos propios elegibles desde `PortalTournamentDetail` (`Mis Partidos`) y `MatchDetailModal`, reutilizando `match-flyer-renderer.util.ts` (`MatchFlyerTournamentInput`) y proxy `/storage/media`.
    - Icono `'flame'` en `icon-registry.ts` y clases globales `.ui-streak-*` en `src/styles.css` (protegiendo el presupuesto `4.00 kB`); visualización de efectividad `%`, `Racha actual` y `Mejor racha` en `details-player`, `portal-player-detail` y `player-match-history`.
    - Nuevo `TournamentSummaryModal` + `tournament-summary-renderer.util.ts` (`1080×1920` Canvas nativo con `wrapText` medido por `ctx.measureText`, guarda SSR y fallback CORS/iniciales) integrado en `TournamentWorkspace` (`tournaments:read`).
    - Tests Vitest: nuevos `tournament-summary-renderer.util.spec.ts`, `tournament-summary-modal.spec.ts` + ampliados `match-detail-modal.spec.ts`, `portal-tournament-detail.spec.ts`, `player-match-history.spec.ts`.
- **Verificación y SQA**:
  - `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (`41/41` tablas, `41` drop tables, `61/61` FKs, `0` errores).
  - `nest build`: exit `0` | Jest Backend: **`50/50` suites, `274/274` tests PASSED**.
  - `tsc --noEmit`: exit `0` | `ng build --configuration production`: exit `0` (**`815.98 kB`** inicial, **`0` warnings `anyComponentStyle`**, `6` rutas SSR prerenderizadas).
  - Vitest Frontend: **`75/77` suites, `201/203` tests PASSED** (solo los 2 fallos preexistentes `app.spec.ts` y `players-table.spec.ts`; **`0` regresiones**).
  - **Equipo 3b (`verify_implementation.py`, Ronda 2 tras `b68395c`)**: **`PASS`** (`db: PASS`, `backend: PASS`, `frontend: PASS`, **`0` bloqueantes**).
  - **Equipo 4 (`run_sqa_pipeline.py`)**: **`PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**; E2E live-DB omitido por Docker/`DATABASE_URL_TEST` offline).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 3 (`SPEC-041`)** para push, PR hacia `dev`, promoción a `main`, ejecución opcional/recomendada del backfill DML `sql/backfill-player-stats.sql` en Neon y redespliegue en Cloud Run.

---

## 2026-12-29 — [DESIGN-041] Diseño Técnico y ADR-0011: Flyers Propios, Rachas, Estadísticas Generales y Resumen de Torneo (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`) — **Detenido en Gate 2**
- **Rama**: `main` / `dev` sincronizadas tras PR #36 (`179fbd5`); rama objetivo `feature/SPEC-041-player-flyers-streaks-stats-summary` (sin cambios de código aún)
- **Spec / Diseño**: `docs/specs/SPEC-041-player-flyers-streaks-stats-summary/{spec,design}.md` (`Gate 1 Aprobado` / `Pendiente Gate 2`)
- **ADR**: `docs/adr/0011-player-stats-recomputation-streaks-and-tournament-summary.md` (`Propuesto`)
- **Notion**: https://app.notion.com/p/44639948fd448132876ac781a8bdbc4f?pvs=204 (`Pendiente Gate 2`)
- **Cambios realizados**:
  - Diseñado `PlayerStatsSyncService` en `SharedModule` para recálculo batch idempotente de `Stats` (Singles + Dobles, excluye `BYE`) con sincronización transaccional en `MatchesService`, `StageEngineService`, `StagesService` y `TournamentsService` + enriquecimiento de lecturas con `currentWinStreak`, `bestWinStreak` y `averageMatchesWon`.
  - Confirmados **0 cambios DDL** (`41` tablas, `61` FKs, `33` permisos RBAC intactos); especificado script DML idempotente `sql/backfill-player-stats.sql` para alinear filas históricas en Neon.
  - Diseñado `TournamentSummaryService` + `GET /tournaments/:tourKey/summary` (`tournaments:read`) con algoritmo determinista de podio (`ELIMINATION_FINAL` → `STANDINGS` → `PENDING`) y partido más cerrado.
  - Diseñadas mejoras Frontend: descarga directa de flyer propio en `PortalTournamentDetail` y `MatchDetailModal` (reutilizando `match-flyer-renderer.util.ts`), icono `'flame'` y utilidades globales `.ui-streak-*` en `styles.css` (protegiendo el presupuesto `4.00 kB`), y `TournamentSummaryModal` + `tournament-summary-renderer.util.ts` (`1080×1920` Canvas nativo).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 2 (`SPEC-041`)** antes de crear la rama e iniciar Equipo 3 (`team-3-implement`).

---

## 2026-12-29 — [SPEC-041] Análisis de Requisitos: Flyers Propios, Rachas, Estadísticas Generales y Resumen de Torneo (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`) — **Detenido en Gate 1**
- **Rama**: `main` / `dev` sincronizadas tras PR #36 (`179fbd5`); rama objetivo `feature/SPEC-041-player-flyers-streaks-stats-summary` (sin cambios de código aún)
- **Spec / Diseño**: `docs/specs/SPEC-041-player-flyers-streaks-stats-summary/spec.md` (`Pendiente Gate 1`)
- **Notion**: https://app.notion.com/p/44639948fd448132876ac781a8bdbc4f?pvs=204 (`Pendiente Gate 1`)
- **Cambios realizados**:
  - **Auditoría**: confirmada causa raíz de estadísticas generales en `0` (`Stats` solo se inicializa en `PlayersService.create()` y ningún flujo de partidos/torneos la actualiza). Auditados `match-flyer-renderer.util.ts`, `MatchFlyerModal`, `details-player`, `portal-player-detail`, `player-match-history`, `PortalTournamentDetail`, `TournamentsSelfService`, `MatchesService` y `TournamentWorkspace`.
  - **Requisitos**: creado `spec.md` con 6 historias de usuario, 10 reglas de negocio (`RN-1..RN-10`) y 8 escenarios Given/When/Then; sincronizado en la base de datos de requisitos en Notion (`Pendiente Gate 1`).
- **Decisiones tomadas (Product Owner)**:
  - Racha actual + mejor racha histórica (Singles + Dobles, excluye `BYE`; `WALKOVER` y `RETIRED` cuentan como victoria/derrota).
  - Estadísticas generales unificadas (Singles + Dobles, excluye `BYE`) sincronizadas retroactivamente con todo el historial real ya jugado.
  - Flyers para jugadores solo en partidos propios (`Mis Partidos` y `MatchDetailModal`), con descarga directa sin campos editables de fecha/cancha (excluye `BYE` y slots sin rival).
  - Resumen automático del torneo exclusivo `ADMIN`/`STAFF` (`tournaments:read`), PNG `9:16` (`1080×1920`), con vista previa habilitada antes de marcar `COMPLETED`.
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 1 (`SPEC-041`)** antes de pasar a Equipo 2 (`team-2-design`).

---

## 2026-12-29 — [SPEC-040] Selector bidireccional Vista de jugador ↔ Vista administrador en sidebars
- **Equipo / Fase**: Mejora rápida Frontend (`front-tamanaco/`, sin cambios DDL ni Backend)
- **Rama**: `feature/SPEC-040-match-result-self-reporting`
- **Cambios realizados**:
  - `backoffice-sidebar.html`: agregado enlace **`Vista de jugador`** (`→ /portal/my-tournaments`) dentro del menú desplegable del perfil, justo encima de **`Desconectarse`**, visible únicamente cuando `authService.canAccessSelfProfile()` es `true`.
  - `player-sidebar.html`: agregado enlace de retorno **`Vista administrador`** (`→ /backoffice/tournaments`) justo encima de **`Desconectarse`**, visible únicamente cuando `authService.canAccessBackoffice()` es `true` (la barra inferior móvil mantiene sus 4 iconos intactos).
  - Specs actualizadas: `backoffice-sidebar.spec.ts` y `player-sidebar.spec.ts`.
- **Verificación**: `tsc --noEmit`, `ng build --configuration production` (`0` warnings `anyComponentStyle`) y Vitest en verde para ambos sidebars.

---

## 2026-12-29 — [SPEC-040] Implementación, Verificación Paralela y SQA en Verde (Autorregistro de Resultados, Doble Confirmación y Disputas)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura) y Equipo 4 (SQA Estático y Dinámico) — **Pendiente Gate 3**
- **Rama / Commits**: `feature/SPEC-040-match-result-self-reporting` (`3729b82` Gate 2 + `ADR-0010`, `32b0ba3` SQL + Backend, `7de8e65` Frontend)
- **Spec / Diseño**: `docs/specs/SPEC-040-match-result-self-reporting/{spec,design}.md` · [ADR-0010](adr/0010-match-result-proposals-jsonb-and-admin-supremacy.md)
- **Notion**: https://app.notion.com/p/44639948fd4481a09110c4c8bed87022?pvs=204 (`Listo para Despliegue`)
- **Cambios realizados**:
  - **BD (`sql/` — `32b0ba3`)**: nueva tabla `MatchResultProposal` (20 columnas, `proposedSets`/`counterSets` en `JSONB`, 8 `CHECK`, índice único parcial `MatchResultProposal_ActiveMatch_UQ`, índice `MatchResultProposal_Status_UpdatedAt_IDX`, 4 FKs en `sql/alter.sql`, drop en `sql/drop.sql`); nuevo permiso `matches:report_self` en `sql/insert-rbac.sql` (`32 → 33` permisos, asignado a `ADMIN` y `PLAYER` `8 → 9`); script aditivo idempotente `sql/apply-match-proposals-update.sql` para Neon dev/prod (**41 tablas, 61 FKs**).
  - **Backend (`api-tamanaco/` — `32b0ba3`)**:
    - Entidad `MatchResultProposal`, DTOs (`CreateMatchProposalDto`, `DisputeMatchProposalDto`, `ResolveDisputeDto`, `DisputesQueryDto`), `MatchProposalsService` y refactor transaccional de `MatchesService` (`validateResultPayload`, `recordResultWithManager`, `closeActiveProposalsWithManager` con cierre automático `RESOLVED_BY_ADMIN` en sobrescritura directa o cancelación).
    - 8 endpoints nuevos (`GET /tournaments/portal/pending-results` antes de `portal/:tourKey`, `POST/PATCH/DELETE .../proposal`, `POST .../proposal/confirm`, `POST .../proposal/dispute`, `GET /tournaments/:tourKey/disputes`, `POST /tournaments/:tourKey/disputes/:proposalKey/resolve` con `@HttpCode(200)`), `openDisputesCount` en `GET /tournaments` y `activeProposal`/`actions` en `PortalTournamentDetail.myMatches`.
    - Tests: nuevos `match-proposals.service.spec.ts` y `match-proposals-rbac-anti-idor.integration.spec.ts` + caso de supremacía admin en `matches.service.spec.ts` + mocks actualizados en 3 integration specs de `TournamentsController`.
  - **Frontend (`front-tamanaco/` — `7de8e65`)**:
    - Modelos y métodos en `PlayerPortalService` (incl. signal `pendingActionableCount` / `refreshPendingCount()`) y `TournamentsService`.
    - Portal del Jugador: ruta `/portal/pending-results` (`PortalPendingResults`), `PlayerMatchReportModal`, `PlayerMatchReviewModal`, badge en `PlayerSidebar` (manteniendo 4 iconos móviles) y acciones contextuales en `PortalTournamentDetail` (`Mis Partidos`).
    - Backoffice Admin: `TournamentDisputesBoard` (comparativa lado a lado Versión A vs B, `Aceptar A`/`Aceptar B`/`Resultado personalizado`), pestaña `Disputas (N)` y `?tab=disputes` en `TournamentWorkspace`, badge de disputas en `ManageTournaments` y aviso preventivo en `MatchResultModal`.
    - Tests Vitest: nuevos `player-match-review-modal.spec.ts`, `portal-pending-results.spec.ts`, `tournament-disputes-board.spec.ts` + `player-sidebar.spec.ts` actualizado.
- **Verificación y SQA**:
  - `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (`41/41` tablas, `41` drop tables, `61/61` FKs, `0` errores).
  - `nest build`: exit `0` | Jest Backend: **`47/47` suites, `266/266` tests PASSED**.
  - `tsc --noEmit`: exit `0` | `ng build --configuration production`: exit `0` (**`813.29 kB`** inicial, **`0` warnings `anyComponentStyle`**, `6` rutas SSR prerenderizadas).
  - Vitest Frontend: **`73/75` suites, `190/192` tests PASSED** (solo los 2 fallos preexistentes `app.spec.ts` y `players-table.spec.ts`; **`0` regresiones**).
  - **Equipo 3b (`verify_implementation.py`)**: **`PASS`** (`db: PASS`, `backend: PASS`, `frontend: PASS`, **`0` bloqueantes**).
  - **Equipo 4 (`run_sqa_pipeline.py`)**: **`PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**; E2E live-DB omitido por Docker/`DATABASE_URL_TEST` offline).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 3 (`SPEC-040`)** para push, PR hacia `dev`, aplicar `sql/apply-match-proposals-update.sql` en Neon y redesplegar Cloud Run. Advertencias no bloqueantes (incl. ventana TOCTOU en `resolveDispute` y `catch {}` silencioso en `TournamentsService.findAll`) registradas en `PROJECT_CONTEXT.md`.

---

## 2026-12-29 — [DESIGN-040] Diseño Técnico: Autorregistro de Resultados, Doble Confirmación y Disputas (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`) — **Detenido en Gate 2**
- **Rama**: `main` / `dev` (sin cambios de código ni rama aún; rama objetivo `feature/SPEC-040-match-result-self-reporting`)
- **Spec / Diseño**: `docs/specs/SPEC-040-match-result-self-reporting/{spec,design}.md` (`Gate 1 Aprobado` / `Pendiente Gate 2`)
- **ADR**: `docs/adr/0010-match-result-proposals-jsonb-and-admin-supremacy.md`
- **Notion**: https://app.notion.com/p/44639948fd4481a09110c4c8bed87022?pvs=204 (`Pendiente Gate 2`)
- **Cambios realizados**:
  - Diseñada tabla `MatchResultProposal` (20 columnas, parciales `JSONB` aislados de `Set`, `proposerSlot` para autorización determinista Singles/Dobles, índice único parcial `MatchResultProposal_ActiveMatch_UQ`, 4 FKs en `alter.sql`) reflejada en `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `sql/insert-rbac.sql` (`32 → 33` permisos, nuevo `matches:report_self`) y script aditivo idempotente `sql/apply-match-proposals-update.sql`.
  - Diseñada arquitectura transaccional (`MatchesService.recordResultWithManager()` + cierre automático `RESOLVED_BY_ADMIN` garantizando supremacía del administrador), 8 endpoints REST (autoservicio Anti-IDOR + administración de disputas) y enriquecimientos en `GET /tournaments` (`openDisputesCount`) y `GET /tournaments/portal/:tourKey` (`activeProposal` + `actions`).
  - Diseñados componentes Frontend standalone (`PortalPendingResults`, `PlayerMatchReportModal`, `PlayerMatchReviewModal`, `TournamentDisputesBoard`, badge en `ManageTournaments` y `PlayerSidebar`) y matriz completa de pruebas para Equipo 4.
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 2 (`SPEC-040`)** antes de crear la rama e iniciar Equipo 3 (`team-3-implement`).

---

## 2026-12-29 — [SPEC-040] Análisis de Requisitos: Autorregistro de Resultados, Doble Confirmación y Disputas (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`) — **Detenido en Gate 1**
- **Rama**: `main` / `dev` sincronizadas tras PR #34 (`4f9eacb`); rama objetivo `feature/SPEC-040-match-result-self-reporting` (sin cambios de código aún)
- **Spec / Diseño**: `docs/specs/SPEC-040-match-result-self-reporting/spec.md` (`Pendiente Gate 1`)
- **Notion**: https://app.notion.com/p/44639948fd4481a09110c4c8bed87022?pvs=204 (`Pendiente Gate 1`)
- **Cambios realizados**:
  - Auditados `matches.controller.ts`, `matches.service.ts`, `match-result.dto.ts`, `sql/insert-rbac.sql`, `sql/insert-match-statuses.sql`, `match-result-modal.ts` y `tournament-workspace.html`.
  - Redactado `spec.md` con decisiones confirmadas por el Product Owner: motivo obligatorio + contramarcador opcional en disputas, edición/cancelación por el proponente mientras esté pendiente, regla de 1 integrante rival en Dobles, soporte para `COMPLETED`/`WALKOVER`/`RETIRED` sobre `PENDING`/`IN_PROGRESS`, pestaña `Disputas (N)` + alerta en lista de torneos (admin), acceso rápido `Resultados pendientes` (portal jugador), supremacía absoluta del administrador (`RESOLVED_BY_ADMIN`) y actualización completa de `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `sql/insert-rbac.sql` + script aditivo `sql/apply-match-proposals-update.sql`.
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 1 (`SPEC-040`)** para iniciar Equipo 2 (`team-2-design`).

---

## 2026-12-29 — [SPEC-039] Pulido UX del Portal del Jugador: Historial Finalizado, Ficha Propia, Tablas con Color y Modal de Partido
- **Equipo / Fase**: Implementación Backend + Frontend + Tests (sobre `feature/SPEC-039-player-portal-core`, sin cambios DDL)
- **Cambios realizados**:
  - **1. Historial solo ganados/perdidos**: `PlayersService.getPlayerMatchHistory()` excluye `PENDING` y `BYE` (solo devuelve `WIN`/`LOSS`); `app-player-match-history` filtra defensivamente a `WIN`/`LOSS`, elimina el chip `Pendientes` y usa 3 columnas uniformes en móvil (`≤ 640px`). Specs actualizadas (`player-match-history.spec.ts` back y front).
  - **2. Icono de perfil → ficha deportiva (solo lectura)**: `.user-card` en `PlayerSidebar` navega a `/portal/players/:myPlayerKey` (con `exact: true` también en `Directorio` para evitar doble highlight); `portal-player-detail` muestra el eyebrow `"Mi ficha deportiva"` y el botón `"Editar perfil y seguridad"` (`→ /portal/profile`) solo en la ficha propia.
  - **3. Tablas de torneos con color dinámico**: clases compartidas `.tour-themed-card`, `.tour-card-head`, `.tour-mx-table` y `.tour-mx-btn` centralizadas en `src/styles.css` (respetando `anyComponentStyle < 4.00 kB`) aplicadas a `Inscritos`, `Grupos`, `Tabla General`, matriz cruzada y tabla de partidos en `portal-tournament-detail`.
  - **4. Matriz cruzada, tabla de partidos y modal de detalle solo lectura**: nuevo organismo `app-match-detail-modal` (muestra estado, ganador, fecha/cancha, tabla set a set con tie-breaks/super TB, totales de sets y games; **0 botones de edición o PDF**); agregado `allowInspect` en `BracketTreeSvg`; debajo de cada tabla de grupo se muestran la matriz cruzada (`ROUND_ROBIN`) y la tabla de partidos, ambas interactivas abriendo el modal (al igual que `Mis Partidos` y las llaves).
- **Verificación**:
  - `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (`40/40` tablas, `57/57` FKs, `0` errores).
  - `nest build`: exit `0` | Jest Backend: **`45/45` suites, `257/257` tests PASSED**.
  - `tsc --noEmit`: exit `0` | `ng build --configuration production`: exit `0` (**`809.44 kB`** inicial, **`0` warnings `anyComponentStyle`**, `6` rutas SSR prerenderizadas).
  - Vitest Frontend (4 suites afectadas/nuevas): **`4/4` suites, `9/9` tests PASSED** (`match-detail-modal.spec.ts`, `player-match-history.spec.ts`, `player-sidebar.spec.ts`, `portal-tournament-detail.spec.ts`).
- **Pendientes / Bloqueos**: **Pendiente aprobación de Gate 3 (`SPEC-039`)** para ejecutar `sql/apply-player-portal-update.sql` en Neon, `git push` y abrir PR hacia `dev`.

---

## 2026-12-29 — [SPEC-039] Historial de Partidos Multi-Torneo en Perfiles de Jugador (Singles y Dobles)
- **Equipo / Fase**: Equipo 3 (Implementación Backend + Frontend + Tests) — sobre la rama `feature/SPEC-039-player-portal-core` (sin cambios DDL)
- **Rama**: `feature/SPEC-039-player-portal-core`
- **Cambios realizados**:
  - **BD (`sql/`)**: **0 cambios** (reutiliza `Match`, `PlayerMatch`, `Set`, `RecordStatusMatch`, `MatchStatus`, `Participation`, `TournamentStage`, `Tournament`, `Double`, `PlayerDouble`).
  - **Backend (`api-tamanaco/`)**:
    - `PlayersService.getPlayerMatchHistory(playerKey, { requireActive })` y `getMyMatchHistory(user)`: consulta multi-torneo (Singles + Dobles via `PlayerDouble`), orienta sets/games/score al slot del jugador (`1` o `2`), formatea tie-breaks y super tie-breaks igual que `StandingsService`, calcula `outcome` (`WIN | LOSS | PENDING | BYE`), maneja `WALKOVER`/`RETIRED`, ordena cronológicamente inverso (`matchDate DESC`, nulls al final) y sanitiza estrictamente la proyección pública (cero correos/teléfonos/cédulas/finanzas; preserva `isActive: false` en rivales/parejas dados de baja).
    - Endpoints en `PlayersController` (registrados antes de `:id`): `GET /players/me/matches` (`players:read_self`), `GET /players/directory/:id/matches` (`players:read_directory | players:read`, solo jugadores activos) y `GET /players/:id/matches` (`players:read | players:read_self`, con Anti-IDOR estricto).
    - Tests: nueva suite `api-tamanaco/src/players/services/player-match-history.spec.ts` + casos RBAC/Anti-IDOR en `player-portal-rbac-anti-idor.integration.spec.ts`.
  - **Frontend (`front-tamanaco/`)**:
    - Modelos `PlayerMatchHistory*` en `src/app/shared/models/player-portal.model.ts`, métodos en `PlayerPortalService` (`getMyMatches`, `getDirectoryPlayerMatches`) y `PlayersService` (`getPlayerMatches`).
    - Nuevo organismo reutilizable `app-player-match-history` (`src/app/shared/ui/organisms/player-match-history/`): responsive móvil/desktop, filtros por resultado (`Todos | Victorias | Derrotas | Pendientes`) y por torneo (cuando `≥ 2` torneos), enlaces clicables a torneos y jugadores activos (jugadores inactivos en texto plano), **0 botones PDF**, CSS `< 4.00 kB`.
    - Integrado en **3 vistas**: `portal-player-detail` (recarga reactiva vía `route.paramMap`), `portal-profile` (nueva pestaña `Historial de partidos` con carga lazy) y backoffice `details-player` (recarga reactiva vía `effect()` sobre `id()`, sin tocar `details-player.css`).
    - Tests: nuevo `player-match-history.spec.ts` y mock actualizado en `details-player.spec.ts`.
- **Verificación**:
  - `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (`40/40` tablas, `57/57` FKs, `0` errores).
  - `nest build`: exit `0` | Jest Backend: **`45/45` suites, `257/257` tests PASSED**.
  - `tsc --noEmit`: exit `0` | `ng build --configuration production`: exit `0` (**`807.42 kB`** inicial, **`0` warnings `anyComponentStyle`**, `6` rutas SSR prerenderizadas).
  - Vitest Frontend: **`68/70` suites, `182/184` tests PASSED** (solo los 2 fallos preexistentes `app.spec.ts` y `players-table.spec.ts`; `player-match-history.spec.ts` y `details-player.spec.ts` en verde).
- **Pendientes / Bloqueos**: **Pendiente aprobación de Gate 3 (`SPEC-039`)** para ejecutar `sql/apply-player-portal-update.sql` en Neon, `git push` y abrir PR hacia `dev`.

---

## 2026-12-29 — [SPEC-039] Implementación, Verificación Paralela y SQA en Verde (Portal del Jugador — Core)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura Ronda 1) y Equipo 4 (SQA Estático y Dinámico Ronda 1) — **Pendiente Gate 3**
- **Rama / Commits**: `feature/SPEC-039-player-portal-core` (`3a9e665` Gate 2 + `ADR-0009`, `8ffa4eb` SQL + Backend, `f958fab` Frontend)
- **Spec / Diseño**: `docs/specs/SPEC-039-player-portal-core/{spec,design}.md` · [ADR-0009](adr/0009-player-portal-soft-delete-and-directory-isolation.md)
- **Notion**: https://app.notion.com/p/44639948fd4481d9b16ff578df2224e1?pvs=204 (`Listo para Despliegue`)
- **Cambios realizados**:
  - **BD (`sql/` — `8ffa4eb`)**: columnas aditivas `isActive BOOLEAN NOT NULL DEFAULT TRUE` y `deletedAt TIMESTAMP NULL` en `Player` y `Profile` + índice parcial `Player_Active_IDX`; ampliación RBAC (`28 → 32` permisos: `players:update_self`, `players:delete_self`, `players:read_directory`, `tournaments:read_portal`; rol `PLAYER` recibe **8 permisos** incl. `storage:upload` acotado a `player-photo`); script aditivo idempotente `sql/apply-player-portal-update.sql` para Neon dev/prod (sin `drop.sql`, **40 tablas y 57 FKs** intactas).
  - **Backend (`api-tamanaco/` — `8ffa4eb`)**:
    - Entidades `Player` y `Profile` sincronizadas 1:1 (`isactive`, `deletedat`).
    - `auth/`: `PATCH /auth/me/email` y `PATCH /auth/me/password` (validan contraseña actual, `@Throttle` `8/min`, `BCRYPT_SALT_ROUNDS = 12`), bloqueo de login y **revocación inmediata de JWT** en `JwtAuthGuard` si `isActive === false`, y filtro `player.isActive = true` en `findUnlinkedPlayers()`.
    - `players/`: `GET/PATCH/DELETE /players/me` (autoservicio Anti-IDOR + `UpdateMyPlayerProfileDto` estricto sin categorías/ranking/roles/emails + **baja lógica transaccional** preservando `Account`/`Charge`/`Payment`/`Participation`/`Match`/`Stats`), `GET /players/directory` y `/players/directory/:id` (proyección pública sanitizada: `identityDocument`, `age` calculada en UTC, nombre, fotos, sexo, clubes, categorías/ranking y estadísticas; **sin** correo/teléfono/finanzas/RBAC).
    - `shared/` & `storage/`: acceso de lectura en `clubs`/`place` para `players:update_self`/`players:read_directory`; `StorageService` permite a `PLAYER` firmar exclusivamente `player-photo`.
    - **Bloqueos PDF para `PLAYER`**: `GET /finances/my-account/statement/export` restringido a `payments:read` y los 3 endpoints `/tournaments/my-tournaments/.../export` restringidos a `tournaments:read`.
    - `tournaments/`: `GET /tournaments/portal/my`, `/portal/explore`, `/portal/:tourKey` (detalle sanitizado sin morosidad/cargos/contacto + `myMatches`) y `/portal/:tourKey/participants/:parKey/stats` (enmascarando `docNumber` de terceros).
    - **Tests**: nueva suite `player-portal-rbac-anti-idor.integration.spec.ts` + actualización de `auth.service.spec.ts`, `tournaments-pdf-export-rbac.integration.spec.ts` y `payments-anti-idor.integration.spec.ts`.
  - **Frontend (`front-tamanaco/` — `f958fab`)**:
    - Nuevo icono `'compass'` en `icon-registry.ts`, modelos en `shared/models/player-portal.model.ts`, `PlayerLayout` y `PlayerSidebar` (desktop colapsable + móvil `.mob-header`/drawer + barra inferior de **4 iconos**: *Mis Torneos*, *Explorar Torneos*, *Directorio*, *Mi Estado de Cuenta*).
    - Feature `features/player-portal/`: `PlayerPortalService`, `portal-tournaments` (`my`/`explore`), `portal-tournament-detail` (reutiliza `BracketTreeSvg` y `ParticipantStatsModal` `[portalMode]="true"`, **0 botones PDF**), `portal-directory`, `portal-player-detail`, `portal-account` (solo lectura, **0 botones PDF**, **0 mutaciones**) y `portal-profile` (datos deportivos + clubes + fotos WebP NOS + categorías/ranking solo lectura + cambio correo/contraseña + modal *bottom-sheet* baja lógica).
    - Rutas `/portal/**` (`RenderMode.Client`), redirect `/my-profile` → `/portal/my-tournaments`, `Disallow: /portal/` en `robots.txt`, redirect de `login.ts`/`guest.guard.ts` para `PLAYER`, `AuthService.applyAuthResponse()`.
    - **Tests Vitest**: nuevos `player-sidebar.spec.ts`, `portal-account.spec.ts`, `portal-directory.spec.ts`, `portal-tournaments.spec.ts`, `portal-profile.spec.ts` + actualización de `login.spec.ts` y `auth.guard.spec.ts`.
- **Verificación y SQA**:
  - `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (`40/40` tablas, `40` drop tables, `57/57` FKs, `0` errores).
  - `nest build`: exit `0` | Jest Backend: **`44/44` suites, `253/253` tests PASSED**.
  - `tsc --noEmit`: exit `0` | `ng build --configuration production`: exit `0` (**`794.67 kB`** inicial, **`0` warnings `anyComponentStyle`**, lazy chunks portal).
  - Vitest Frontend: **`67/69` suites, `179/181` tests PASSED** (solo los 2 fallos preexistentes `app.spec.ts` y `players-table.spec.ts`; **`0` regresiones**).
  - **Equipo 3 (`verify_implementation.py`) — Ronda 1**: **`PASS`** (`db: PASS`, `backend: PASS`, `frontend: PASS`, **`0` bloqueantes**).
  - **Equipo 4 (`run_sqa_pipeline.py`) — Ronda 1**: **`PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**; E2E live-DB omitido porque `DATABASE_URL_TEST`/Docker están offline).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 3 (`SPEC-039`)** para ejecutar `sql/apply-player-portal-update.sql` en Neon (si aplica), `git push` y abrir PR hacia `dev`. Advertencias no bloqueantes registradas en `PROJECT_CONTEXT.md`.

---

## 2026-12-29 — [DESIGN-039] Diseño Técnico: Portal del Jugador (Core) (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`) — **Detenido en Gate 2**
- **Rama**: `dev` (sin cambios de código ni commit aún; rama objetivo `feature/SPEC-039-player-portal-core`)
- **Spec / Diseño**: `docs/specs/SPEC-039-player-portal-core/{spec,design}.md` (`Gate 1 Aprobado` / `Pendiente Gate 2`)
- **ADR**: `docs/adr/0009-player-portal-soft-delete-and-directory-isolation.md`
- **Notion**: https://app.notion.com/p/44639948fd4481d9b16ff578df2224e1?pvs=204 (`Pendiente Gate 2`)
- **Cambios realizados**:
  - Diseñada la baja lógica aditiva (`isActive BOOLEAN NOT NULL DEFAULT TRUE`, `deletedAt TIMESTAMP NULL` en `Player` y `Profile` + índice parcial `Player_Active_IDX`, script idempotente `sql/apply-player-portal-update.sql`, sin `drop.sql`) con revocación inmediata en `AuthService`/`JwtAuthGuard`.
  - Diseñada la ampliación RBAC (`28 → 32` permisos: `players:update_self`, `players:delete_self`, `players:read_directory`, `tournaments:read_portal`; `PLAYER` recibe `8` permisos incl. `storage:upload` acotado a `player-photo`).
  - Definidos contratos REST completos (`/auth/me/email`, `/auth/me/password`, `/players/me`, `/players/directory`, `/tournaments/portal/**`), proyecciones sanitizadas (incl. `identityDocument` y `age` en directorio; sin correo/teléfono/finanzas/RBAC) y **bloqueo `403`** para `PLAYER` en exportaciones PDF de Finanzas y Torneos.
  - Diseñada arquitectura Frontend (`/portal/**`, `RenderMode.Client`, redirect `/my-profile` → `/portal/my-tournaments`, `PlayerLayout` + `PlayerSidebar` desktop/móvil 4 iconos, 6 páginas standalone con signals y reutilización de `BracketTreeSvg`/`GlobalStandingsTable`/`ParticipantStatsModal` sin PDF).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 2 (`SPEC-039`)** antes de crear la rama e iniciar Equipo 3 (`team-3-implement`).

---

## 2026-12-29 — [SPEC-039] Análisis de Requisitos: Portal del Jugador (Core) (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`) — **Detenido en Gate 1**
- **Rama**: `dev` (sin cambios de código; rama objetivo `feature/SPEC-039-player-portal-core`)
- **Spec / Diseño**: `docs/specs/SPEC-039-player-portal-core/spec.md` (`Pendiente Gate 1`)
- **Notion**: https://app.notion.com/p/44639948fd4481d9b16ff578df2224e1?pvs=204 (`Pendiente Gate 1`)
- **Cambios realizados**:
  - Auditados `sql/insert-rbac.sql`, `sql/alter.sql` (hallazgo crítico `ON DELETE CASCADE` sobre `Player`), `tournaments-self.service.ts`, `tournaments.controller.ts`, `finances-accounts.controller.ts`, `players.controller.ts`, `auth.controller.ts`, `storage.controller.ts` y `app.routes.ts`.
  - Redactado `spec.md` con decisiones confirmadas por el Product Owner: división en `SPEC-039` (Core) + `SPEC-040` (autorregistro/confirmación/disputas), baja lógica del perfil propio preservando historial financiero/deportivo, campos editables (incl. clubes; categorías/ranking solo lectura), ficha pública del directorio (incl. documento de identidad y edad calculada, sin correo/teléfono/finanzas/cuentas RBAC), exportación PDF deshabilitada para `PLAYER` en Finanzas y Torneos, y barra inferior móvil de 4 iconos (`Mis Torneos`, `Explorar Torneos`, `Directorio`, `Mi Estado de Cuenta`).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 1 (`SPEC-039`)** para iniciar Equipo 2 (`team-2-design`). *(Nota: en Notion, la propiedad `Spec en Git` dio `property_not_found` en `notion-create-pages` y la ruta quedó registrada al inicio del cuerpo de la página.)*

---

## 2026-12-29 — [UI/UX] Auditoría Móvil, Jerarquía Semántica HTML y Retiro de `finances-nav`
- **Equipo / Fase**: Implementación Frontend (`front-tamanaco/`) — sin cambios en BD ni Backend
- **Rama**: `feature/ui-mobile-typography-hierarchy` (desde `dev`; sin push ni merge aún)
- **Cambios realizados (`front-tamanaco/`)**:
  - **Tokens, utilidades tipográficas y responsive global (`src/styles.css`)**: ajuste fluido de pisos `clamp()` en `--text-lg`, `--text-xl` y `--text-kpi`, y escala ampliada de `<h1>` en móvil y desktop (`--text-page-title: clamp(1.5rem, 1.25rem + 1.2vw, 2.15rem)`, `--text-hero-title: clamp(1.55rem, 1.3rem + 1.35vw, 2.25rem)`, `letter-spacing: -0.025em`, `line-height: 1.15`); nuevas utilidades `.ui-section-title`, `.ui-subhead` y `.ui-eyebrow`; `.ui-sticky-bar` a `top: 58px` en `≤ 768px`; targets táctiles elevados en `@media (pointer: coarse)` (`.ui-btn` `42px`, `.ui-btn-sm`/`.ui-btn-icon` `40px`, `.ui-btn-xs` `34px`); pista visual de scroll horizontal en `.ui-table-scroll` (`max-height: none` en `≤ 768px`); **`.ui-kpi-grid` en 2 columnas (`≤ 640px`)** con última impar a ancho completo (`:nth-child(odd):last-child { grid-column: 1 / -1 }`); **`.ui-tabs` en grid uniforme de 2 columnas (`≤ 768px`)** (`min-height: 44px`, wrap centrado y última impar a ancho completo); encabezados/botones/tablas/modales compactados en `≤ 480px`; y overrides móviles scoped para componentes al borde de `4.00 kB` (`app-groups-board`, `app-bracket-tree-svg`, `app-stage-pipeline-map`, `app-player-self-profile`, `app-details-player`, `app-match-result-modal`).
  - **Semántica HTML y micro-fixes**: `auth-header` (`<h1>` → `<p class="auth-brand-name">`), `login` (`<h2>Iniciar sesión</h2>` → `<h1>`), `legal-page` a tokens `--text-page-title`/`--text-lg`, `empty-state` (`<h3>` → `<p>`), `backoffice-sidebar` **visual y estructuralmente intacto** con solo 2 micro-fixes (`<h3>` → `<strong>` en nombre de usuario y `var(--text-primary)` → `var(--text-main)` en `.mob-menu-btn`).
  - **Módulo de Torneos**: etiqueta `"Árbol de Llaves (SVG)"` → `"Árbol de Llaves"` en `tournament-workspace`, hero compacto en `≤ 480px`, filtros y acciones de tarjeta en 2 columnas en `manage-tournaments`, jerarquía `<h2>` grupo / `<h3>` subsecciones en `groups-board`, `headingLevel` input en `bracket-tree-svg` (`h2` en workspace, `h3` en `player-self-profile`), controles móviles en `global-standings-table` y headings a tokens en `stage-pipeline-map`.
  - **Finanzas y Mi Perfil**: **eliminado `app-finances-nav` (`FinancesNav`) en desktop y móvil** de `manage-finances`, `manage-charges`, `manage-payments` y `manage-products` + carpeta `components/finances-nav/` borrada; limpiado CSS muerto de `manage-finances.css`; grillas de filtros móviles en `manage-charges`/`manage-payments`; `.metrics`/`.actions-bar`/`.period-form` en 2 columnas en `account-details`; eliminado padding duplicado en `create-product`; jerarquía `<h2>` torneo → `<h3>` fase → `<h4>` grupo en `player-self-profile`.
  - **Jugadores, Cuentas y Modales *Bottom-Sheet***: unificados `create-players` (incluido el botón **Volver a jugadores** migrado de `.back-link` a `.ui-btn.ui-btn-secondary.ui-btn-sm` en `.page-topbar` y limpieza de CSS muerto) y `manage-accounts` al encabezado plano `.ui-page-header`; `<h3>` semántico en matriz de roles de `manage-accounts`; `details-player` con tokens `--text-hero-title`/`--text-lg`; chips/paginación móvil en `players-table`; **formato *bottom-sheet* (`≤ 640px`, `max-height: 92dvh`, `safe-area-inset-bottom`)** en `finance-modal` y `account-action-modal`; y corregidos los saltos `<h2> → <h4>` a `<h3>` en `stage-wizard-modal`, `match-result-modal` y `participant-stats-modal`.
- **Decisiones tomadas**: mantener intacto `.mob-header`/`.mob-bottom-nav`, eliminar `FinancesNav` en desktop y móvil, KPIs en 2 columnas + impar full-width, `.ui-tabs` en grid uniforme de 2 columnas + wrap, modales *bottom-sheet* en móvil y encabezados de página planos unificados.
- **Verificación**:
  - Búsqueda residual `finances-nav`/`FinancesNav`: `NO_FINANCES_NAV_REFS`.
  - `tsc -p tsconfig.app.json --noEmit`: exit `0`.
  - `ng build --configuration production`: exit `0`, **`0` warnings `anyComponentStyle` (`> 4.00 kB`)**, **`6` rutas SSR prerenderizadas**, total inicial `777.19 kB` (`styles.css`: `25.43 kB` raw / `4.70 kB` transfer).
  - `ng test --watch=false`: **`62/64` suites, `171/173` tests PASSED** (solo los 2 fallos preexistentes `app.spec.ts` y `players-table.spec.ts`; **`0` regresiones**).
- **Pendientes / Bloqueos**: revisión visual del usuario en teléfono y confirmación antes de hacer push / PR hacia `dev`.

---

## 2026-12-29 — [UI/UX] Header Móvil con Menú Hamburguesa + Barra Inferior de 4 Iconos (y Ajustes Post-Auditoría)
- **Equipo / Fase**: Implementación Frontend (`front-tamanaco/`) — sin cambios en BD ni Backend
- **Rama / Commits**: `feature/ui-ux-polish-responsive` (`f22695a`, `f3899a8`, `05d9674`, y este commit)
- **Cambios realizados (`front-tamanaco/`)**:
  - **Navegación móvil (`≤ 768px`)** — reemplaza la Tab Bar con etiquetas por:
    - **Header fijo superior (`.mob-header`, `58px`)**: logo Tamanaco (`tamanaco-logo.webp`) + nombre a la izquierda y botón hamburguesa (`.mob-menu-btn`, ícono `menu`/`x`) a la derecha que abre un **drawer lateral** con todas las opciones del sidebar (usuario/rol, Torneos, Jugadores, Finanzas, Cuentas, Desconectarse — respetando RBAC).
    - **Barra inferior fija (`.mob-bottom-nav`, `58px + safe-area-inset-bottom`)**: **solo 4 iconos sin texto** (`aria-label`/`title`, protegidos por RBAC): Ver torneos (`trophy`), Ver jugadores (`users`), Cuentas corrientes (`wallet`) y Gestor de cuentas (`shield`).
    - Desktop/tablet (`≥ 769px`) mantiene intacto el sidebar sticky/colapsable (`248px`/`64px`).
    - Nuevo ícono `'menu'` en `icon-registry.ts`, `mobileMenuOpen` signal + cierre automático en navegación, backdrop y `Escape`.
    - `backoffice-sidebar.css` 100% autocontenido y compactado bajo el presupuesto de `4.00 kB`.
  - **Ajustes previos incluidos en la rama**: header limpio en `players-table` y exclusión de jugadores ya inscritos (Singles y Dobles) en `inscription-modal` (`f22695a`); fix de overflow en `match-flyer-modal` (`f3899a8`).
- **Verificación**:
  - `tsc -p tsconfig.app.json --noEmit`: exit `0`.
  - `ng test --watch=false --include src/app/shared/ui/sidebars/backoffice-sidebar/backoffice-sidebar.spec.ts`: **`6/6` tests PASSED**.
  - `ng build --configuration production`: exit `0`, **`0` warnings `anyComponentStyle`**, **`6` rutas SSR prerenderizadas**, total inicial `773.98 kB`.
- **Pendientes / Bloqueos**: revisión visual del usuario en teléfono y confirmación para push / PR hacia `dev`.

---

## 2026-12-29 — [UI/UX] Pulido Integral, Tokens, Contraste WCAG, WebP, Tab Bar Apple HIG y Responsive (Pasos 1–6)
- **Equipo / Fase**: Diseño/Implementación Frontend (`front-tamanaco/`) — sin cambios en BD ni Backend
- **Rama / Commits**: `feature/ui-ux-polish-responsive` (desde `dev` `a955f7d`; commits `58ef9c3` Paso 1, `72b767f` Paso 2, `3ebe0a9` Paso 3, `b1754b2` Paso 4, `b3947b9` Paso 5, y commit Paso 6)
- **Spec / Diseño**: N/A (auditoría y ejecución por etapas aprobadas por el usuario)
- **Cambios realizados (`front-tamanaco/`)**:
  - **Paso 1 (`58ef9c3`) — Tokens y CSS base**: escala tipográfica fluida `clamp()`, 4 niveles de elevación, `--z-*`, `--container-max`/`--container-wide` + `.ui-page-wide`, `.ui-tabular`, `prefers-reduced-motion` global y **0 `#hex`** en 12 hojas CSS legacy (`player-create-form.css` bajó de `4596 B` a `3869 B`).
  - **Paso 2 (`72b767f`) — Botones y pestañas**: `.ui-btn-xs`, `.ui-btn-lg`, `.ui-btn.is-loading` con spinner CSS puro, targets táctiles `pointer: coarse`, sistema unificado `.ui-tabs`/`.ui-tab`/`.ui-tabs-underline`, migración de `.btn-*`/`.tab-btn` duplicados en 9 componentes y `<app-icon name="x" />` en `account-action-modal` (`-1.00 kB` en bundle inicial).
  - **Paso 3 (`3ebe0a9`) — Elevaciones y animaciones**: `.ui-card-flat`, `.ui-card-interactive`, keyframes globales `ui-fade-in`/`ui-scale-in`, `z-index: var(--z-toast)` en `toast-container`, radios normalizados y hover táctil en tarjetas de torneo, fases, llaves y `match-result-modal`.
  - **Paso 4 (`b1754b2`) — Contraste WCAG dinámico y micro-interacciones**: `getContrastRatio()` y `ensureReadableOnSurface()` en `tournament-theme.util.ts` (`--tour-hero-end`, `--tour-*-ink` `>= 5.2:1`, `--tour-*-line` `>= 2.8:1`), scrim dinámico en `player-self-profile` y transiciones en `groups-board`/`bracket-tree-svg`/`global-standings-table`.
  - **Paso 5 (`b3947b9`) — Imágenes, WebP y fallbacks**: generado `public/images/logos/tamanaco-logo.webp` (`36,800 B` vs `814,161 B` PNG, `-95.5%`; `.png` intacto para OG/PDFs), creada `ImgFallbackDirective` (`img[appImgFallback]` + spec `3/3`), `fetchpriority="high"` + `width`/`height` *above-the-fold*, `loading="lazy" decoding="async"` *below-the-fold*, `object-fit: contain` en `.tour-logo-sm img` y fallbacks a iniciales en `players-table`/`details-player`.
  - **Paso 6 — Responsive + 4 mejoras solicitadas**:
    - **Tab Bar inferior Apple HIG (`≤ 768px`)**: ícono + etiqueta corta de 1 palabra (`Perfil`, `Torneos`, `Jugadores`, `Finanzas`, `Cuentas`), cierre mutuo de submenús (*sheet* inferior sin solapes), safe-area iOS y media query centralizada en `styles.css` (`backoffice-sidebar.css` bajó a `3193 B`).
    - **Tablet (`769–1024px`) y Pantallas anchas (`1920px+`)**: padding adaptado en `backoffice-layout.css` y `.ui-page-wide` (`1600px`) aplicado **solo a Torneos** (`manage-tournaments` y `tournament-workspace`).
    - **Nodos de llaves más amplios**: `bracket-layout.util.ts` ampliado (`272×106`, `COL_GAP = 72`, `BASE_ROW_GAP = 32`) + tipografía/padding/iconos más cómodos en `bracket-tree-svg`.
    - **Fix `*` de `Color primario`**: `.color-field label` en fila horizontal alineada en `manage-tournaments.css`.
    - **KPIs unificados en Torneos**: 4 `.ui-kpi-card` con iconos coloreados (estilo Pagos/Jugadores) reemplazando `.stat-pill` en `manage-tournaments`.
    - **Tablas con vida y color**: `players-table` con header degradado navy/primary, toolbar azulada, chips interactivos de filtro por sexo (`Todos`/`Masculino`/`Femenino`), contador pill y hover suave; tabla de *Inscripciones* en `tournament-workspace` coloreada dinámicamente con la paleta del torneo (`--t-p`, `--t-s-line`, `--t-p-soft`).
    - **Breakpoints consolidados (`480 / 768 / 1024 / 1920`)**: `.view-toggle` y `.promote-sel` de `groups-board` adaptados a móvil en `styles.css`, `player-self-profile.css`, `finance-modal.css` y `player-create-form.css`.
- **Decisiones tomadas**: Tab Bar Apple HIG (no drawer hamburguesa en móvil); `.ui-page-wide` exclusivamente en Torneos; WebP en UI conservando PNG para OG/PDFs; ejecución incremental por pasos con verificación en cada commit.
- **Verificación final**:
  - `tsc -p tsconfig.app.json --noEmit`: exit `0`.
  - `ng test --watch=false`: **`62/64` suites, `170/172` tests PASSED** (incl. nuevas pruebas en `tournament-theme.util.spec.ts`, `img-fallback.directive.spec.ts` y `backoffice-sidebar.spec.ts`; solo los 2 fallos preexistentes `app.spec.ts` y `players-table.spec.ts`, **`0` regresiones**).
  - `ng build --configuration production`: exit `0`, **`0` warnings `anyComponentStyle`**, **`6` rutas SSR prerenderizadas**, total inicial `769.65 kB` (`styles.css`: `21.35 kB` raw / `4.09 kB` transfer).
- **Pendientes / Bloqueos**: pendiente revisión visual del usuario en local y confirmación para push / PR hacia `dev`.

---

## 2026-12-29 — [SPEC-038] Implementación, Verificación Paralela y SQA en Verde (Metadatos, Legales y Seguridad)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura Rondas 1 y 2) y Equipo 4 (SQA Estático y Dinámico) — **Pendiente Gate 3**
- **Rama / Commits**: `feature/SPEC-038-app-metadata-legal-pages-and-security-hardening` (`0ba6211` Gate 2, `59f1280` backend, `486735b` frontend/CI, `719bc8c` fix guards/specs)
- **Spec / Diseño**: `docs/specs/SPEC-038-app-metadata-legal-pages-and-security-hardening/{spec,design}.md`
- **Notion**: https://app.notion.com/p/44539948fd4481c8a9d9c2ef90592438?pvs=204 (`Listo para Despliegue`)
- **Cambios realizados**:
  - **BD (`sql/`)**: **0 cambios DDL ni semillas** (40 tablas, 57 FKs, 28 permisos RBAC).
  - **Backend (`api-tamanaco/` — `59f1280`)**:
    - Dependencias: `+helmet`, `+@nestjs/throttler`, `-mysql2`.
    - `main.ts`: `trust proxy = 1` (Cloud Run), `disable('x-powered-by')`, `helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })` y límite `json`/`urlencoded` de `1mb`.
    - `app.module.ts` / `app.controller.ts` / `auth.controller.ts`: `ThrottlerGuard` global (`120/min`), `@Throttle` en `POST /auth/login` (`8/min`, configurable vía `THROTTLE_LOGIN_LIMIT`), `@SkipThrottle()` en `GET /health`, y TLS estricto hacia PostgreSQL (`DB_SSL_REJECT_UNAUTHORIZED`, default `true`).
    - Auth & DTOs: `LoginDto` (`@MaxLength(255/72)`), `BCRYPT_SALT_ROUNDS = 12` (retrocompatible con `10`), `Profile.hashPassword` con `select: false` (y `addSelect` solo en login), migración de `CreatePlaceDto`/`CreatePlayerClubDto`/`CreateVerificationDto` a `class-validator`, `@MaxLength(500)` + `SAFE_MEDIA_REF_REGEX` en `CreatePlayerDto.photoOne`/`photoTwo`.
    - Nuevo `src/auth/security-hardening.integration.spec.ts` (`5/5` tests).
  - **Frontend & CI (`front-tamanaco/`, `.github/workflows/ci.yml` — `486735b`, `719bc8c`)**:
    - `index.html` (meta `description`, `theme-color: #041162`, `author`, `canonical`, Open Graph `es_VE` y Twitter Card), `public/manifest.webmanifest`, `public/robots.txt` y `TamanacoTitleStrategy` (títulos dinámicos por ruta).
    - `vercel.json`: 6 cabeceras HTTP (`HSTS`, `nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy` y `CSP` calibrado para Cloud Run, Neon Storage y `blob:`/`data:`).
    - Páginas públicas prerenderizadas `/legal/privacidad` y `/legal/terminos` bajo `AuthLayout` (`tamanaco.ven@gmail.com`, **Tamanaco Asociación Deportiva**, Neon/Cloud Run/Vercel, `localStorage` sin cookies de rastreo, flyers 9:16 y menores/LOPNNA), enlazadas desde `auth-footer`, `backoffice-footer`, `login` y `player-self-profile` (`player-self-profile.css` sin modificar).
    - `AuthService` + `authGuard`/`playerSelfGuard` preservan token ante errores transitorios `0`/`5xx` y solo limpian sesión ante `401`/`403` (o usuario autenticado sin permisos válidos).
    - `login.ts`/`login.html`: `maxlength` `255`/`72` y manejo de `429`.
    - `ci.yml`: `THROTTLE_LOGIN_LIMIT: '100'` en job E2E y `npm audit --omit=dev --audit-level=high` (`continue-on-error: true`).
    - Tests: nuevos `tamanaco-title.strategy.spec.ts`, `privacy-policy.spec.ts`, `terms-of-use.spec.ts`; ampliados `auth.service.spec.ts`, `auth.guard.spec.ts`; `provideRouter([])` añadido en specs de footers/layouts.
- **Verificación y SQA**:
  - `nest build`: exit `0` | `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (40/40 tablas, 40 drop tables, 57/57 FKs, 0 errores).
  - Jest Backend: **`43/43` suites, `249/249` tests PASSED**.
  - `tsc --noEmit`: exit `0` | `ng build --configuration production`: exit `0` (**`761.16 kB`** inicial, **`0` warnings CSS `anyComponentStyle`**, **`6` rutas SSR prerenderizadas** incl. `/legal/privacidad` y `/legal/terminos`).
  - Vitest (`SPEC-038` targeted): **`9/9` suites, `36/36` tests PASSED** (incl. footers/layouts `7/7` tras `719bc8c`).
  - **Equipo 3 (`verify_implementation.py`)**: Ronda 1 detectó 2 bloqueantes en frontend (guards llamando `clearSession()` en `5xx`/red y specs de footers/layouts sin `provideRouter([])`, corregidos en `719bc8c`); **Ronda 2: `PASS`** (`db`, `backend`, `frontend` — `0` bloqueantes).
  - **Equipo 4 (`run_sqa_pipeline.py`)**: **`PASS`** (`static`, `dynamic` — `0` defectos; E2E live-DB omitido porque `DATABASE_URL_TEST`/Docker puerto `5433` están offline).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 3 (`SPEC-038`)** para `git push`, creación de PR hacia `dev` (y release a `main` si el usuario lo indica). Advertencias no bloqueantes registradas en `PROJECT_CONTEXT.md`.

---

## 2026-12-29 — [DESIGN-038] Diseño Técnico de Metadatos, Páginas Legales y Endurecimiento de Seguridad (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`) — **Detenido en Gate 2**
- **Rama**: `dev` (sin cambios de código; rama objetivo `feature/SPEC-038-app-metadata-legal-pages-and-security-hardening`)
- **Spec / Diseño**: `docs/specs/SPEC-038-app-metadata-legal-pages-and-security-hardening/{spec,design}.md` (`Gate 1 Aprobado` / `Pendiente Gate 2`)
- **Notion**: https://app.notion.com/p/44539948fd4481c8a9d9c2ef90592438?pvs=204 (`Pendiente Gate 2`)
- **Cambios realizados**:
  - Diseñada la arquitectura de defensa en profundidad en 4 capas (**0 cambios DDL**, **0 permisos RBAC nuevos**): `helmet` (`crossOriginResourcePolicy: 'cross-origin'`), `trust proxy = 1`, límite JSON `1mb`, `@nestjs/throttler` (`120/min` global, `8/min` en `/auth/login`, `@SkipThrottle()` en `/health`), `DB_SSL_REJECT_UNAUTHORIZED` (`true` por defecto), `LoginDto` (`@MaxLength(255/72)`), `BCRYPT_SALT_ROUNDS = 12`, `Profile.hashPassword` (`select: false` + `addSelect` solo en login), migración de `CreatePlaceDto`/`CreatePlayerClubDto`/`CreateVerificationDto` a `class-validator`, `@MaxLength(500)` + regex seguro en `CreatePlayerDto.photoOne`/`photoTwo`, eliminación de `mysql2`, cabeceras HTTP + CSP en `vercel.json`, `index.html` OG/Twitter + `manifest.webmanifest` + `robots.txt` + `TamanacoTitleStrategy`, páginas públicas prerenderizadas `/legal/privacidad` y `/legal/terminos`, sesión frontend resiliente (limpia solo en `401`/`403`) y `npm audit` en `ci.yml`.
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 2 (`SPEC-038`)** antes de crear la rama e implementar.

---

## 2026-12-29 — [SPEC-038] Análisis de Requisitos: Metadatos, Páginas Legales y Endurecimiento de Seguridad (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`) — **Detenido en Gate 1**
- **Rama**: `dev` (sin cambios de código; rama objetivo `feature/SPEC-038-app-metadata-legal-pages-and-security-hardening`)
- **Spec / Diseño**: `docs/specs/SPEC-038-app-metadata-legal-pages-and-security-hardening/spec.md` (`Pendiente Gate 1`)
- **Notion**: https://app.notion.com/p/44539948fd4481c8a9d9c2ef90592438?pvs=204 (`Pendiente Gate 1`)
- **Cambios realizados**:
  - Auditoría de seguridad solo-lectura identificando hallazgos reales (sin rate limit ni `@MaxLength(72)` en `/auth/login`, sin `helmet` ni headers/CSP en `vercel.json`, `rejectUnauthorized: false` en PostgreSQL, `CreatePlaceDto` interface, `photoOne`/`photoTwo` sin validación de esquema, `Profile.hashPassword` sin `select: false`, `mysql2` sin uso, `BCRYPT_SALT_ROUNDS = 10` y cierre de sesión ante `5xx`/red).
  - Redactado `spec.md` (0 cambios DDL) con contacto oficial `tamanaco.ven@gmail.com`, dominio `tamanaco-tennis-management.vercel.app`, 7 escenarios *Given/When/Then* y exclusión explícita de revocación inmediata de JWT / cookies `HttpOnly` (diferido).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 1 (`SPEC-038`)** para iniciar Equipo 2 (`team-2-design`).

---

## 2026-12-29 — [FIX] Proxy autenticado `/storage/media` para evitar CORS en Flyers con Neon Object Storage
- **Equipo / Fase**: Fix urgente de producción (`fix/flyer-media-cors-proxy` → `dev` → `main`)
- **Commits**: `e5fc00f` (backend), `6a1a508` (frontend)
- **Causa raíz**: Neon Object Storage (`*.storage.*.aws.neon.tech`) no devuelve `Access-Control-Allow-Origin` en respuestas `GET`, bloqueando tanto `<img crossorigin="anonymous">` en la vista previa del flyer como `fetch(..., { mode: 'cors' })` en la exportación PNG Canvas.
- **Cambios realizados**:
  - **BD (`sql/`)**: **0 cambios DDL ni semillas**.
  - **Backend (`api-tamanaco/` — `e5fc00f`)**:
    - `ObjectStoragePort.getObject()` + `S3CompatibleStorageAdapter.getObject()` (`GetObjectCommand` → `Buffer`).
    - `GetMediaQueryDto` + `StorageService.getConfirmedObject()` (anti-SSRF: valida `isManagedObjectKey`, exige registro `MediaObject` con `status = 'CONFIRMED'`).
    - `GET /storage/media?key=...` autenticado por `JwtAuthGuard` en `StorageController` (`Cache-Control: private, max-age=3600`, CORS gestionado por Cloud Run).
    - Tests unitarios en `storage.service.spec.ts` (`CONFIRMED`, `PENDING`/missing `404`, URL externa `400`).
  - **Frontend (`front-tamanaco/`)**:
    - `match-flyer-modal.html`: eliminado `crossorigin="anonymous"` de las etiquetas `<img>` de la vista previa HTML.
    - `StorageUploadService`: nuevos `extractManagedObjectKey()` y `getMediaBlob()`.
    - `match-flyer-renderer.util.ts` / `match-flyer-modal.ts`: descarga de fotos/sponsor gestionados vía `GET /storage/media?key=...` antes del fallback directo CORS.
- **Verificación**:
  - Backend: `nest build` exit `0` | `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (40/40 tablas, 57/57 FKs, 0 errores) | Jest `src/storage/`: **`4/4` suites, `27/27` tests PASSED**.
  - Frontend: `tsc --noEmit` exit `0` | `ng build --configuration production`: exit `0` (**`758.15 kB`**, **`0` warnings CSS `anyComponentStyle`**) | Vitest `tournaments/**/*.spec.ts`: **`16/16` suites, `49/49` tests PASSED**.
- **Pendientes / Despliegue**: Vercel despliega frontend automáticamente tras el merge a `main`; redesplegar `api-tamanaco` en Cloud Run (`us-east5`) para habilitar `GET /storage/media`.

---

## 2026-12-29 — [SPEC-036+] Flyers Automáticos de Partidos (9:16, 1080×1920 PNG) con Canvas Nativo
- **Equipo / Fase**: Equipo 3 (Implementación + Pruebas Unitarias) — **Pendiente Gate 3 junto con `SPEC-036`**
- **Rama / Commits**: `feature/SPEC-036-tournaments-standings-and-brackets-pdf-exports` (`d58f6b9` backend, `783fd3e` frontend)
- **Cambios realizados**:
  - **BD (`sql/`)**: **0 cambios DDL ni semillas** (40 tablas, 57 FKs, 28 permisos RBAC).
  - **Backend (`api-tamanaco/` — `d58f6b9`)**:
    - `tournaments.service.ts` (`mapDetail`): expone `photoUrl` resuelto desde `pl.photoOne` (Neon Object Storage) en `participations[].players[]` para Singles y Dobles.
    - `stages.service.ts` (`getTournamentGraph`): incluye relación `pitchMatches.pitch` y expone `scheduledAt` (ISO más reciente) y `pitchName` (`description` o `Cancha <pitchNumber>`) en cada partido.
  - **Frontend (`front-tamanaco/` — 0 dependencias npm nuevas)**:
    - Nuevo icono `'camera'` en `icon-registry.ts`; `photoUrl?`, `scheduledAt?` y `pitchName?` en `tournament.model.ts`.
    - `src/app/features/tournaments/utils/match-flyer-renderer.util.ts`: renderizador nativo HTML5 Canvas **`1080 × 1920 px`** (SSR-safe, zero-dependency) con fondo deportivo oscuro y gradientes diagonales `135deg`, líneas sutiles de cancha, cortes poligonales/inclinados (`skew`), paleta dinámica del torneo (`primary`/`secondary`/`tertiary`), encabezado con logo del torneo y franja de fase (`SEMIFINAL`, `FINAL`, `GRUPO A · RONDA N`, categoría y modalidad), círculos dobles brillantes para fotos Singles o solapados para Dobles con fallback automático a avatar deportivo con iniciales ante error/CORS (timeout 4s), insignia `VS`, panel inclinado con marcador gigante o **PRÓXIMO PARTIDO** (fecha/hora y cancha), footer **Tamanaco Asociación Deportiva** + logo de **Patrocinante** (`Presentado por`) si está disponible, y descarga PNG `Flyer_Partido_Jugador1_vs_Jugador2.png`.
    - `MatchFlyerModal` (`components/match-flyer-modal/`): vista previa CSS nativa 9:16 con unidades proporcionales `cqw` (responsive, sin cortes ni solapamientos), variables `--t-primary`/`--t-secondary`/`--t-tertiary`, campos opcionales de fecha/hora y cancha en vivo para partidos pendientes, y botón **Descargar Imagen PNG**. CSS compactado a **`4024 B`** brutos (`0` warnings `anyComponentStyle`).
    - Botón discreto **`Compartir Flyer`** (`<app-icon name="camera" />`) integrado en `BracketTreeSvg` (tarjetas no-BYE sin disparar `matchSelected`), `GroupsBoard` (filas de partidos no-BYE) y `MatchResultModal` (footer), todos cableados a `MatchFlyerModal` en `TournamentWorkspace`.
    - **Tests**: nuevos `match-flyer-renderer.util.spec.ts` (5 tests) y `match-flyer-modal.spec.ts` (3 tests); ampliados `bracket-tree-svg.spec.ts` y `groups-board.spec.ts`.
- **Verificación**:
  - Backend: `nest build` exit `0` | `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (40/40 tablas, 57/57 FKs, 0 errores) | Jest `src/tournaments/`: **`15/15` suites, `75/75` tests PASSED**.
  - Frontend: `tsc -p tsconfig.app.json --noEmit` exit `0` | `ng build --configuration production`: exit `0`, bundle inicial **`757.72 kB`**, **`0` warnings CSS `anyComponentStyle` (`> 4.00 kB`)**, 3 rutas SSR prerenderizadas | Vitest (`tournaments/**/*.spec.ts` + `player-self-profile.spec.ts`): **`17/17` suites, `54/54` tests PASSED**.
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 3 (`SPEC-036`)** para `git push`, creación de PR y merge hacia `dev`.

---

## 2026-12-29 — [SPEC-036] Fix de reglas de desempate, efectividad completa (`%`), estadísticas detalladas y SQA PASS
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura Rondas 1 y 2) y Equipo 4 (SQA Estático y Dinámico) — **Pendiente Gate 3**
- **Rama / Commits**: `feature/SPEC-036-tournaments-standings-and-brackets-pdf-exports` (`7be0e05`, `5b49b81`, `27a7614`, `8c6fd49`)
- **Cambios realizados**:
  - **Bug #1 — Reglas de desempate (`400 Bad Request` por claves JSONB legadas)**:
    - Causa raíz confirmada en Neon dev: filas antiguas en `tournamentstage.stageconfig` contenían claves heredadas (`pointsPerWin`, `pointsPerWalkoverLoss`, `swissRounds`) que el frontend reenviaba con `...stage.stageConfig` al `PATCH`, siendo rechazadas por `ValidationPipe({ forbidNonWhitelisted: true })`.
    - **Backend (`7be0e05`, `27a7614`)**: `sanitizeStageConfig()` exportada en `stages.service.ts` (filtra únicamente las 13 claves válidas de `StageConfig`), aplicada en `getTournamentGraph()`, `createStage()` y `updateStage()`; `updateStage()` envuelve el `save` de la fase padre y la propagación a subfases hijas en una transacción `QueryRunner` atómica con guarda `isTransactionActive` en `rollbackTransaction()`.
    - **Frontend (`5b49b81`)**: eliminado el spread `...stage.stageConfig` en `GroupsBoard.saveConfig()` y `StageWizardModal.submit()`, enviando solo claves whitelisted; nuevo `configModalError` inline dentro del modal de reglas sin ocultar la tabla principal.
  - **Métricas completas de efectividad (`PJ/PG/PP/%`, `SJ/SG/SP/%`, `GJ/GG/GP/%`)**:
    - `StandingRowDto` / `StandingsService`: agregados `winPct`, `setsPlayed`, `setsWinPct`, `gamesPlayed`, `gamesWinPct` con `pct1()` en tablas de grupo y Tabla General.
    - `TournamentsPdfExportService`: `exportStageStandingsPdf()` en `LETTER` Landscape (`margin: 28`, `contentWidth = 736 pt`) con columnas completas de efectividad en grupos, Mejores Segundos/Terceros, Tabla General Consolidada y `exportGlobalStandingsPdf()`.
    - UI: encabezados agrupados de 2 filas (`Partidos`, `Sets`, `Games` + `%`) en `GroupsBoard` (`.groups-grid` a `1fr`), `GlobalStandingsTable` y `PlayerSelfProfile` (*Mis Torneos*, sin modificar `player-self-profile.css`).
  - **Estadísticas detalladas del participante en el torneo**:
    - **Backend (`7be0e05`, `27a7614`, `8c6fd49`)**: `StandingsService.getParticipantTournamentStats(tourKey, parKey)` (totales, WO, retiros, tie-breaks, super tie-breaks, promedios por partido, desglose por fase e historial orientado; `loadParticipationsMaps()` incluye `identityDocument`), `GET /tournaments/:tourKey/participants/:parKey/stats` (`tournaments:read`), `GET /tournaments/my-tournaments/:tourKey/my-stats` (`tournaments:read_self`, Anti-IDOR con `findMyParticipationKeyInTournament()`, **enmascarando `docNumber` del compañero en Dobles**), y mensaje `403` unificado en `TournamentsSelfService` para estadísticas y reportes.
    - **Frontend (`5b49b81`)**: nuevo icono `'bar-chart'` en `icon-registry.ts`, `ParticipantStatsModal` (barras KPI de Partidos/Sets/Games, chips WO/Retiros/TB/Super TB, tabla por fase e historial orientado) integrado desde nombre clicable/botón en `GroupsBoard`, `GlobalStandingsTable`, `TournamentWorkspace` (*Inscripciones*) y `PlayerSelfProfile` (*Mis Torneos*, `[selfMode]="true"`).
  - **BD (`sql/`)**: **0 cambios DDL ni semillas** (40 tablas, 57 FKs, 28 permisos RBAC).
- **Verificación y SQA**:
  - `nest build`: exit `0` | `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (40/40 tablas, 40 drop tables, 57/57 FKs, 0 errores).
  - Jest Backend: **`42/42` suites, `241/241` tests PASSED** (incl. rollback transaccional de `updateStage` y enmascaramiento `docNumber` en Dobles).
  - `tsc -p tsconfig.app.json --noEmit`: exit `0` | `ng build --configuration production`: exit `0`, bundle inicial **`757.57 kB`**, **`0` warnings CSS `anyComponentStyle` (`> 4.00 kB`)**.
  - Vitest (`tournaments/**/*.spec.ts` + `player-self-profile.spec.ts`): **`15/15` suites, `44/44` tests PASSED** (incl. nuevo `participant-stats-modal.spec.ts`).
  - **Equipo 3 (`verify_implementation.py`)**: Ronda 1 detectó 1 bloqueante (`updateStage` sin `QueryRunner`, corregido en `27a7614`); **Ronda 2: `PASS`** (`db`, `backend`, `frontend` — `0` bloqueantes).
  - **Equipo 4 (`run_sqa_pipeline.py`)**: **`PASS`** (`static`, `dynamic` — `0` defectos; 0 secretos, SQL parametrizado, XSS=0, Anti-IDOR y enmascaramiento verificados; E2E live-DB omitido porque `DATABASE_URL_TEST`/Docker puerto `5433` están offline).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 3 (`SPEC-036`)** para `git push`, creación de PR y merge hacia `dev`. Advertencias no bloqueantes registradas en `PROJECT_CONTEXT.md` (cargar `identityDocument` solo en `getParticipantTournamentStats()`, sincronizar `SPEC-036/design.md` con el layout Landscape/métricas/stats, extraer `sendPdfResponse()`, desacoplar `errorMessage` de exportación PDF de carga de tabla, `Set<string>` en `exportingTourKey`, y E2E live-DB).

---

## 2026-12-29 — [SPEC-036] Refinamiento visual PDF: paleta 3 colores, encabezados sin solapes, aire y Tabla General Consolidada
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura) y Equipo 4 (SQA Estático y Dinámico) — **Pendiente Gate 3**
- **Rama / Commit**: `feature/SPEC-036-tournaments-standings-and-brackets-pdf-exports` (`bd6505a`)
- **Cambios realizados (`api-tamanaco/`)**:
  - `src/payments/utils/pdf-layout.util.ts`: nuevos `mixHexWithWhite()`, `pickReadableInkOnLight()`, `circle()` en `PdfDoc`, `fallback` opcional en `normalizePdfAccent()`, `showTopBand`/`tertiaryAccentColor` en `drawLeagueHeader()` (mantiene logo `96 pt` y fuentes `24/10/8.8 pt`, midiendo `heightOfString` real para evitar solapes o cortes), y `padX`/`padY`/`minRowHeight`/`sectionAccentColor`/`sectionBarColor`/`rowAccentBarColor` en `drawPdfTable()`.
  - `src/tournaments/utils/bracket-pdf-layout.util.ts`: mayor aire en tarjetas de partidos (`topY: 130`, `roundHeaderHeight: 22`, `idealH: 58`, `minH: 42`, `minGap: 8`) manteniendo `0` solapamientos en cuadros de `8/16/32+`.
  - `src/tournaments/services/tournaments-pdf-export.service.ts`: paleta completa de 3 colores del torneo (`primary`/`secondary`/`tertiary` con fallbacks institucionales) aplicada a los 3 PDFs; **Tabla General Consolidada** agregada al PDF de Fase de Grupos (`tablas-...`) con filas de Clasificados destacadas mediante tinte suave + barra lateral; en **Llaves (`Mata-mata`)**, cabeceras diferenciadas (`FINAL` en primario + terciario), conectores activos más gruesos con punto de entrada, cajas con mayor padding, ganador destacado con mini pill `CAMPEÓN` y píldora de estado coloreada (`PEND.`, `EN VIVO`, `FIN`, `FINAL`, `WO`, `RET`, `BYE`).
  - **Tests**: ampliados `pdf-layout.util.spec.ts` y `tournaments-pdf-export.service.spec.ts`.
- **Verificación y SQA**:
  - `nest build`: exit `0` | `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (40/40 tablas, 57/57 FKs, 0 errores)
  - Jest Backend: **`42/42` suites, `237/237` tests PASSED** (+2 tests).
  - **Equipo 3 (`verify_implementation.py`)**: **`PASS`** (`db`, `backend`, `frontend` — `0` bloqueantes).
  - **Equipo 4 (`run_sqa_pipeline.py`)**: **`PASS`** (`static`, `dynamic` — `0` defectos; E2E live-DB omitido porque `DATABASE_URL_TEST` no está definida y Docker/puerto `5433` está offline).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 3 (`SPEC-036`)** para `git push`, PR y merge hacia `dev`.

---

## 2026-12-29 — [SPEC-036] Implementación, Verificación Paralela y SQA en Verde (Exportación PDF de Tablas, Tabla General y Llaves)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura Ronda 1) y Equipo 4 (SQA Estático y Dinámico Ronda 1) — **Pendiente Gate 3**
- **Rama / PR**: `feature/SPEC-036-tournaments-standings-and-brackets-pdf-exports` (creada desde `dev` `35e58b9`; sin push ni PR aún)
- **Commits**: `51cc58e` (Gate 2 docs + merge log `SPEC-037`), `6ca9de8` (backend PDF + Anti-IDOR + tests), `f9a6f9e` (frontend botones PDF + `download-blob.util` compartido + lazy loading rutas `-240 kB`)
- **Spec / Diseño**:
  - `docs/specs/SPEC-036-tournaments-standings-and-brackets-pdf-exports/{spec,design}.md` (`Listo para Despliegue`)
  - Notion: https://app.notion.com/p/44539948fd4481c186f8de95a8f1621e?pvs=204 (`Listo para Despliegue`)
- **Cambios realizados**:
  - **BD (`sql/`)**: **0 cambios DDL ni semillas** (40 tablas, 57 FKs, 28 permisos RBAC) y **0 dependencias nativas nuevas** (`pdfkit@0.17.2` únicamente, sin `sharp`/`canvas`/`puppeteer`).
  - **Backend (`api-tamanaco/` — `6ca9de8`)**:
    - `src/payments/utils/pdf-layout.util.ts`: extensiones retrocompatibles `normalizePdfAccent()`, `pickReadableTextColor()` (luminancia relativa WCAG 2.1, `#FACC15 → #0F172A`, `#041162 → #FFFFFF`), `accentColor?`/`secondaryAccentColor?` en `drawLeagueHeader` y `drawSectionHeading`, y `headerBgColor?` en `drawPdfTable`.
    - `src/tournaments/dto/empty-export-query.dto.ts`: DTO vacío para que `ValidationPipe(forbidNonWhitelisted: true)` rechace parámetros inyectados (`?playerKey=`).
    - `src/tournaments/utils/bracket-pdf-layout.util.ts`: layout vectorial puro `LETTER` Landscape (`792 × 612 pt`), separación de subgrafos (Principal, *3er Puesto*, *Consolación*), paginación limpia para cuadros `32+` (`MAX_R1_PER_PAGE = 8` — *Mitad Superior*, *Mitad Inferior*, *Rondas finales*) y conectores ortogonales sin solapamientos.
    - `src/tournaments/services/tournaments-pdf-export.service.ts`: generación de los 3 PDFs (`tablas-*.pdf`, `tabla-general-*.pdf` reutilizando `StandingsService.getGlobalStandings()`, y `llave-*.pdf` con `[seed]`, nombres completos **Dobles**, sets/tie-break/super tie-break, `BYE`/`WO`/`RET` y ganador resaltado), validación `400`/`404` y sello PNG oficial `logo-tamanaco-sin-fuego.png`.
    - `TournamentsSelfService.assertPlayerEnrolledInTournament()`: guardia **Anti-IDOR** parametrizada (`EXISTS` Singles + `playerdouble`).
    - 6 endpoints PDF (`Content-Type: application/pdf`, `Content-Disposition: attachment`, `Cache-Control: no-store`): 3 Backoffice (`tournaments:read`) en `MatchesController` y 3 autoservicio (`tournaments:read_self` + Anti-IDOR) bajo `/tournaments/my-tournaments/:tourKey/...` declarados **antes** de `:id` en `TournamentsController`.
    - **Tests**: nuevos `pdf-layout.util.spec.ts`, `bracket-pdf-layout.util.spec.ts`, `tournaments-pdf-export.service.spec.ts`, `tournaments-pdf-export-rbac.integration.spec.ts`; actualizados `global-standings-rbac.integration.spec.ts` y `tournaments-spec037-rbac.integration.spec.ts`.
  - **Frontend (`front-tamanaco/` — `f9a6f9e`)**:
    - Utilidad SSR-safe `download-blob.util.ts` extraída a `src/app/shared/utils/download-blob.util.ts` (con re-export compatible en `features/finances/utils/download-blob.util.ts`).
    - 6 métodos `Observable<HttpResponse<Blob>>` en `TournamentsService`.
    - Botones de descarga con `<app-icon name="download" />`, estado de carga y `ToastService` en `GroupsBoard` (**Exportar Tablas PDF**), `GlobalStandingsTable` (**Exportar PDF**), `BracketTreeSvg` (`[showExport]`/`(exportPdf)` → **Exportar Llave PDF**), `TournamentWorkspace` y `PlayerSelfProfile` (*Mis Torneos*: **PDF Tablas** y llave).
    - Conversión de `my-profile`, `backoffice/tournaments` y `backoffice/tournaments/:id` a `loadComponent` (lazy loading) en `app.routes.ts` bajando el bundle inicial de `1.00 MB` a **`757.67 kB`**.
    - **Tests Vitest**: ampliados `groups-board.spec.ts`, `global-standings-table.spec.ts`, `bracket-tree-svg.spec.ts` y `player-self-profile.spec.ts`.
- **Verificación y SQA**:
  - `nest build`: exit `0` | `node .agents/scripts/verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (40/40 tablas, 40 drop tables, 57/57 FKs, 0 errores).
  - Jest Backend: **`42/42` suites, `235/235` tests PASSED** (+4 suites, +13 tests).
  - `tsc -p tsconfig.app.json --noEmit` + `ng build --configuration production`: exit `0`, bundle inicial **`757.67 kB`**, **3 rutas SSR prerenderizadas**, **`0` warnings CSS `anyComponentStyle` (`> 4.00 kB`)**.
  - Vitest (`tournaments/` + `player-self-profile.spec.ts`): **`14/14` suites, `38/38` tests PASSED**.
  - **Verificadores paralelos (`verify_implementation.py`) — Ronda 1**: **`overall_status: PASS`** (`db: PASS`, `backend: PASS`, `frontend: PASS`, **`0` bloqueantes**).
  - **SQA (`run_sqa_pipeline.py`) — Ronda 1**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**): 0 `.env`, 0 secretos, SQL parametrizado, sanitización `Content-Disposition`, 0 XSS, RBAC + Anti-IDOR verificados.
- **Pendientes / Bloqueos**:
  - **Esperando aprobación explícita de Gate 3 (`SPEC-036`)** antes de hacer `git push` y abrir PR hacia `dev`.
  - Advertencias no bloqueantes (registradas en `PROJECT_CONTEXT.md`): contraste de `primaryColor` muy claro sobre fondo blanco en títulos/celdas `Pts`, ajuste de altura dinámica para títulos largos >48 caracteres en encabezado de llaves, `fontSize` mínimo `6.2 pt` y margen inferior de `continuationNote`, paginación de cuadros de consolación >9 partidos, error path de exportación PDF separado del `<app-error-state>` de carga, `Set<string>` para descargas concurrentes en `PlayerSelfProfile`, helper compartido `sendPdfResponse`, y BD aislada `DATABASE_URL_TEST`/Docker offline omitió E2E live-DB.

---

## 2026-12-29 — [SPEC-037] Cierre Gate 3: PR #22 mergeado hacia dev (+ Logo en Sidebar)
- **Equipo / Fase**: Equipo 5 — Despliegue / Gate 3 confirmado por el usuario
- **Rama / PR**: `feature/SPEC-037-tournaments-flexible-delete-group-replace-and-ux-clarity` → **PR #22 mergeado en `dev`** (https://github.com/freddybit/tamanaco-tennis-management/pull/22, merge commit `35e58b9`)
- **Notion**: https://app.notion.com/p/44539948fd4481e9bee1c03b3210df19?pvs=204 (`Completado`)
- **Cambios realizados**: rama pusheada, **PR #22** abierto y **mergeado hacia `dev`** (`35e58b9`, incl. logo de **Tamanaco Asociación Deportiva** en `backoffice-sidebar` `7e7c5b7`); rama local `dev` sincronizada y abierta `feature/SPEC-036-tournaments-standings-and-brackets-pdf-exports`.
- **Pendientes / Bloqueos**: ninguno en `SPEC-037`.

---

## 2026-12-29 — [DESIGN-036] Diseño Técnico de Exportaciones PDF de Tablas y Llaves (Gate 2 Aprobado) + Logo en Sidebar
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`) — **Pendiente Gate 2** + Ajuste UI (`front-tamanaco/`)
- **Rama / PR**: `SPEC-036/design.md` y esta entrada se mantienen locales sin commitear (para no mezclar con `feature/SPEC-037-...`); logo en sidebar commiteado en `7e7c5b7`. Rama objetivo `SPEC-036`: `feature/SPEC-036-tournaments-standings-and-brackets-pdf-exports` (desde `dev` tras merge de `SPEC-037`).
- **Spec / Diseño**: `docs/specs/SPEC-036-tournaments-standings-and-brackets-pdf-exports/{spec,design}.md` (`Pendiente Gate 2`)
- **Notion**: https://app.notion.com/p/44539948fd4481c186f8de95a8f1621e?pvs=204 (`Pendiente Gate 2`)
- **Cambios realizados**:
  - **Diseño `SPEC-036` (`design.md`)**: **0 cambios DDL**, **0 nuevos permisos RBAC** (40 tablas, 57 FKs, 28 permisos) y **0 dependencias nativas nuevas** (`pdfkit@0.17.2` únicamente). Extensiones retrocompatibles en `pdf-layout.util.ts` (`normalizePdfAccent`, `pickReadableTextColor`, `headerBgColor`), layout vectorial puro `bracket-pdf-layout.util.ts` con paginación para 32+ participantes y hoja dedicada para 3er puesto/consolación, servicio `TournamentsPdfExportService`, guardia Anti-IDOR `TournamentsSelfService.assertPlayerEnrolledInTournament()` + `EmptyExportQueryDto`, 6 endpoints PDF (`tournaments:read` y `tournaments:read_self` bajo `/my-tournaments/:tourKey/...`), extracción compartida de `download-blob.util.ts` y botones de descarga en `GroupsBoard`, `GlobalStandingsTable`, `BracketTreeSvg`, `TournamentWorkspace` y `PlayerSelfProfile`.
  - **Logo en Sidebar (`7e7c5b7`)**: agregado encabezado de marca `a.sidebar-brand` en `backoffice-sidebar` enlazando a `/backoffice/tournaments` (`34×34` + **"Tamanaco / Asociación Deportiva"** expandido; logo centrado `32×32` con tooltip colapsado), sin alterar botones/submenús existentes. Verificado con `tsc --noEmit`, `ng build --configuration production` (**`0` warnings `anyComponentStyle`**) y `backoffice-sidebar.spec.ts` (**`5/5` tests PASSED**).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 2 (`SPEC-036`)** antes de tocar código de `SPEC-036` (y confirmación de **Gate 3 (`SPEC-037`)** para push/PR/merge hacia `dev`).

---

## 2026-12-29 — [SPEC-037] Implementación, Verificación Paralela y SQA en Verde (Eliminación Libre, Reemplazo Flexible en Grupos y UX Autoexplicativa)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura Ronda 1) y Equipo 4 (SQA Estático y Dinámico Ronda 1) — **Pendiente Gate 3**
- **Rama / PR**: `feature/SPEC-037-tournaments-flexible-delete-group-replace-and-ux-clarity` (creada desde `dev` `68fd84e`; sin push ni PR aún)
- **Commits**: `6cb3710` (Gate 2 docs), `db5e804` (backend + tests + RBAC), `87d0d40` (frontend + modales + UX humana + Vitest)
- **Spec / Diseño**:
  - `docs/specs/SPEC-037-tournaments-flexible-delete-group-replace-and-ux-clarity/{spec,design}.md` (`Listo para Despliegue`)
  - Notion: https://app.notion.com/p/44539948fd4481e9bee1c03b3210df19?pvs=204 (`Listo para Despliegue`)
- **Cambios realizados**:
  - **BD (`sql/`)**: **0 cambios DDL ni semillas** (se mantienen **40 tablas, 57 FKs y 28 permisos RBAC**).
  - **Backend (`api-tamanaco/` — `db5e804`)**:
    - `DeleteTournamentQueryDto` (`KEEP_CREDIT` | `REVERSE_APPLIED_PAYMENTS`), `ReplaceGroupParticipantDto` y `confirmResetPlayedMatches?` en `SwapParticipantsDto`; nuevas interfaces de respuesta en `tournament.interfaces.ts`; `Payment` registrado en `TournamentsModule`.
    - `TournamentsService`: inyección opcional de `FinancesLedgerService`, nuevo `getDeleteImpact(tourKey)` y refactor de `remove(tourKey, paymentHandling)` sin bloqueo por estado ni partidos jugados: bloquea `Account`s ordenadas `ASC`, aplica `KEEP_CREDIT` (default) o `REVERSE_APPLIED_PAYMENTS` (elimina pagos exclusivos o descuenta el monto aplicado en pagos compartidos/con excedente, escalando `originalAmount` en `VES`/`EUR`), marca llaves NOS `PENDING_DELETE`, elimina `Tournament` en cascada, recalcula saldos/morosidad y ejecuta `deleteObjectsBestEffort()` post-commit con guarda `isTransactionActive`.
    - `TournamentsController`: `GET /tournaments/:id/delete-impact` y `DELETE /tournaments/:id?paymentHandling=...` (`tournaments:delete`).
    - `StagesService.deleteStage()`: transaccional sin bloqueo por partidos jugados, recolecta sub-fases recursivamente y devuelve `{ deletedStageKey, deletedSubStagesCount, deletedMatchesCount, deletedLinksCount }`.
    - `StageEngineService` + `StagesController`: alias `Set as MatchSet`, helpers `isSameEntity`, `isPlayedNonBye`, `resetPlayedMatchesInTx`; nuevo `POST /tournaments/:tourKey/stages/:stageKey/replace-participant` (`tournaments:update`) y actualización de `swapParticipants()` para evaluar partidos terminales **solo del/los participante(s) involucrado(s)** (`409 RESET_CONFIRMATION_REQUIRED` sin confirmación; reinicio de `Set`/winner/WO/RET → `PENDING` + XOR `Player`/`Double` + `manualTiebreakRank = null` con confirmación).
    - **Tests**: actualizados `tournaments.service.spec.ts` y `stages.service.spec.ts`, más nueva suite HTTP `tournaments-spec037-rbac.integration.spec.ts` (`401`/`403`/`200`/`201`/`400`).
  - **Frontend (`front-tamanaco/` — `87d0d40`)**:
    - Modelos y `TournamentsService` ampliados (`getDeleteImpact`, `remove(tourKey, paymentHandling?)`, `deleteStage`, `replaceParticipant`, `swapParticipants`); `CONTROL_MODE_SHORT_HELP` en `tournament-labels.util.ts`.
    - Nuevo **`DeleteTournamentModal`**: carga impacto real, muestra selector radio `KEEP_CREDIT` (default) vs `REVERSE_APPLIED_PAYMENTS` solo si `appliedPaymentsCount > 0`, banner de acción irreversible y reutiliza `.ui-btn-danger`.
    - Nuevo **`ReplaceParticipantModal`**: dos modos (*otro inscrito disponible* / *intercambiar con otro grupo*), cálculo en vivo de partidos jugados afectados con detalle de rivales/marcador y checkbox obligatorio cuando hay `>= 1` resultado por reiniciar.
    - `ManageTournaments` y `TournamentWorkspace`: botón **Eliminar torneo** protegido con `tournaments:delete` (en workspace redirige a `/backoffice/tournaments`).
    - `StagePipelineMap`: título **Mapa de Fases del Torneo** (sin `(Pipeline DAG)`), botones/tooltips humanos (`Agregar jugador`/`Agregar pareja`, `Generar partidos`/`Generar cuadro`, `Ir a la fase`, `Confirmar fase`), subtítulo corto por modo, nodos `324×216`, modal explícito de confirmación al eliminar fase con conteo de sub-grupos/partidos/enlaces, y **Cabeza de serie (posición inicial)** con ayuda.
    - `StageWizardModal` (`Conexiones entre fases` + ayuda *Cabeza de serie*) y `GroupsBoard` (`Reemplazar / Cambiar` reemplazando `Swap` y banner legacy `swapPick`).
    - **Tests Vitest**: nuevos `delete-tournament-modal.spec.ts`, `replace-participant-modal.spec.ts` y `stage-pipeline-map.spec.ts`, más actualización de `groups-board.spec.ts`.
- **Verificación y SQA**:
  - `nest build`: exit `0` | `node .agents/scripts/verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (40/40 tablas, 40 drop tables, 57/57 FKs, 0 errores).
  - Jest Backend: **`38/38` suites, `222/222` tests PASSED** (+1 suite, +9 tests).
  - `tsc -p tsconfig.app.json --noEmit` + `ng build --configuration production`: exit `0`, **3 rutas SSR prerenderizadas**, **0 alertas CSS `anyComponentStyle` (`> 4.00 kB`)** tras compactar `stage-pipeline-map.css` a `3978 B`.
  - Vitest (`src/app/features/tournaments/**/*.spec.ts`): **`13/13` suites, `30/30` tests PASSED** (+3 suites, +7 tests).
  - **Verificadores paralelos (`verify_implementation.py`) — Ronda 1**: **`overall_status: PASS`** (`db: PASS`, `backend: PASS`, `frontend: PASS`, **`0` bloqueantes**).
  - **SQA (`run_sqa_pipeline.py`) — Ronda 1**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**): 0 `.env`, 0 secretos, 0 SQL sin parametrizar, 0 XSS, DTOs `class-validator` + `ParseIntPipe` + RBAC en todos los endpoints.
- **Pendientes / Bloqueos**:
  - **Esperando aprobación explícita de Gate 3 (`SPEC-037`)** antes de hacer `git push`, abrir PR hacia `dev` y pasar a **`SPEC-036`** (Exportación PDF de Tablas y Llaves).
  - Advertencias no bloqueantes (registradas en `PROJECT_CONTEXT.md`): aritmética `BigInt` (`roundHalfUpDiv`) para ajuste proporcional `VES`/`EUR`, lectura previa fuera de transacción en `remove()`, locks `pessimistic_write` / reversión propagada / exclusión de grupos hermanos en `replaceCandidates()`, `role="tab"`/`aria-selected` en `ReplaceParticipantModal`, validación `result.affected === 0`, cancelación de requests en vuelo en `DeleteTournamentModal`, margen ajustado en `stage-pipeline-map.css` (`3978 B` / `4000 B`), restos menores de jerga preexistentes (`Seeding en Dobles`, `DAG` en mensaje de error, `mejores seeds`), y BD aislada `DATABASE_URL_TEST`/Docker offline omitió E2E live-DB.

---

## 2026-12-29 — [DESIGN-037] Cierre Gate 1 y Diseño Técnico: Eliminación Libre, Reemplazo Flexible en Grupos y UX Autoexplicativa (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 1 (Cierre Gate 1) y Equipo 2 — Diseño y Arquitectura (`team-2-design`) — **Pendiente Gate 2**
- **Rama / PR**: local en `dev` (sin commitear hasta aprobación de Gate 2); rama objetivo `feature/SPEC-037-tournaments-flexible-delete-group-replace-and-ux-clarity` (desde `dev` `68fd84e`)
- **Spec / Diseño**: `docs/specs/SPEC-037-tournaments-flexible-delete-group-replace-and-ux-clarity/{spec,design}.md`
- **Notion**: https://app.notion.com/p/44539948fd4481e9bee1c03b3210df19?pvs=204 (`Pendiente Gate 2`)
- **Decisiones confirmadas (Gate 1)**:
  - Al eliminar un torneo con pagos aplicados, **el administrador decide en el modal** entre `KEEP_CREDIT` (conservar como saldo a favor, default) y `REVERSE_APPLIED_PAYMENTS` (eliminar pagos exclusivos o descontar el monto aplicado en pagos compartidos).
  - Secuencia confirmada: **`SPEC-037` primero**, luego `SPEC-036` (exportación PDF).
- **Resumen del diseño**: **0 cambios DDL** (40 tablas, 57 FKs, 28 permisos). Nuevos endpoints `GET /tournaments/:id/delete-impact` y `POST /tournaments/:tourKey/stages/:stageKey/replace-participant`; actualización de `DELETE /tournaments/:id`, `DELETE /tournaments/:tourKey/stages/:stageKey` y `POST /stages/:stageKey/swap` (por participante + `confirmResetPlayedMatches`); nuevos modales `DeleteTournamentModal` y `ReplaceParticipantModal`; UX humana en `StagePipelineMap` (`324×212`, sin jerga `(Pipeline DAG)`/`+ Pase`/`Swap`/`Seed` crudo), `StageWizardModal` y `GroupsBoard`.
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 2** antes de crear rama y editar `api-tamanaco/` o `front-tamanaco/`.

---

## 2026-12-29 — [SPEC-037] Análisis de Requisitos: Eliminación Libre de Torneos/Fases, Reemplazo Flexible en Grupos y UX Autoexplicativa (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`) — **Pendiente Gate 1**
- **Rama / PR**: local en `dev` (sin commitear hasta aprobación de Gate 1); rama objetivo `feature/SPEC-037-tournaments-flexible-delete-group-replace-and-ux-clarity`
- **Spec / Diseño**: `docs/specs/SPEC-037-tournaments-flexible-delete-group-replace-and-ux-clarity/spec.md`
- **Notion**: https://app.notion.com/p/44539948fd4481e9bee1c03b3210df19?pvs=204 (`Pendiente Gate 1`)
- **Alcance propuesto (4 pilares, 0 cambios DDL)**:
  1. Eliminación libre de torneos en cualquier estado (cascada existente + recálculo de saldos/morosidad preservando pagos como crédito + limpieza NOS post-commit + modal irreversible).
  2. Eliminación libre de fases incluso con partidos jugados (cascada sin huérfanos + `ON DELETE SET NULL` + modal con impacto exacto).
  3. Reemplazo/intercambio flexible en Fase de Grupos evaluando partidos jugados **por participante**, con `409 RESET_CONFIRMATION_REQUIRED` y reinicio atómico (`Set` eliminados, `PENDING`, XOR Singles/Dobles) + modal de confirmación explícito.
  4. UX humana y autoexplicativa en Mapa de Fases y asignación de jugadores (quitar `(Pipeline DAG)`, `+ Pase`, `Swap`, `Seed` crudo; agregar tooltips, subtítulos por modo y *Cabeza de serie (posición inicial)*).
- **Pendientes / Bloqueos**: **Esperando confirmación de 2 preguntas breves y aprobación explícita de Gate 1** antes de iniciar Equipo 2 (`team-2-design`). Sin cambios en `sql/`, `api-tamanaco/` ni `front-tamanaco/`.

---

## 2026-12-29 — [SPEC-035] Cierre Gate 3: PR #21 mergeado hacia dev
- **Equipo / Fase**: Equipo 5 — Despliegue / Gate 3 confirmado por el usuario
- **Rama / PR**: `feature/SPEC-035-custom-stages-builder-ux-and-global-standings` → **PR #21 mergeado en `dev`** (https://github.com/freddybit/tamanaco-tennis-management/pull/21, merge commit `68fd84e`)
- **Notion**: https://app.notion.com/p/44539948fd44814d8372f6e124d7f816?pvs=204 (`Completado`)
- **Cambios realizados**:
  - Rama pusheada a `origin`, **PR #21** abierto y **mergeado hacia `dev`** (`68fd84e`) con `--merge`; rama local `dev` sincronizada con `origin/dev` (`sql/.idea/workspace.xml` intacto sin stagear).
- **Pendientes / Bloqueos**: ninguno en `SPEC-035`.

---

## 2026-12-29 — [SPEC-035] Implementación, Verificación Paralela y SQA en Verde (Constructor de Fases Personalizadas y Tabla General del Torneo)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura Ronda 1) y Equipo 4 (SQA Estático y Dinámico Ronda 1) — **Pendiente Gate 3**
- **Rama / PR**: `feature/SPEC-035-custom-stages-builder-ux-and-global-standings` (creada desde `dev` `36f4725`; sin push ni PR aún)
- **Commits**: `ea02350` (Gate 2 docs), `bbfcf89` (backend), `46cf5f3` (frontend), `848c964` (docs), `9f39618` (pulido visual UI formularios/tablas), `3c1febf` (bitácora), `6fe2f7b` (theming intermedio), `1675d67` (rediseño listado/tarjetas, toolbar grupos, empty state horizontal y theming `color-mix()`)
- **Spec / Diseño**:
  - `docs/specs/SPEC-035-custom-stages-builder-ux-and-global-standings/{spec,design}.md` (`Listo para Despliegue`)
  - Notion: https://app.notion.com/p/44539948fd44814d8372f6e124d7f816?pvs=204 (`Listo para Despliegue`)
- **Cambios realizados**:
  - **BD (`sql/`)**: **0 cambios DDL ni semillas** (se mantienen **40 tablas, 57 FKs y 28 permisos RBAC**).
  - **Backend (`api-tamanaco/` — `bbfcf89`)**:
    - Nuevo `GlobalStandingsQueryDto` (`stageKey?`, `normalizeByPlayed?` con `@Transform` estricto bajo `ValidationPipe(whitelist: true, forbidNonWhitelisted: true)`).
    - Nuevas interfaces `GlobalStandingGroupRef`, `GlobalStandingRowDto`, `GlobalStandingsResponseDto` en `tournament.interfaces.ts`.
    - `StandingsService`: extensión retrocompatible de `metricValue()` y `rankRows()` (`normalizeByPlayed` con guardia `played <= 0`, `strictCrossGroupH2H` con `hasCompletePairwiseH2H()` para omitir `HEAD_TO_HEAD` entre grupos distintos sin alterar el orden configurado por el organizador), extracción de `computeStageStandingsInternal()` y nuevo método `getGlobalStandings()` (reutilizable por `SPEC-036`).
    - `MatchesController`: nuevo endpoint `GET /tournaments/:tourKey/global-standings` (`@RequirePermissions('tournaments:read')`).
    - **Tests**: ampliado `standings.service.spec.ts` (desempates dinámicos, `strictCrossGroupH2H`, `normalizeByPlayed` + `played=0`, Dobles, vacío en solo eliminación, `400`/`404`) y nuevo `global-standings-rbac.integration.spec.ts` (`401`/`403`/`200`/`400`).
  - **Frontend (`front-tamanaco/` — `46cf5f3`)**:
    - Icono `'chevron-up'` en `icon-registry.ts`; modelos `GlobalStanding*` y `TournamentsService.getGlobalStandings()`.
    - Utilidades puras `dag-cycle.util.ts` (`wouldCreateCycle`, `wouldDuplicateLink`, `describeLinkNaturalLanguage`) y metadatos extendidos en `tournament-labels.util.ts`.
    - Nuevo **`StageWizardModal`** (4 pasos + modo edición + reglas adaptadas al formato + buscador de inscritos/seeds + enlaces DAG anti-ciclo + retry parcial sin duplicar fase `RN-1`; `3.12 kB` CSS).
    - Nuevo **`GlobalStandingsTable`** (selector de alcance, toggle *Normalizar por partido jugado*, `appliedTiebreakers` visibles + botón *Modificar reglas*, contraste WCAG 2.1; `1.70 kB` CSS).
    - Refactorización a `.ui-*`/`<app-icon>` (0 glifos `✕`/`↑`/`↓`): `stage-pipeline-map.ts`, `groups-board.ts` (selector **Por grupo | Tabla General | Ambas vistas** manteniendo tablas separadas intactas `RN-9`) y `tournament-workspace.ts` (nueva pestaña **Tabla General**).
    - **Rediseño UX y theming dinámico 3 colores (`6fe2f7b`, `1675d67`)**: tokens pre-mezclados nativos (`color-mix()`) en `src/styles.css` (`--t-p`, `--t-s`, `--t-t`, `--t-p-soft`, `--t-s-soft`, `--t-t-soft`, `.tour-btn-primary`, `.tour-btn-secondary`, `.tour-badge-secondary`, `.tour-badge-tertiary`) respetando el shell global; barra **Fase de Grupos** reorganizada (`.gb-left` / `.tool-actions`, todos los controles `34px` exactos con theming del torneo); empty state horizontal en `StagePipelineMap` (`.empty-stage-card` con acciones lado a lado); `TournamentWorkspace` envuelto en `.tour-theme-scope`, hero con gradiente/scrim y pills legibles, sponsor movido a `<footer class="sponsor-footer">` al final; `BracketTreeSvg` + `bracket-layout.util.ts` con cabeceras secundarias, líneas avanzadas/campeón/`En vivo` terciarios y borde superior primario; `ManageTournaments` con tira de KPIs (`torneos`, `En curso`, `Inscripciones abiertas`), banner fijo `112px` con gradiente fallback, logo `52×52` solapado (`object-fit: contain`), descripción clamp 2 líneas, `margin-top: auto`, pluralización `"1 fase"` / `"1 inscrito"` y sin sponsor en tarjetas.
    - **Tests Vitest**: nuevos `dag-cycle.util.spec.ts`, `stage-wizard-modal.spec.ts`, `global-standings-table.spec.ts` y `groups-board.spec.ts`.
- **Verificación y SQA**:
  - `node .agents/scripts/verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (40/40 tablas, 40 drop tables, 57/57 FKs, 0 errores).
  - `nest build`: exit `0` | Jest Backend: **`37/37` suites, `213/213` tests PASSED** (+9 nuevos).
  - `tsc -p tsconfig.app.json --noEmit` + `ng build --configuration production`: exit `0`, **3 rutas SSR prerenderizadas**, **0 alertas CSS `> 4 kB`**.
  - Vitest (`src/app/features/tournaments/**/*.spec.ts`): **`10/10` suites, `23/23` tests PASSED** (+11 nuevos).
  - **Verificadores paralelos (`verify_implementation.py`) — Ronda final (`1675d67`)**: **`overall_status: PASS`** (`db: PASS`, `backend: PASS`, `frontend: PASS`, **`0` bloqueantes**).
  - **SQA (`run_sqa_pipeline.py`) — Ronda final (`1675d67`)**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**): 0 `.env`, 0 secretos, 0 SQL sin parametrizar, 0 XSS, 0 glifos legados, 0 warnings `anyComponentStyle` (`> 4 kB`) en `ng build --configuration production`.
- **Pendientes / Bloqueos**:
  - **Esperando aprobación explícita de Gate 3 (`SPEC-035`)** antes de hacer `git push` y abrir PR hacia `dev`.
  - Advertencias no bloqueantes (registradas en `PROJECT_CONTEXT.md`): validaciones finas `rulesForm` / `draftLinkCheck` reactivo / cancelación de requests en vuelo en `GlobalStandingsTable`, fixture `dateRecordStatusMatch` en `standings.service.spec.ts`, guardia defensiva si `stages` queda vacío por borrado concurrente, y BD aislada `DATABASE_URL_TEST`/Docker offline omitió E2E en vivo.

---

## 2026-12-29 — [DESIGN-035] Diseño Técnico del Constructor de Fases Personalizadas y Tabla General del Torneo (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`) — **Pendiente Gate 2**
- **Rama / PR**: local sin commitear (para no mezclar con PR #20 de `SPEC-034`); rama objetivo `feature/SPEC-035-custom-stages-builder-ux-and-global-standings` (desde `dev` tras merge de PR #20)
- **Spec / Diseño**:
  - `docs/specs/SPEC-035-custom-stages-builder-ux-and-global-standings/{spec,design}.md` (`Pendiente Gate 2`)
  - ADRs relacionados: `docs/adr/0003-tournaments-dag-engine-and-bracket-architecture.md`, `docs/adr/0007-frontend-design-system-and-inline-lucide-icons.md`
  - Notion: https://app.notion.com/p/44539948fd44814d8372f6e124d7f816?pvs=204 (`Pendiente Gate 2`)
- **Cambios realizados**:
  - **BD (`sql/`)**: **0 cambios DDL ni semillas** (se mantienen **40 tablas, 57 FKs y 28 permisos RBAC**).
  - **Diseño Backend (`api-tamanaco/`)**: nuevo endpoint `GET /tournaments/:tourKey/global-standings` (`tournaments:read`) con `GlobalStandingsQueryDto` (`stageKey?`, `normalizeByPlayed?` con `@Transform` estricto), `GlobalStandingRowDto` / `GlobalStandingsResponseDto`, y extensión retrocompatible de `StandingsService.metricValue()` y `rankRows()` (`normalizeByPlayed` con guardia `played === 0`, `strictCrossGroupH2H` para omitir `HEAD_TO_HEAD` entre grupos distintos sin alterar el orden configurado por el organizador, reutilizable en `SPEC-036`).
  - **Diseño Frontend (`front-tamanaco/`)**: icono `'chevron-up'` en `icon-registry.ts`; utilidades `dag-cycle.util.ts` + metadatos en `tournament-labels.util.ts`; nuevos componentes `StageWizardModal` (4 pasos + modo edición + resiliencia ante fallo parcial en enlaces) y `GlobalStandingsTable` (selector de alcance, toggle `normalizeByPlayed`, desempates visibles + botón *Modificar reglas*, contraste WCAG 2.1); refactorización de `StagePipelineMap` (`<app-empty-state>` doble CTA, enlaces legibles, validación anti-ciclo), `GroupsBoard` (selector **Por grupo** | **Tabla General** | **Ambas vistas** garantizando coexistencia `RN-9`) y `TournamentWorkspace` (pestaña **Tabla General**). Objetivo CSS `< 4.00 kB` en todos los componentes nuevos y refactorizados.
  - **Estrategia de pruebas**: matriz mapeando los 7 escenarios *Given/When/Then* a Jest (`standings.service.spec.ts`, `global-standings-rbac.integration.spec.ts`) y Vitest (`dag-cycle.util.spec.ts`, `stage-wizard-modal.spec.ts`, `global-standings-table.spec.ts`, `groups-board.spec.ts`).
- **Decisiones tomadas**: no editar `sql/`, `api-tamanaco/` ni `front-tamanaco/` hasta recibir aprobación explícita de **Gate 2**.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** para iniciar Equipo 3 en `SPEC-035`.

---

## 2026-12-29 — [SPEC-034] Cierre Gate 3: PR #20 mergeado hacia dev, ER actualizado y migración Neon dev aplicada
- **Equipo / Fase**: Equipo 5 — Despliegue / Gate 3 confirmado por el usuario
- **Rama / PR**: `feature/SPEC-034-doubles-result-ux-and-tournament-visual-identity` → **PR #20 mergeado en `dev`** (https://github.com/freddybit/tamanaco-tennis-management/pull/20, merge commit `36f4725`)
- **Commits destacados**: `36f4725` (merge PR #20), `268041c` (`docs(er): update tamanaco_er.pdf with SPEC-034 Tournament columns, RBAC and Finances`), `fb04513`, `1d960ac`, `6bad285`, `98b9937`, `dc58fd4`, `9db0fe6`
- **Spec / Diseño**: `docs/specs/SPEC-034-doubles-result-ux-and-tournament-visual-identity/{spec,design}.md` | Notion: https://app.notion.com/p/44539948fd44811dbdb3ce6ea1301914?pvs=204 (`Completado`)
- **Cambios realizados**:
  - Commiteado únicamente `docs/tamanaco_er.pdf` (`268041c`), preservando `sql/.idea/workspace.xml` sin stagear.
  - Rama pusheada a `origin`, **PR #20** abierto y **mergeado hacia `dev`** (`36f4725`) a solicitud del usuario; rama local `dev` sincronizada con `origin/dev`.
  - Scripts aditivos e idempotentes ejecutados sobre Neon dev (`ep-purple-bread-ay505w8g`): `apply-media-object-db.js` (`MEDIA_OBJECT_UPDATE_OK`) y `apply-tournament-identity-db.js` (`TOURNAMENT_IDENTITY_UPDATE_OK`).
  - Nota de higiene Git: `DESIGN-035` y estas entradas permanecen locales sin commitear en `dev` hasta la aprobación de **Gate 2** de `SPEC-035`.
- **Pendientes / Bloqueos**: ninguno en `SPEC-034`. Esperando aprobación de **Gate 2** de `SPEC-035`.

---

## 2026-12-28 — [SPEC-034] Implementación, Verificación Paralela y SQA en Verde (Claridad Dobles Slot 1/2, Identidad Visual NOS y Paleta de Colores)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura Rondas 1–2) y Equipo 4 (SQA Estático y Dinámico) — **Pendiente Gate 3**
- **Rama / PR**: `feature/SPEC-034-doubles-result-ux-and-tournament-visual-identity` (creada desde `dev` sincronizado con `origin/dev`; sin push ni PR aún)
- **Commits**: `9db0fe6`, `dc58fd4`, `98b9937`, `6bad285`, `1d960ac`
- **Spec / Diseño**:
  - `docs/specs/SPEC-034-doubles-result-ux-and-tournament-visual-identity/{spec,design}.md` (`Listo para Despliegue`)
  - Notion: https://app.notion.com/p/44539948fd44811dbdb3ce6ea1301914?pvs=204 (`Listo para Despliegue`)
- **Cambios realizados**:
  - **BD (`sql/` — `dc58fd4`)**: mantienen **40 tablas, 57 FKs y 28 permisos RBAC**. Agregadas 6 columnas a `Tournament` (`logo TEXT DEFAULT '/images/logos/tamanaco-logo.png' NOT NULL`, `banner TEXT`, `sponsorImage TEXT`, `primaryColor VARCHAR(7) DEFAULT '#041162' NOT NULL`, `secondaryColor VARCHAR(7)`, `tertiaryColor VARCHAR(7)`) + 3 `CHECK` regex `#RRGGBB`. Ampliado `MediaObject_Purpose_Check` con `'tournament-logo'`, `'tournament-banner'` y `'tournament-sponsor'` (conserva `'tournament-cover'`). Creados script aditivo e idempotente `sql/apply-tournament-identity-update.sql` y ejecutor `.agents/scripts/apply-tournament-identity-db.js` (sin `drop.sql`; pendiente de ejecutar por el usuario contra Neon dev/prod).
  - **Backend (`api-tamanaco/` — `98b9937`)**:
    - `storage/`: ampliados `MediaPurpose`, `ALLOWED_MEDIA_PURPOSES`, `PURPOSE_PREFIX_MAP` (`tournaments/logos`, `tournaments/banners`, `tournaments/sponsors`) y `PURPOSE_REQUIRED_ANY_PERMISSION` (`['tournaments:create', 'tournaments:update']`). Agregada guarda en `isManagedObjectKey()`/`resolvePublicUrl()` para preservar rutas estáticas locales `/images/...` sin enviarlas a NOS.
    - `tournaments/`: entidad `Tournament` alineada 1:1 con DDL; DTOs `CreateTournamentDto`/`UpdateTournamentDto` con `@Transform`/`@Matches(/^#[0-9A-F]{6}$/)`, `logo` obligatorio y rechazo `400` de `logo: null`/`""` o `primaryColor: null`/`""`; `TournamentsModule` importa `StorageModule`; `TournamentsController` pasa `@CurrentUser()` a `create`/`update`; `TournamentsService` implementa ciclo transaccional `PENDING → CONFIRMED` y `PENDING_DELETE` + `deleteObjectsBestEffort` solo post-commit y expone `*Url` + 3 colores; `TournamentsSelfService` expone `*Url` y colores en `GET /tournaments/my-tournaments`.
    - `MatchesService`: reemplazado `save(Match, match)` con relaciones cargadas por `update(Match, { matchKey }, {...})` escalar en `recordResult()` y `updateStatus()`.
    - **Tests**: ampliadas 5 suites (`storage.service.spec.ts`, `tournaments.service.spec.ts`, `tournaments-self.service.spec.ts`, `matches.service.spec.ts` con `DOUBLES` + `update()` escalar, `progression.service.spec.ts` con arco XOR `DOUBLES`).
  - **Frontend (`front-tamanaco/` — `6bad285`, `1d960ac`)**:
    - `StorageUploadService`: ampliado `MediaUploadPurpose` con los 3 propósitos de torneo.
    - `image-upload-field`: soporte opcional `[required]="true"` con asterisco rojo `*`.
    - Nueva utilidad pura SSR-safe `tournament-theme.util.ts` (+ spec): validación/normalización `#RRGGBB` y cálculo exacto de contraste **WCAG 2.1** (`#FFFFFF` vs `#0F172A`, incl. colores medios como `#FB923C`).
    - **`MatchResultModal` (+ spec)**: cabecera explícita **`Slot 1`** vs **`Slot 2`** con nombres completos (Singles/Dobles), banner de ganador en vivo en `COMPLETED`, tarjetas `role="radio"` seleccionables en `WALKOVER`/`RETIRED`, y migración a `.ui-*`/`<app-icon>`.
    - **`ManageTournaments` (+ spec)**: modal `size="lg"` con 3 `<image-upload-field>` WebP (`Logo *`, `Banner`, `Patrocinante`), 3 pickers de color sincronizados con `#RRGGBB` + preview de contraste, tarjetas con barra `primaryColor`/logo/banner y título legible (`var(--primary-hover)`).
    - **`TournamentWorkspace`**: hero tematizado (`primaryColor` sólido + borde inferior `secondaryColor` + banner con scrim + logo + franja de patrocinante con borde `tertiaryColor`).
    - **`PlayerSelfProfile` (*Mis Torneos*)**: tarjetas solo lectura tematizadas + tabla de grupo envuelta en `.ui-table-scroll`; `player-self-profile.css` compactado bajo `4.00 kB`.
- **Verificación y SQA**:
  - `node .agents/scripts/verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (40/40 tablas, 40 drop tables, 57/57 FKs, 0 errores).
  - `nest build`: exit `0` | Jest Backend: **`36/36` suites, `204/204` tests PASSED** (+11 nuevos).
  - `tsc -p tsconfig.app.json --noEmit` + `ng build --configuration production`: exit `0`, **3 rutas SSR prerenderizadas**, **0 nuevas advertencias CSS `> 4 kB`**.
  - Vitest (`ng test` — 6 suites `SPEC-034`): **`6/6` suites, `19/19` tests PASSED**.
  - **Verificadores paralelos (`verify_implementation.py`) — Ronda 2**: **`overall_status: PASS`** (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, **`0` bloqueantes**). *(Ronda 1 detectó 1 bloqueante —`.tour-head h2` usando `--tour-primary` sobre blanco en `manage-tournaments.css`—, corregido en `1d960ac` junto al ratio WCAG exacto, hero y `--tour-tertiary`.)*
  - **SQA (`run_sqa_pipeline.py`) — Ronda 1**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**): 0 `.env`, 0 secretos, 0 SQL sin parametrizar, 0 XSS/inyección CSS, escenarios 1–5 y 7–8 cubiertos por pruebas unitarias.
- **Pendientes / Bloqueos**:
  - **Esperando aprobación explícita de Gate 3 (`SPEC-034`)** antes de hacer `git push`, abrir PR hacia `dev` o avanzar a **Diseño de `SPEC-035`**.
  - Pendiente operativo del usuario: ejecutar `node .agents/scripts/apply-tournament-identity-db.js` contra Neon dev/prod.
  - Advertencias no bloqueantes registradas en `PROJECT_CONTEXT.md` (BD aislada `DATABASE_URL_TEST`/Docker offline omitió Escenario 6 live-DB y E2E; restricciones menores de esquema URL y concurrencia `update()`).

---

## 2026-12-28 — [DESIGN-034] Cierre Gate 1 (SPEC-034..036) y Diseño Técnico de SPEC-034 (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 1 (Cierre Gate 1) y Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: documentación previa a Gate 2 (sin cambios de código ni SQL; rama objetivo `feature/SPEC-034-doubles-result-ux-and-tournament-visual-identity`)
- **Spec / Diseño**:
  - `docs/specs/SPEC-034-doubles-result-ux-and-tournament-visual-identity/spec.md` (`Aprobado` — Gate 1 cerrado 2026-12-28)
  - `docs/specs/SPEC-035-custom-stages-builder-ux-and-global-standings/spec.md` (`Aprobado` — Gate 1 cerrado 2026-12-28)
  - `docs/specs/SPEC-036-tournaments-standings-and-brackets-pdf-exports/spec.md` (`Aprobado` — Gate 1 cerrado 2026-12-28)
  - `docs/specs/SPEC-034-doubles-result-ux-and-tournament-visual-identity/design.md` (`Pendiente Gate 2`)
  - Notion `SPEC-034`: https://app.notion.com/p/44539948fd44811dbdb3ce6ea1301914?pvs=204 (`Estado: Pendiente Gate 2`)
- **Cambios realizados**:
  - **Git (`docs/`)**: cerrado Gate 1 en los 3 `spec.md`; redactado `DESIGN-034` completo (diagrama de secuencia Mermaid, 6 columnas en `Tournament` —imágenes `TEXT` + colores `VARCHAR(7)` con `CHECK` regex—, ampliación `MediaObject.purpose`, script aditivo e idempotente `sql/apply-tournament-identity-update.sql` + ejecutor `.agents/scripts/apply-tournament-identity-db.js`, guarda `/images/...` en `StorageService`, ciclo transaccional post-commit en `TournamentsService`, `update()` escalar en `MatchesService`, rediseño `MatchResultModal` con claridad `Slot 1`/`Slot 2`, `tournament-theme.util.ts` WCAG, integración en `ManageTournaments`/`TournamentWorkspace`/`PlayerSelfProfile`, y matriz de pruebas mapeada a los 8 escenarios).
  - **BD / Backend / Frontend**: sin cambios de código ni SQL en esta fase (pre-Gate 2).
- **Verificación y SQA**: N/A (fase de diseño).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 2 (`SPEC-034`)** para sincronizar `dev`, crear la rama `feature/SPEC-034-doubles-result-ux-and-tournament-visual-identity` e iniciar **Equipo 3 (`team-3-implement` → `team-3-verify` → `team-4-sqa`)**.

---

## 2026-12-28 — [SPEC-034, SPEC-035 y SPEC-036] Análisis de Requisitos del Módulo de Torneos (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: documentación previa a Gate 1 (sin cambios de código ni SQL; ramas objetivo `feature/SPEC-034-...`, `feature/SPEC-035-...`, `feature/SPEC-036-...` desde `dev` sincronizado con `origin/dev`)
- **Specs / Notion**:
  - `docs/specs/SPEC-034-doubles-result-ux-and-tournament-visual-identity/spec.md` — Notion: https://app.notion.com/p/44539948fd44811dbdb3ce6ea1301914?pvs=204
  - `docs/specs/SPEC-035-custom-stages-builder-ux-and-global-standings/spec.md` — Notion: https://app.notion.com/p/44539948fd44814d8372f6e124d7f816?pvs=204
  - `docs/specs/SPEC-036-tournaments-standings-and-brackets-pdf-exports/spec.md` — Notion: https://app.notion.com/p/44539948fd4481c186f8de95a8f1621e?pvs=204
- **Cambios realizados**:
  - **Notion**: creadas las 3 fichas en *Requisitos y Prototipos por Módulo* (`Módulo: Torneos`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`). *(Propiedad `Spec en Git` omitida por quirk MCP en nombres con espacios; ruta exacta incluida en el cuerpo de cada página).*
  - **Git (`docs/specs/`)**: redactados los 3 `spec.md` completos (`HU-*`, `RN-*`, RBAC y criterios *Given/When/Then*) siguiendo `_TEMPLATE_SPEC.md`.
  - **BD / Backend / Frontend**: sin cambios de código ni SQL en esta fase (pre-Gate 1).
- **Decisiones tomadas** (confirmadas por el Product Owner):
  - **Secuencia**: 3 SPECs secuenciales (`SPEC-034` → `SPEC-035` → `SPEC-036`).
  - **Punto 1 (Dobles)**: el flujo de backend opera correctamente; la mejora se enfoca en claridad UX de `Slot 1` vs `Slot 2` en `MatchResultModal` (nombres completos, ganador en vivo en `COMPLETED` y tarjetas seleccionables en `WALKOVER`/`RETIRED`) más endurecimiento de `MatchesService` (`update()` escalar) y tests específicos de `DOUBLES` en `MatchesService` y `ProgressionService`.
  - **Puntos 2 y 3 (Identidad visual y colores)**: 3 columnas de imagen como **`TEXT`** en `Tournament` (`logo NOT NULL`, `banner`, `sponsorImage` solo imagen WebP), backfill con logo oficial del club para torneos existentes, ampliación de `MediaObject.purpose` (`tournament-logo`, `tournament-banner`, `tournament-sponsor`, conservando `tournament-cover`), 3 columnas de color hex `#RRGGBB` (`primaryColor NOT NULL DEFAULT '#041162'`, `secondaryColor`, `tertiaryColor`), aplicadas en Backoffice + `/my-profile` (*Mis Torneos*) sin ruta pública.
  - **Punto 4 y 5 (`SPEC-035`)**: wizard guiado paso a paso para fases sin plantilla + migración `.ui-*`/`<app-icon>`; **coexistencia obligatoria** entre las **tablas separadas por grupo** (intactas con matriz cruzada y partidos) y la **Tabla General del Torneo** unificada (ambas accesibles por separado o simultáneamente con opción *Ver ambas*), respetando estrictamente los puntos y el orden de desempates modificable por el organizador (`stageConfig.tiebreakers`).
  - **Punto 6 (`SPEC-036`)**: PDFs con `pdfkit@0.17.2` + sello PNG oficial **`Tamanaco Asociación Deportiva`** + acentos `primaryColor` (sin `sharp` ni incrustación WebP), RBAC `ADMIN`/`STAFF` (`tournaments:read`) + `PLAYER` (`tournaments:read_self` anti-IDOR en sus propios torneos).
- **Verificación y SQA**: N/A (fase de requisitos).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de GATE 1** (incluyendo confirmación de la explicación de Tabla General de `SPEC-035`) antes de iniciar **Equipo 2 — Diseño Técnico (`team-2-design`)** comenzando por `SPEC-034`.

---

## 2026-12-28 — [SPEC-033] Implementación, Verificación Paralela y SQA en Verde (Neon Object Storage, `ObjectStoragePort` y Subida Directa WebP)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura Rondas 1–2) y Equipo 4 (SQA Estático y Dinámico) — **Pendiente Gate 3**
- **Rama / PR**: `feature/SPEC-033-neon-object-storage-webp-uploads` (creada desde `dev`; sin push ni PR aún)
- **Commits**: `8883de5`, `de5980c`, `1fbe156`, `31f1edc`
- **Spec / Diseño / ADR**:
  - `docs/specs/SPEC-033-neon-object-storage-webp-uploads/{spec,design}.md` (`Listo para Despliegue`)
  - `docs/adr/0008-object-storage-port-and-transactional-media-lifecycle.md` (`Aceptado`)
  - Notion: https://app.notion.com/p/44539948fd4481dbb121cdc976b7fa87?pvs=204 (`Listo para Despliegue`)
- **Cambios realizados**:
  - **BD (`sql/` — `8883de5`)**: esquema actualizado de **39 → 40 tablas**, **56 → 57 FKs** y **26 → 28 permisos RBAC**. Agregada tabla `MediaObject` (`objectKey UNIQUE`, `CHECK` en `purpose`/`status`/`fileSize`, 3 índices), FK `MediaObject_Profile_FK` (`ON DELETE SET NULL`), `DROP TABLE IF EXISTS MediaObject CASCADE`, permisos `storage:upload` (`ADMIN`, `STAFF`) y `storage:cleanup` (solo `ADMIN`). Creados script aditivo e idempotente `sql/apply-media-object-update.sql` y ejecutor `.agents/scripts/apply-media-object-db.js` (no destructivo; pendiente de ejecutar por el usuario contra Neon dev).
  - **Backend (`api-tamanaco/` — `de5980c`, `31f1edc`)**: instaladas `@aws-sdk/client-s3` y `@aws-sdk/s3-request-presigner`; documentadas 12 variables `STORAGE_*` en `.env.example`; creado módulo `src/storage/` con puerto **`ObjectStoragePort`** (`OBJECT_STORAGE_PORT`), adaptador **`S3CompatibleStorageAdapter`** (firma estricta `ContentType` + `ContentLength`, `503` si no configurado incluso en `deleteObjects`/`cleanupOrphans`), entidad TypeORM `MediaObject` 1:1 con DDL, `MediaObjectRepository` (`pessimistic_write` + propiedades camelCase en `QueryBuilder`), `PresignUploadDto` (`@Equals('image/webp')`, `@Max(2097152)`) y `CleanupOrphansDto`, `StorageService` (cuota `10` `PENDING`/usuario → `429`, verificación de propiedad `uploadedByProfileKey` y permiso de dominio por `purpose`, `dryRun`, `deleteObjectsBestEffort`), `StorageController` (`POST /storage/presign-upload`, `POST /storage/cleanup-orphans`) y `StorageModule` conectado a `AppModule`/`PlayersModule`. Integrado ciclo transaccional en `PlayersService` (confirmación `PENDING` → `CONFIRMED`, reemplazo/eliminación `PENDING_DELETE` con `DeleteObject` *best-effort* solo post-commit, `deleteById` transaccional, `trim()` en keys y exposición de `photoOneUrl`/`photoTwoUrl` compatibles con URLs legadas `http(s)://`/`data:image/`).
  - **Frontend (`front-tamanaco/` — `1fbe156`, `31f1edc`)**: creados `webp-image-compressor.ts` (SSR-safe, máx. `1200 px`, `q=0.80`, origen `<= 10 MB`, WebP `<= 2 MB`, error explícito sin subir crudo si no soporta WebP) y `StorageUploadService` (`HttpBackend` sin `Authorization` JWT en el `HTTPS PUT` directo a NOS con progreso `0..100%`). Agregado icono `'upload'` a `icon-registry.ts` (44 iconos). Extendido `image-upload-field` (estados `compressing`/`uploading`/`done`/`error`, `<app-icon>`, `role="progressbar"`, `role="alert"`, accesibilidad teclado, reversión de `localPreviewUrl` cuando `status==='error'` o cambia `initialPreview`, MIME unificado y rechazo de archivo vacío). Actualizados `player.model.ts`, `player-create-form` (deshabilita submit mientras sube, envía `objectKey`), `players-table` y `details-player`.
- **Verificación y SQA**:
  - `node .agents/scripts/verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (40/40 tablas, 40 drop tables, 57/57 FKs, 0 errores).
  - `nest build`: exit `0` | Jest Backend: **`36/36` suites, `193/193` tests PASSED** (incl. 4 suites `src/storage/` + lifecycle en `players.service.spec.ts`).
  - `tsc -p tsconfig.app.json --noEmit` + `ng build --configuration production`: exit `0`, 3 rutas SSR prerenderizadas, 0 advertencias CSS nuevas.
  - Vitest Frontend (`SPEC-033`): **`5/5` suites, `18/18` tests PASSED**.
  - **Verificadores paralelos (`verify_implementation.py`) — Ronda 2**: **`overall_status: PASS`** (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, **`0` bloqueantes**). *(Ronda 1 detectó 2 bloqueantes —`cleanupOrphans` no devolvía `503` sin config y `image-upload-field` conservaba `localPreviewUrl` tras error—, ambos corregidos en `31f1edc`.)*
  - **SQA (`run_sqa_pipeline.py`) — Ronda 1**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**): 0 secretos, 0 SQL concatenado, 0 XSS, 0 `Authorization` JWT en `PUT` prefirmado, escenarios 1–8 cubiertos por pruebas unitarias/integración.
- **Pendientes / Bloqueos**:
  - **Esperando aprobación explícita de Gate 3** antes de hacer `git push` o abrir PR hacia `dev`.
  - Pendiente operativo del usuario: ejecutar `node .agents/scripts/apply-media-object-db.js` contra Neon dev, configurar variables `STORAGE_*` reales en dev/Cloud Run y aplicar política CORS en el bucket NOS (`http://localhost:4200` + dominio Vercel).
  - Advertencias no bloqueantes registradas en `PROJECT_CONTEXT.md` (`DATABASE_URL_TEST`/Docker offline omitió E2E live-DB y navegador).

---

## 2026-12-28 — [DESIGN-033] Cierre Gate 1 y Diseño Técnico de Neon Object Storage (NOS), `ObjectStoragePort` y Subida WebP (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 1 (Cierre Gate 1) y Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación previa a Gate 2; rama objetivo `feature/SPEC-033-neon-object-storage-webp-uploads`)
- **Spec / Diseño**:
  - `docs/specs/SPEC-033-neon-object-storage-webp-uploads/spec.md` (`Aprobado` — Gate 1 cerrado 2026-12-28)
  - `docs/specs/SPEC-033-neon-object-storage-webp-uploads/design.md` (`Pendiente Gate 2`)
  - `docs/adr/0008-object-storage-port-and-transactional-media-lifecycle.md` (`Propuesto`)
  - Notion: https://app.notion.com/p/44539948fd4481dbb121cdc976b7fa87?pvs=204 (`Estado: Pendiente Gate 2`)
- **Cambios realizados**:
  - **Git (`docs/`)**: actualizado `spec.md` con decisiones congeladas; creados `ADR-0008` y `design.md` completos (diagramas Mermaid de componentes, secuencia y máquina de estados; DDL de `MediaObject` → **40 tablas, 57 FKs, 28 permisos RBAC**; script aditivo e idempotente para Neon dev; puerto `ObjectStoragePort` + `S3CompatibleStorageAdapter`; contratos `/storage/presign-upload` y `/storage/cleanup-orphans`; integración transaccional post-commit en `PlayersService`; frontend WebP + `HttpBackend` sin JWT en `PUT` + extensión `image-upload-field` con `.ui-*`/`<app-icon>`; estrategia de pruebas mapeada a los 8 escenarios).
  - **Notion**: estado actualizado a `Pendiente Gate 2` con resumen de decisiones congeladas y referencias a `design.md` y `ADR-0008`.
  - **BD / Backend / Frontend**: sin cambios de código ni SQL en esta fase (pre-Gate 2).
- **Decisiones tomadas**:
  - Bucket público controlado (`STORAGE_PUBLIC_BASE_URL`) guardando `objectKey` relativo en `Player.photoOne`/`photoTwo` (API resuelve `photoOneUrl`/`photoTwoUrl` con compatibilidad legada).
  - Parámetros WebP/TTL: máx. `1200 px`, calidad `0.80`, origen `<= 10 MB`, WebP `<= 2 MB`, presign `PUT` `300 s`, TTL `PENDING` `24 h`, cuota `10` `PENDING` por usuario.
  - 2 permisos RBAC dedicados: `storage:upload` (`ADMIN`, `STAFF` + permiso de dominio por `purpose`) y `storage:cleanup` (exclusivo `ADMIN`).
  - Puerto desacoplado `ObjectStoragePort` (`OBJECT_STORAGE_PORT`) + `S3CompatibleStorageAdapter` para facilitar cambio futuro a R2, Supabase o GCS.
- **Verificación y SQA**: N/A (fase de diseño).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 2** para crear la rama `feature/SPEC-033-neon-object-storage-webp-uploads` e iniciar **Equipo 3 (`team-3-implement` → `team-3-verify` → `team-4-sqa`)**.

---

## 2026-12-28 — [SPEC-033] Análisis de Requisitos: Integración Neon Object Storage (NOS) y Subida Directa WebP (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación previa a Gate 1; rama objetivo `feature/SPEC-033-neon-object-storage-webp-uploads`)
- **Spec / Diseño**: `docs/specs/SPEC-033-neon-object-storage-webp-uploads/spec.md` (Notion: https://app.notion.com/p/44539948fd4481dbb121cdc976b7fa87?pvs=204)
- **Cambios realizados**:
  - **Notion**: creada la ficha `SPEC-033` en *Requisitos y Prototipos por Módulo* (`Módulo: Cuentas`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`). *(Propiedad `Spec en Git` omitida por quirk MCP en nombres con espacios; ruta exacta incluida en el cuerpo de la página).*
  - **Git (`docs/specs/`)**: redactado `spec.md` alineado con `docs/diagrams/02-contenedores-tamanaco.drawio`, cubriendo los 5 pilares (compresión WebP cliente, subida directa S3 con URLs prefirmadas `PUT`, tabla y máquina de estados `MediaObject` con borrado post-commit y limpieza de huérfanos `ADMIN`, visualización en jugadores y configuración/CORS segura), `RN-1` a `RN-10` y 8 criterios de aceptación *Given/When/Then*.
  - **BD / Backend / Frontend**: sin cambios de código ni SQL en esta fase (pre-Gate 1).
- **Decisiones tomadas**: ninguna congelada todavía; 3 preguntas abiertas documentadas en `spec.md` (lectura pública vs prefirmada `GET` y formato guardado en `Player.photoOne`/`photoTwo`, parámetros de compresión/TTL por defecto y reutilización de los 26 permisos RBAC vs nuevos slugs).
- **Verificación y SQA**: N/A (fase de requisitos).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de Gate 1** y respuesta a las 3 preguntas abiertas antes de iniciar **Equipo 2 — Diseño Técnico (`team-2-design`)**.

---

## 2026-12-27 — [FIX] Diagnóstico y endurecimiento de eliminación de cuentas (`DELETE /accounts/profiles/:profileKey`)
- **Equipo / Fase**: Diagnóstico + Fix puntual (Backend / Frontend) — Rama `fix/accounts-delete-error`
- **Rama / PR**: `fix/accounts-delete-error` (creada desde `dev` `9145a17`; sin push ni PR aún)
- **Spec / Diseño**: Extiende `SPEC-028` (`docs/specs/SPEC-028-accounts-and-staff-manager/`)
- **Causa raíz y hallazgos en las 3 capas**:
  - **BD (`sql/alter.sql` vs Neon dev)**: verificados sin diferencias. Las 5 FKs de `Profile`, `ProfileRole` y `Email` (`email_player_fk`, `profile_email_fk`, `profile_player_fk`, `profilerole_profile_fk`, `profilerole_role_fk`) tienen `ON DELETE CASCADE` y 0 triggers. Reproducción en transacción con `ROLLBACK` sobre Neon dev mediante `AccountsService.deleteProfile()` resultó `OK` para `STAFF` (`profileKey=2`, elimina `ProfileRole` → `Profile` → `Email`), `PLAYER` (`profileKey=3`, preserva `Player` y `Email`) y `ADMIN+PLAYER` (`profileKey=4`, preserva `Player` y `Email`).
  - **Frontend (`front-tamanaco/`)**:
    1. **Causa raíz principal (`account-action-modal.html`)**: los formularios de los modos `delete-account` y `edit-roles` usaban `<form (ngSubmit)="submit()">` **sin `[formGroup]` y sin `FormsModule`** importado en `AccountActionModal` (solo `ReactiveFormsModule`). En Angular, `(ngSubmit)` solo lo emiten `FormGroupDirective` o `NgForm`, por lo que al confirmar con `Eliminar cuenta` (o `Guardar roles`) **nunca se invocaba `submit()` ni se enviaba la petición HTTP al backend**.
    2. `src/environments/environment.prod.ts` tenía barra final (`https://api-tamanaco-206025045124.us-east5.run.app/`), lo que provocaba URLs con doble barra (`//accounts/profiles/:profileKey`) en producción.
    3. `AccountsService.baseUrl` concatenaba `${environment.apiUrl}/accounts` sin normalizar barras finales.
    4. `AccountActionModal.extractError()` devolvía solo el mensaje genérico cuando ocurría un error de red (`status: 0`) o un cuerpo HTTP no-JSON (`404`/`500`).
  - **Backend (`api-tamanaco/`)**:
    1. `AccountsService.deleteProfile()` no validaba `deleteResult.affected` en `profileRepo.delete({ profileKey })` (ante borrado concurrente o fila ausente devolvía `200 OK` e intentaba borrar `Email`).
    2. `handlePersistenceError()` mapeaba `23503` (violación FK) a `400` genérico en lugar de `409 Conflict` y no registraba en `Logger` los errores de persistencia ni inesperados.
- **Cambios realizados**:
  - **`front-tamanaco/src/app/features/accounts/components/account-action-modal/account-action-modal.html`**: reemplazado `(ngSubmit)="submit()"` por `(submit)="$event.preventDefault(); submit()"` en `delete-account` y `edit-roles` para disparar `submit()` al hacer clic o presionar Enter sin importar `FormsModule`.
  - **`front-tamanaco/src/environments/environment.prod.ts`**: eliminada la barra final de `apiUrl`.
  - **`front-tamanaco/src/app/features/accounts/services/accounts.service.ts`**: normalización `environment.apiUrl.replace(/\/+$/, '')`.
  - **`front-tamanaco/src/app/features/accounts/components/account-action-modal/account-action-modal.ts`**: mejorado `extractError()` para mostrar mensajes `400`/`404`/`409`/`500` (string o array), `status === 0` (*No se pudo conectar con el servidor.*) y `(HTTP <status>)` en cuerpos no-JSON.
  - **`api-tamanaco/src/auth/services/accounts.service.ts`**: agregado `Logger`, validación `if (!deleteResult.affected)` → `NotFoundException` (`404`) con rollback, guarda `existingProfile.email_emailKey != null` al limpiar `Email` huérfano, y mapeo PG `23503` → `ConflictException` (`409`) manteniendo `23502`/`22P02` → `BadRequestException` (`400`).
  - **Pruebas de regresión**:
    - `api-tamanaco/src/auth/services/accounts.service.spec.ts`: tests para `affected: 0` (rollback + `404` sin borrar `Email`), PG `23503` → `409` y PG `23502` → `400`.
    - `api-tamanaco/src/auth/accounts-rbac.integration.spec.ts`: propagación HTTP `404`/`400`/`409` en `DELETE /accounts/profiles/:profileKey`.
    - `front-tamanaco/src/app/features/accounts/components/account-action-modal/account-action-modal.spec.ts` (nuevo): éxito en `PLAYER` preservando datos, errores `409`/`500`/`status: 0` sin cerrar modal, bloqueo del último `ADMIN` y checkbox de auto-eliminación.
    - `front-tamanaco/src/app/features/accounts/pages/manage-accounts/manage-accounts.spec.ts`: recarga de listas (`profiles`, `unlinkedPlayers`) y cierre de modal al eliminar cuenta ajena.
- **Verificación y SQA**:
  - `node .agents/scripts/verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (39/39 tablas, 56/56 FKs, 0 errores).
  - `nest build`: exit `0` | Jest: **32/32 suites, 167/167 tests PASSED**.
  - `tsc -p tsconfig.app.json --noEmit`: exit `0` | `ng build --configuration production`: exit `0` (3 rutas SSR prerenderizadas).
  - Vitest (`src/app/features/accounts/**/*.spec.ts`): **3/3 suites, 9/9 tests PASSED** (incl. clic real en `button[type="submit"]` para `delete-account` y `edit-roles`).
- **Pendientes / Bloqueos**: detenido antes de `push`/PR para revisión y aprobación del usuario. Nota: si el error original ocurre en producción contra Cloud Run por una causa distinta (p. ej. CORS/5xx específico), revisar los logs en Cloud Run ahora que `handlePersistenceError` emite `Logger.error(...)` y la UI muestra `(HTTP <status>)`.

---

## 2026-12-26 — [SPEC-032] Preparación de Despliegue (Neon + Google Cloud Run + Vercel)
- **Equipo / Fase**: Equipo 5 — Despliegue y CI/CD (`team-5-deploy`) — Pendiente Gate 3
- **Rama / PR**: `feature/SPEC-032-deploy-cloud-run-vercel` (creada desde `dev` `2242c67` tras merges de PR #14 `SPEC-030` y PR #15 `SPEC-031`)
- **Cambios realizados**:
  - **Backend (`api-tamanaco/`)**:
    - `src/app.controller.ts` + `src/app.module.ts`: endpoint público `GET /health` (`@Public()`) para probes de Cloud Run.
    - `src/main.ts`: `CORS_ORIGIN` configurable (uno o varios orígenes separados por coma) y bind explícito en `0.0.0.0:PORT`.
    - `Dockerfile`: actualizado a `node:22-alpine`, `npm ci --omit=dev`, usuario no-root `USER node` y `PORT=8080`.
    - `.dockerignore`: excluidos `.env`, `.env.*`, `coverage` y `test`.
  - **Frontend (`front-tamanaco/`)**:
    - `src/environments/environment.prod.ts` + `fileReplacements` en `angular.json` (`configurations.production`).
    - `vercel.json`: `buildCommand`, `outputDirectory: "dist/front-tamanaco/browser"` y rewrite SPA hacia `/index.csr.html`.
  - **Documentación**: creada guía paso a paso `docs/DEPLOY_CLOUD_RUN_VERCEL.md` (Neon `prod`, `gcloud run deploy`, Vercel, smoke test y rollback).
- **Verificación**:
  - `nest build`: exit `0` | `dist/assets/logos/logo-tamanaco-sin-fuego.png`: presente (`True`) | Jest: **32/32 suites, 164/164 tests PASSED**.
  - `tsc -p tsconfig.app.json --noEmit` + `ng build --configuration production`: exit `0`, 3 rutas SSR prerenderizadas, `fileReplacements` verificado en bundle (`True`).
- **Pendientes / Bloqueos**: **Esperando aprobación de Gate 3** para push/PR hacia `dev` y que el usuario complete las credenciales reales en Neon, Cloud Run (`gcloud run deploy`) y Vercel (`environment.prod.ts` con la URL real).

---

## 2026-12-26 — [SPEC-031 Fix Gate 3] Asteriscos `*` Restaurados y Ubicación Geográfica Opcional
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos Ronda 3) y Equipo 4 (SQA Ronda 2) — Pendiente Gate 3
- **Rama / PR**: `feature/SPEC-031-players-module-redesign-and-catalog-modals` (commit `30cbbbc`)
- **Spec / Diseño**: `docs/specs/SPEC-031-players-module-redesign-and-catalog-modals/{spec,design}.md`
- **Cambios realizados**:
  - **BD (`sql/` + Neon dev)**: `Player.Place_placeKey` cambiado de `INT NOT NULL` a **`INT` (nullable)** en `sql/create.sql` (manteniendo `Player_Place_FK` en `sql/alter.sql`, **39 tablas, 56 FKs y 26 permisos RBAC**). Agregados `sql/apply-player-optional-place-update.sql` y `.agents/scripts/apply-player-optional-place-db.js` (idempotente, no destructivo) y **aplicado en Neon dev** (`player.place_placekey` → `is_nullable: 'YES'`).
  - **Backend (`api-tamanaco/`)**: `Player.place_placeKey` y relación `@ManyToOne` `place` actualizados a `nullable: true`; `CreatePlayerDto.place_placeKey` opcional (`@IsOptional`, `@Transform` `""` → `null`, `@IsInt`, `@Min(1)`); `PlayersService.create/update` permiten `null` en `place_placeKey`; +3 pruebas unitarias/DTO en `players.service.spec.ts`.
  - **Frontend (`front-tamanaco/`)**: restaurado `*` rojo (`required-mark`) y retirada la etiqueta `(opcional)` en `form-field`, `select-field`, `image-upload-field`, `catalog-create-modal` y `player-create-form`; `<option value="" [disabled]="required()">` en `select-field` para permitir limpiar selectores opcionales; `CreatePlayerPayload.place_placeKey?: number | null`; `countryKey`/`place_placeKey` opcionales en formulario y precarga en edición (`null` limpio).
- **Verificación y SQA**:
  - `verify-schema-sync.js`: **`SCHEMA_SYNC_PASS`** (39/39 tablas, 56/56 FKs, 0 errores).
  - **Verificadores paralelos (`verify_implementation.py`) — Ronda 3**: **`overall_status: PASS`** (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, **`0` bloqueantes**).
  - **SQA (`run_sqa_pipeline.py`) — Ronda 2**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**):
    - Backend Jest: **`32/32` suites, `164/164` tests PASSED** | `nest build` exit `0`.
    - Frontend `tsc` + `ng build --configuration production`: exit `0`, 3 rutas SSR prerenderizadas, 0 nuevas advertencias CSS.
    - Frontend Vitest: **`43/45` suites, `101/103` tests PASSED** (`player-create-form.spec.ts` **6/6**; solo 2 scaffolds CLI preexistentes: `app.spec.ts`, `players-table.spec.ts`).
- **Pendientes / Bloqueos**: **Esperando aprobación de Gate 3 (`SPEC-031`)** para push y apertura de PR. (Nota menor no bloqueante: considerar `[ngValue]="null"` en `select-field.html` si un `FormControl` inicia en `null` para mostrar placeholder explícito en lugar de vacío.)

---

## 2026-12-26 — [SPEC-031] Implementación, Verificación Paralela y SQA en Verde (Módulo de Jugadores, Multi-Categoría y Modales de Catálogos Inline)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura) y Equipo 4 (SQA Estático y Dinámico) — Pendiente Gate 3
- **Rama / PR**: `feature/SPEC-031-players-module-redesign-and-catalog-modals` (apilada sobre `feature/SPEC-030-ui-ux-design-system-icons-and-login` **PR #14**: https://github.com/freddybit/tamanaco-tennis-management/pull/14)
- **Commits**: `2daf207`, `1cea3e0`, `84745e0`, `6009d28`
- **Spec / Diseño**: `docs/specs/SPEC-031-players-module-redesign-and-catalog-modals/{spec,design}.md`
- **Cambios realizados**:
  - **BD (`sql/`)**: sin cambios DDL (se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**).
  - **Backend (`api-tamanaco/` — `1cea3e0`, `6009d28`)**:
    - Migración de `CreateClubDto`, `CreateRankingDto`, `CreateTennisCategoryDto` y `UpdateTennisCategoryDto` a clases `class-validator`/`class-transformer` con `@Transform` trim, `@MaxLength` alineado a DDL y rechazo explícito de `null` en `PATCH /tennis-categories/:id` (`@ValidateIf` + guard defensivo → `400 Bad Request`).
    - Validación `ParseIntPipe` en `:id`, validación positiva `?rankingKey >= 1` (`400` para `0`/negativos), RBAC **`ADMIN`** intacto (`accounts:manage` en `POST /clubs`, `categories:create` en `POST /ranking` y `POST /tennis-categories`).
    - **3 bugs reales corregidos**: `TennisCategoriesService.create()` ahora devuelve la entidad guardada con `catKey`; `TennisCategoriesController`/`Repository.findAll()` aplican filtro `?rankingKey=`; `TennisCategoryRepository.update()` implementado (antes stub vacío) y `PATCH` asigna la relación `ranking` actualizada.
    - Nuevas suites: `club.service.spec.ts` y `catalogs-validation-rbac.integration.spec.ts` (HTTP con `ValidationPipe` + `PermissionsGuard` + `AuthUserDto`).
  - **Frontend (`front-tamanaco/` — `84745e0`, `6009d28`)**:
    - **`manage-players`**: eliminada tarjeta `"Clubes afiliados activos"`; ahora muestra los **3 KPIs** (**Total de jugadores registrados**, **Hombres (Masculino)**, **Mujeres (Femenino)**) y oculta KPIs/tabla cuando `errorMessage()` está activo.
    - **`details-player`**: rediseño completo (`/backoffice/players/:id`, `RenderMode.Client`) con hero `Tamanaco Asociación Deportiva`, avatar/iniciales, cédula, estado financiero, acciones rápidas RBAC (`Editar jugador`, `Ver relación de cuenta`, `Volver`), datos personales, canales de contacto, clubes, **todas las categorías** con ranking/posición, resumen financiero, estadísticas deportivas (`winRate()`), foto secundaria y 4 estados. CSS ajustado bajo `4 kB`.
    - **Moléculas y formulario sin `*` rojo (`form-field`, `select-field`, `image-upload-field`, `player-create-form`)**: eliminado asterisco rojo en obligatorios y agregada etiqueta discreta **`(opcional)`** únicamente en Segundo Nombre, Segundo Apellido, Fecha de Nacimiento y Fotografías (`initialPreview` conectado en edición).
    - **Multi-categoría y modales inline (`player-create-form`, `catalog-create-modal`)**: `FormArray` dinámico Ranking → Categoría con caché independiente, botón eliminar cuando hay `> 1`, bloqueo anti-duplicados (`role="alert"`), precarga completa en edición y payload deduplicado `tennisCategoriesKeys: number[]`; botones inline **`+ Nuevo club`**, **`+ Nuevo ranking`** y **`+ Nueva categoría`** visibles solo para `ADMIN` abriendo `CatalogCreateModal` (reutiliza `<app-finance-modal>`, `takeUntilDestroyed()`, recarga catálogo y auto-selecciona sin perder progreso). Glifos `✕` reemplazados por `<app-icon name="trash-2" />`.
    - Tipado `description?`/`type?` anulables en `TennisCategory`.
  - **Notion**: ficha `SPEC-031` (`44239948-fd44-81c3-998d-c1dd34d7acd3`) actualizada a `Listo para Despliegue`.
- **Verificación y SQA**:
  - **Build producción + SSR (`ng build --configuration production`)**: exit 0, **`3` rutas SSR prerenderizadas**, **`0` nuevas advertencias CSS** (`details-player.css` y `player-create-form.css` `< 4.00 kB`; solo se mantienen `groups-board.css` `4.74 kB` y `stage-pipeline-map.css` `4.33 kB`).
  - **Verificadores paralelos solo-lectura (`verify_implementation.py`) — Ronda 2**: **`overall_status: PASS`** (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, **`0` bloqueantes**). *(Ronda 1 detectó 2 bloqueantes backend —`null` en `UpdateTennisCategoryDto` y tipo `AuthenticatedUser` en integration spec—, ambos corregidos en `6009d28`.)*
  - **SQA (`run_sqa_pipeline.py`) — Ronda 1**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**):
    - `verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
    - `nest build`: exit 0 | `tsc -p tsconfig.app.json --noEmit` (front): exit 0 | `tsc --noEmit` (back): 0 errores en `SPEC-031` (1 preexistente en `accounts.service.spec.ts:448`).
    - Jest Backend: **`32/32` suites, `161/161` tests PASSED**.
    - Vitest Frontend: **`43/45` suites, `100/102` tests PASSED** (**100%** de suites de `SPEC-031` en verde; reducidos los fallos de scaffolds CLI preexistentes de `6` a `2`: `app.spec.ts`, `players-table.spec.ts`).
    - Seguridad: 0 `.env`, 0 secretos, 0 SQL sin parametrizar, 0 sinks XSS, 0 `console.log` nuevos.
- **Pendientes / Bloqueos**:
  - **Esperando aprobación de Gate 3 (`SPEC-031`)** para push y apertura de PR (apilada sobre PR #14 de `SPEC-030`).
  - Advertencias no bloqueantes heredadas: `DATABASE_URL_TEST` / Docker offline (E2E live-DB y navegador omitidos en esta corrida), falta `UNIQUE` en BD para nombres de catálogos (ventana TOCTOU teórica sin DDL), `23503` en `DELETE` de catálogos referenciados y `3` DTOs `interface` pendientes fuera de alcance (`create-place`, `create-player-club`, `create-verification`).

---

## 2026-12-26 — [DESIGN-031] Diseño Técnico del Módulo de Jugadores, Multi-Categoría y Modales de Catálogos (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` / en paralelo a revisión Gate 3 de `SPEC-030` (rama objetivo `feature/SPEC-031-players-module-redesign-and-catalog-modals`)
- **Spec / Diseño**:
  - `docs/specs/SPEC-031-players-module-redesign-and-catalog-modals/spec.md` (Gate 1 aprobado)
  - `docs/specs/SPEC-031-players-module-redesign-and-catalog-modals/design.md` (Pendiente Gate 2)
- **Cambios realizados**:
  - **Notion**: ficha `SPEC-031` (`44239948-fd44-81c3-998d-c1dd34d7acd3`) actualizada a `Pendiente Gate 2`.
  - **Git (`docs/`)**: redactado `DESIGN-031` con arquitectura completa sin cambios en `sql/`, migración de `CreateClubDto`/`CreateRankingDto`/`CreateTennisCategoryDto`/`UpdateTennisCategoryDto` a `class-validator`, `ParseIntPipe`, validación `404`/`409`, corrección de 3 bugs reales detectados en `tennis-categories` (retorno sin `catKey` en `create()`, filtro `?rankingKey=` ignorado en `findAll()`, stub vacío en `update()`), 3 KPIs por sexo en `manage-players`, rediseño de `details-player`, moléculas sin `*` rojo con `(opcional)`, `FormArray` multi-categoría y `CatalogCreateModal` solo `ADMIN`.
  - **BD / Backend / Frontend**: sin cambios de código en esta fase (pre-Gate 2).
- **Pendientes / Bloqueos**: **Esperando aprobación de Gate 2 (`SPEC-031`)** y confirmación de **Gate 3 (`SPEC-030`)**.

---

## 2026-12-26 — [SPEC-030 Fix] Nuevo Logo Oficial Recortado, Favicon Multi-Resolución y Escala de `auth-header`/`login`
- **Equipo / Fase**: Equipo 3 (Fix solicitado en Gate 3) — Pendiente re-aprobación de Gate 3
- **Rama / PR**: `feature/SPEC-030-ui-ux-design-system-icons-and-login`
- **Cambios realizados**:
  - **Assets (`front-tamanaco/public/`)**: generado desde la imagen oficial adjuntada (`2000×1323` RGBA con márgenes vacíos, recortado al bounding box exacto `1279×1051` + `12px` de margen):
    - `public/images/logos/tamanaco-logo.png`: **`960×789` RGBA** (`814 KB`, alta nitidez sin recortar la llama ni el aro).
    - `public/images/logos/tamanaco-favicon.png`: **`192×192` RGBA** (`39 KB`, cobertura ~`92%`).
    - `public/favicon.ico`: icono multi-resolución (**`16×16`**, **`32×32`**, **`48×48`** con PNG RGBA embebidos, `6.2 KB`).
  - **`src/index.html`**: añadidos `<link rel="icon" type="image/png" sizes="192x192" href="/images/logos/tamanaco-favicon.png">` y `<link rel="apple-touch-icon" href="/images/logos/tamanaco-favicon.png">`.
  - **`auth-header.css`**: altura de encabezado `84px` y logo ampliado a **`height: 64px; width: auto;`** (`50px` en móvil) con `drop-shadow` sutil y título `1.15rem`.
  - **`login.css`**: contenedor `.brand-crest` ampliado de `104×104px` a **`width: min(260px, 82%)`** (`180px` en móvil) centrado en panel izquierdo (`max-width: 960px`) con `.brand-logo` al `100%` y CSS compacto (`< 4 kB`).
- **Verificación y SQA**: verificación visual de los PNGs generados (sin cortes), `tsc --noEmit`, `ng build --configuration production`, tests de `auth-header`/`login` y re-ejecución de `verify_implementation.py`.
- **Pendientes / Bloqueos**: **Esperando aprobación del login actualizado y Gate 3** para push/PR hacia `dev`.

---

## 2026-12-26 — [SPEC-030] Implementación, Verificación Paralela y SQA en Verde (Sistema de Diseño UI/UX, `<app-icon>`, Login y Auditoría de Vistas)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura) y Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-030-ui-ux-design-system-icons-and-login` (creada desde `dev` `8477eb6`; commits: `f7d569b`, `03e9d92`)
- **Spec / Diseño**: `docs/specs/SPEC-030-ui-ux-design-system-icons-and-login/{spec,design}.md`, `docs/adr/0007-frontend-design-system-and-inline-lucide-icons.md`
- **Cambios realizados**:
  - **BD (`sql/`) y Backend (`api-tamanaco/`)**: sin cambios (se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**).
  - **Frontend (`front-tamanaco/` — `03e9d92`)**:
    - **Tokens y utilidades globales (`src/styles.css`)**: escala estricta de espaciado (`4px`/`8px`), 3 radios estructurales (`--radius-sm`/`--radius-md`/`--radius-lg` + `--radius-pill`), paleta semántica, foco `:focus-visible`, `:disabled`, y capa utilitaria `.ui-*` (incl. `.ui-table` con `thead sticky`), reduciendo `12` de `14` hojas CSS previamente `> 4 kB` por debajo de `4 kB` (`account-details.css` `7.37 kB` → `< 3 kB`, `player-self-profile.css` `6.50 kB` → `< 3 kB`).
    - **Primitivas compartidas standalone (`shared/ui/` y `shared/services/`)**: `<app-icon>` (`icon-registry.ts` con **43 iconos Lucide inline**, renderizado declarativo con `@for`/`@switch`, 0 XSS, 0 dependencias npm, SSR-safe), `<app-skeleton>` (`kpi`/`table`/`cards`/`detail`/`form`), `<app-empty-state>` (icono + texto + CTA), `<app-error-state>` (`role="alert"` + *Reintentar*) y `ToastService` + `<app-toast-container>` (montado en `app.html`/`app.ts`, timers protegidos con `isPlatformBrowser`).
    - **Eliminación de iconos estáticos y SVGs heterogéneos**: eliminados los 5 archivos `public/images/icons/{edit,eye,plus,trash,trophy}-icon.svg` y reemplazados todos los SVGs Material/sueltos (conservando solo los SVG de datos `bracket-tree-svg` y `stage-pipeline-map`).
    - **Rediseño `/auth/login` y `auth-header`**: ruta corregida a `/images/logos/tamanaco-logo.png` (logo oficial con fuego), split-card institucional SSR-safe en `/auth/login` con `<app-icon>` (eliminando refs rotas `user.png`/`padlock.png`), toggle de contraseña y `<app-error-state [compact]="true">`.
    - **Marca unificada y PDF-only**: unificación a **`Tamanaco Asociación Deportiva`** en `index.html`, headers, footers, sidebar, login, `accounts`, `players`, `finances`, `player-self-profile` y defaults `receptor` de pagos; verificación de 0 botones Excel/CSV en Finanzas; corrección de los 2 fallbacks residuales `estado-cuenta-*.pdf` → **`relacion-cuenta-*.pdf`** (`account-details.ts`, `player-self-profile.ts`).
    - **Auditoría integral de vistas**: aplicadas mejoras de jerarquía, 4 estados, toasts y `thead sticky` en `accounts`, `players`, `finances`, `player-self-profile` y `tournaments`.
  - **Notion**: ficha `SPEC-030` (`44239948-fd44-81c5-b5e2-fd55ec311dac`) actualizada a `Listo para Despliegue`.
- **Verificación y SQA**:
  - **Build producción + SSR (`ng build --configuration production`)**: exit 0, **`3` rutas SSR prerenderizadas** (`auth/login/index.html` validado: logo OK, marca OK, SVG OK, 0 marca antigua), bundle inicial **`848.86 kB`** (+5.6 kB vs `843.26 kB` previo). Solo 2 hojas CSS superan `4 kB` (`groups-board.css` `4.74 kB`, `stage-pipeline-map.css` `4.33 kB`), ambas muy por debajo del error `8 kB`.
  - **Verificadores paralelos solo-lectura (`verify_implementation.py`) — Ronda 1**: **`overall_status: PASS`** (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, **`0` bloqueantes**).
  - **SQA (`run_sqa_pipeline.py`) — Ronda 1**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**):
    - `verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
    - `nest build`: exit 0 | `tsc -p tsconfig.app.json --noEmit`: exit 0.
    - Jest Backend: **`30/30` suites, `150/150` tests PASSED**.
    - Vitest Frontend: **`38/44` suites, `88/94` tests PASSED** (**100%** de suites nuevas y actualizadas de `SPEC-030` en verde, incl. fallbacks `relacion-cuenta-100010.pdf`; 6 fallos preexistentes en scaffolds CLI no tocados).
    - Seguridad: 0 `.env`, 0 secretos, 0 sinks XSS, 0 refs rotas a SVGs estáticos, 0 CSV/Excel en HTML, `lucide-angular` ausente de `package.json`.
- **Advertencias no bloqueantes registradas**:
  - `account-action-modal.html` aún conserva glifo textual `✕` y clases `.btn-*`/`.alert` (solo se unificó la marca).
  - Signals `successMessage`/`actionMessage` redundantes tras `ToastService` en `manage-accounts`, `account-details`, `manage-payments` y `manage-products`.
  - `account-details.html` presenta 2 `.ui-btn-primary` en la tarjeta resumen (`Generar cargo` y `Descargar Estado PDF`).
  - `player-self-profile.html` pestaña `tournaments`: `<table class="ui-table">` sin `.ui-table-scroll`.
  - `confirm()` sin guarda `typeof window !== 'undefined'` en handlers click de `finances/`.
  - `logo-tamanaco-sin-fuego.png` conservado en `public/images/logos/` (sin refs en `src/`, usado en backend PDF).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de GATE 3** antes de hacer `git push`, abrir PR hacia `dev` o avanzar a `SPEC-031`.

---

## 2026-12-26 — [DESIGN-030] Cierre Gate 1 y Diseño Técnico de Sistema de Diseño UI/UX, `<app-icon>` y Login (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 1 (Cierre Gate 1) y Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación previa a Gate 2; rama objetivo `feature/SPEC-030-ui-ux-design-system-icons-and-login`)
- **Spec / Diseño**:
  - `docs/specs/SPEC-030-ui-ux-design-system-icons-and-login/spec.md` (Gate 1 aprobado)
  - `docs/specs/SPEC-030-ui-ux-design-system-icons-and-login/design.md` (Pendiente Gate 2)
  - `docs/adr/0007-frontend-design-system-and-inline-lucide-icons.md` (`Propuesto`)
  - `docs/specs/SPEC-031-players-module-redesign-and-catalog-modals/spec.md` (Gate 1 aprobado; en espera de cierre de `SPEC-030`)
- **Cambios realizados**:
  - **Notion**: ficha `SPEC-030` (`44239948-fd44-81c5-b5e2-fd55ec311dac`) actualizada a `Pendiente Gate 2`.
  - **Git (`docs/`)**: redactados `ADR-0007` y `SPEC-030/design.md` con tokens globales (`4px`/`8px`, 3 radios), utilidades `.ui-*` para reducir los 14 CSS actualmente > `4 kB`, `<app-icon>` declarativo con `@switch` (41 iconos Lucide inline, 0 XSS, 0 dependencias npm, SSR-safe), componentes de 4 estados (`<app-skeleton>`, `<app-empty-state>`, `<app-error-state>`, `ToastService` + `<app-toast-container>`), rediseño split-card de `/login` y `auth-header` (`/images/logos/tamanaco-logo.png`), plan de unificación a **`Tamanaco Asociación Deportiva`** en 14 archivos, matriz de auditoría vista por vista y fallbacks `relacion-cuenta-*.pdf`.
  - **BD / Backend / Frontend**: sin cambios de código en esta fase (pre-Gate 2).
- **Verificación y SQA**: auditados tamaños reales de 36 hojas CSS (máx. actual `account-details.css` `7.37 kB`), `app.routes.ts` / `app.routes.server.ts`, y usos de `<svg>` / `Cargando...` / `empty` / `error-banner`.
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de GATE 2** para iniciar **Equipo 3 (Implementación + Verificadores) ↔ Equipo 4 (SQA)** sobre `SPEC-030`.

---

## 2026-12-26 — [SPEC-030 y SPEC-031] Análisis de Requisitos (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación previa a Gate 1; ramas objetivo `feature/SPEC-030-ui-ux-design-system-icons-and-login` y `feature/SPEC-031-players-module-redesign-and-catalog-modals`)
- **Spec / Diseño**:
  - `docs/specs/SPEC-030-ui-ux-design-system-icons-and-login/spec.md` (Notion: https://app.notion.com/p/44239948fd4481c5b5e2fd55ec311dac?pvs=204)
  - `docs/specs/SPEC-031-players-module-redesign-and-catalog-modals/spec.md` (Notion: https://app.notion.com/p/44239948fd4481c3998dc1dd34d7acd3?pvs=204)
- **Cambios realizados**:
  - **Notion**: creadas las fichas `SPEC-030` y `SPEC-031` en *Requisitos y Prototipos por Módulo* (`Módulo: Cuentas`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`). *(Propiedad `Spec en Git` omitida por quirk MCP en nombres con espacios; ruta exacta incluida en el cuerpo de cada página).*
  - **Git (`docs/specs/`)**: redactados ambos `spec.md` con alcance, RBAC, historias de usuario, reglas de negocio y 7 criterios de aceptación *Given/When/Then* cada uno.
  - **BD / Backend / Frontend**: sin cambios de código en esta fase (pre-Gate 1).
- **Decisiones tomadas** (confirmadas por el Product Owner):
  - **`<app-icon>`**: registro propio de SVGs estilo Lucide inline (0 dependencias npm, 100% SSR-safe, impacto mínimo en bundle de `843 kB`).
  - **RBAC modales inline (Club, Ranking, Categoría)**: solo **`ADMIN`** (`accounts:manage` para Club, `categories:create` para Ranking/Categoría); `sql/insert-rbac.sql` intacto (26 permisos, 39 tablas, 56 FKs); botones `+ Nuevo` ocultos para `STAFF`.
  - **Marca institucional**: unificación global a **`Tamanaco Asociación Deportiva`** en todo el frontend, alineada con `SPEC-029`.
  - **Secuencia de ejecución**: 2 ciclos independientes secuenciales (`SPEC-030` completo → `SPEC-031`).
- **Pendientes / Bloqueos**: **Esperando aprobación explícita de GATE 1** para iniciar **Equipo 2 — Diseño Técnico (`team-2-design`)** comenzando por `SPEC-030`.

---

## 2026-12-26 — [SPEC-029 Fix] Ajuste de Escala Tipográfica y Logo en PDF de Relación de Cuenta
- **Equipo / Fase**: Equipo 3 (Fix puntual) — Pendiente Gate 3
- **Rama / PR**: `fix/SPEC-029-pdf-typography-and-logo-scale` (creada desde `dev` `a4b93dd`)
- **Spec / Diseño**: `docs/specs/SPEC-029-account-statement-pdf-refinements/{spec,design}.md`
- **Cambios realizados**:
  - **`api-tamanaco/src/payments/utils/pdf-layout.util.ts`**: logo ampliado de `66×66 pt` a **`96×96 pt`** (`topY = 14`), título **`RELACIÓN DE CUENTA`** / reporte ampliado de `15 pt` a **`24 pt`**, `periodText` `10 pt` (`topY + 50`), `Emitido` `8.8 pt` (`topY + 66`), divisor en `dividerY = topY + 100`. Conservado el ajuste manual local en `PDF_FOOTER_TEXT` (`"Tamanaco Asociación Deportiva · Gestión Torneos de Tenis"`).
  - **`api-tamanaco/src/payments/services/statement-export.service.ts`**: tarjeta del titular ampliada de `46 pt` a **`58 pt`**, nombre del jugador ampliado de `11.5 pt` a **`19 pt`**, metadatos (`Cédula · Tel · Correo`) reubicados en `afterHeaderY + 36` (`8.5 pt`), `CUENTA NRO.` / `#<num>` centrados verticalmente (`13 pt`), y tarjeta KPI **`Saldo Final`** en **rojo (`PDF_COLORS.red`)** cuando `closingBalance < 0` (`Por pagar`) y en **azul (`PDF_COLORS.royal`)** cuando `closingBalance >= 0`.
  - **Tests**: alineadas las 3 aserciones de footer (`statement-export.service.spec.ts` y `finances-export.service.spec.ts`) al texto local `"Gestión Torneos de Tenis"` y añadido test de color RGB en la tarjeta KPI `Saldo Final`.
- **Verificación y SQA**: `nest build` exit 0 y Jest **`30/30` suites, `150/150` tests PASSED** (incl. PDF de 1 página).
- **Pendientes / Bloqueos**: **Esperando aprobación de Gate 3** para push, PR y merge hacia `dev`.

---

## 2026-12-26 — [SPEC-029] Implementación, Verificación Paralela y SQA en Verde (Relación de Cuenta PDF y Encabezado/Footer Unificado)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura) y Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-029-account-statement-pdf-refinements` (creada desde `dev` `77b6758`, mergeado `origin/dev` `20b845c`; **PR #12**: https://github.com/freddybit/tamanaco-tennis-management/pull/12; commits: `4450fc3`, `4387afb`, `e83ec10`)
- **Spec / Diseño**: `docs/specs/SPEC-029-account-statement-pdf-refinements/{spec,design}.md` (extiende `docs/adr/0006-pdf-only-institutional-reporting-architecture.md`)
- **Cambios realizados**:
  - **BD (`sql/`)**: sin cambios (se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**).
  - **Backend (`api-tamanaco/` — `4387afb`)**:
    - `finance.interfaces.ts`: campos opcionales `phone?: string | null` y `email?: string | null` en `PlayerBriefDto`.
    - `account.repository.ts`: relaciones `phones: true` y `emails: true` en `findDetailById` y `findDetailByPlayerKey`.
    - `finance-mapper.util.ts`: helpers `formatPrimaryPhone` / `resolvePrimaryEmail` ordenados por PK y expuestos en `mapPlayerBrief`.
    - `pdf-layout.util.ts`: `drawLeagueHeader` invertido (título/período/emisión a la izquierda, logo oficial `66×66 pt` arriba a la derecha, sin texto institucional `"Liga de Tenis Tamanaco"` ni `"Gestión de Torneos de Tenis Amateur"`), `drawLeagueFooters` unificado (`"Tamanaco Asociación Deportiva · Gestión de Torneos de Tenis · Página X de Y"`), y helpers `formatUsdtPlain`, `formatUsdtCard`, `formatOriginalCurrencyNoDollar`.
    - `statement-export.service.ts`: título **`RELACIÓN DE CUENTA`** y filename `relacion-cuenta-<accountNumber>-<YYYY-MM-DD>.pdf`; tarjeta del titular con **teléfono y correo** (sin clubes ni datos internos); 4 KPIs en **`USDT`** sin `$` (Cargos rojo, Pagos verde, Saldo Final azul); orden **`Movimientos Cronológicos`** → **`Asignaciones`** → **`Pagos aplicados`**; eliminación de `#paymentKey` (solo `Método`) y columna `Referencia`; cero `$` en celdas con `(USDT)` en cabeceras (`Bs.`/`€` conservados en `VES`/`EUR`).
    - Tests actualizados: `statement-export.service.spec.ts` (incl. `TextDecoder('windows-1252')` para decodificar `€` en streams PDFKit + unit test de `mapPlayerBrief`), `finances-export.service.spec.ts` y aserción de filename en `payments-anti-idor.integration.spec.ts`.
  - **Frontend (`front-tamanaco/`)**: sin cambios.
  - **Notion**: ficha `SPEC-029` (`https://app.notion.com/p/44239948fd44811d9a18ee0cbc97cf0b?pvs=204`) actualizada a `Listo para Despliegue`.
- **Verificación y SQA**:
  - **Verificadores paralelos solo-lectura (`verify_implementation.py`) — Ronda 1**: **`overall_status: PASS`** (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, **`0` bloqueantes**).
  - **SQA (`run_sqa_pipeline.py`) sobre `4387afb`**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**):
    - `verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
    - `nest build`: exit 0 | `tsc -p tsconfig.app.json --noEmit`: exit 0.
    - Jest Backend: **`29/29` suites, `139/139` tests PASSED** (incl. Escenarios 1–6 en `statement-export.service.spec.ts` / `finances-export.service.spec.ts` y Escenario 7 anti-IDOR/RBAC en `payments-anti-idor.integration.spec.ts`).
    - Seguridad: 0 `.env`, 0 secretos, 0 SQL sin parametrizar, 0 sinks XSS, anti-IDOR y RBAC intactos.
- **Pendientes / Bloqueos**:
  - **Docker Desktop apagado** (`localhost:5433` cerrado, `DATABASE_URL_TEST` sin definir): `test/payments.e2e-spec.ts` no corrió contra PostgreSQL vivo (Escenario 7 validado vía `payments-anti-idor.integration.spec.ts`).
  - Advertencias menores no bloqueantes registradas en `PROJECT_CONTEXT.md` (fallbacks `estado-cuenta-*.pdf` en frontend cuando falta `Content-Disposition`, `phone`/`email` pendientes en `PlayerBrief` frontend, `sanitizeDollarInConcept` en `ch.description`, mensaje `MAX_EXPORT_ROWS` y propiedad `color` sin usar en `describeBalance`, `relationLoadStrategy: 'query'` a futuro).
  - **Gate 3 aprobado (2026-12-26)**: **PR #12** abierto hacia `dev`: https://github.com/freddybit/tamanaco-tennis-management/pull/12. Pendiente merge tras sincronizar con `origin/dev` (PR #11 `SPEC-028`).

---

## 2026-12-26 — [SPEC-029] Análisis de Requisitos y Diseño Técnico (Gate 1 y Gate 2 Aprobados)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`) y Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `feature/SPEC-029-account-statement-pdf-refinements` (creada desde `dev` `77b6758`)
- **Spec / Diseño**: `docs/specs/SPEC-029-account-statement-pdf-refinements/{spec,design}.md` (extiende `docs/adr/0006-pdf-only-institutional-reporting-architecture.md`; sin nuevo ADR)
- **Cambios realizados**:
  - **Notion**: ficha `SPEC-029` (`https://app.notion.com/p/44239948fd44811d9a18ee0cbc97cf0b?pvs=204`) en *Requisitos y Prototipos por Módulo* (`Módulo: Pagos`, `Prioridad: Alta`, `Estado: En Desarrollo y SQA`).
  - **Git (`docs/specs/`)**: creados `spec.md` (`RN-1..RN-12`, 7 criterios *Given/When/Then*) y `design.md` (arquitectura Mermaid, geometría exacta `532pt` de tablas, helpers de formato sin `$`, cambios en `AccountRepository`/`mapPlayerBrief`/`pdf-layout.util.ts`/`StatementExportService` y estrategia de pruebas).
- **Decisiones tomadas** (confirmadas por el Product Owner):
  - **Encabezado y footer unificados** en los 3 PDFs financieros (sin `"Liga de Tenis Tamanaco"` ni `"Gestión de Torneos de Tenis Amateur"`, título/período/emisión a la izquierda, logo oficial `66×66 pt` arriba a la derecha, footer `"Tamanaco Asociación Deportiva · Gestión de Torneos de Tenis · Página X de Y"`).
  - **KPIs de Relación de Cuenta** en **`USDT`** sin `$` (Cargos en rojo, Pagos en verde, Saldo Final en azul).
  - **Tablas de Relación de Cuenta**: orden `Movimientos Cronológicos` → `Asignaciones` → `Pagos aplicados`, sin `$` (incluyendo `Recibido` en `USD` y `Aplicación / Destino` en `USDT`; conserva `Bs.`/`€`), cabeceras con `(USDT)`, sin `#paymentKey` (solo `Método`) y sin columna `Referencia`.
  - **Tarjeta del jugador**: teléfono y correo en lugar de clubes; sin cambios en BD (39 tablas, 56 FKs, 26 permisos RBAC) ni en Frontend.
- **Verificación y SQA**: contratos contrastados contra `finance.interfaces.ts`, `account.repository.ts`, `finance-mapper.util.ts`, `pdf-layout.util.ts`, `statement-export.service.ts` y `finances-export.service.ts`.
- **Pendientes / Bloqueos**: Gate 1 y Gate 2 aprobados (2026-12-26); avanzando a Equipo 3 (Implementación + Verificadores) y Equipo 4 (SQA).

---

## 2026-12-26 — [SPEC-028] Implementación, Verificación Paralela y SQA en Verde (Gestor de Cuentas de Administradores, Staff y Activación de Jugadores)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura) y Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-028-accounts-and-staff-manager` (creada desde `dev` `77b6758`; **PR #11**: https://github.com/freddybit/tamanaco-tennis-management/pull/11; commits trazables: `0b3f65f`, `12a7923`, `874ff86`, `50e67ff`)
- **Spec / Diseño**: `docs/specs/SPEC-028-accounts-and-staff-manager/{spec,design}.md` (extiende `docs/adr/0001-rbac-jwt-architecture.md`)
- **Cambios realizados**:
  - **BD (`sql/`)**: sin cambios DDL ni semillas (se mantienen **39 tablas, 56 FKs y 26 permisos RBAC** en `sql/insert-rbac.sql`).
  - **Backend (`api-tamanaco/` — `12a7923`)**:
    - Nuevas interfaces en `auth.interfaces.ts` (`UnlinkedPlayerDto`, `ResetPasswordResponseDto`, `DeleteAccountResponseDto`).
    - Nuevos DTOs `class-validator`: `UpdateProfileEmailDto` (`@IsEmail()`, `@MaxLength(255)`) y `ResetProfilePasswordDto` (`@IsString()`, `@MinLength(8)`, `@MaxLength(72)`).
    - `AuthRepository`: inyectado `@InjectRepository(Player)` y añadido `findUnlinkedPlayers()`.
    - `AccountsService`: endurecido `createProfile`/`updateProfileRoles` (rechaza `400 Bad Request` rol `PLAYER` en cuenta sin `playerKey`); añadidos `listUnlinkedPlayers()`, `updateProfileEmail()` (normalización, no-op, re-apunte seguro de correo propio del jugador, `409 Conflict`), `resetProfilePassword()` (hash `bcryptjs`, nunca expone hash) y `deleteProfile()` (anti-lockout último `ADMIN`, preserva al `Player` y sus datos si está vinculado, elimina `Email` huérfano si `Player_profileKey IS NULL`).
    - `AccountsController`: 8 endpoints bajo `@Controller('accounts')` protegidos con `accounts:read` / `accounts:manage` + `ParseIntPipe`.
    - Pruebas: ampliados `accounts.service.spec.ts` y `test/auth-rbac.e2e-spec.ts`; creada suite de integración HTTP `accounts-rbac.integration.spec.ts` validando `401` sin token, `403` para `STAFF` y `PLAYER`, `200`/`201` para `ADMIN` y `400` DTOs/`forbidNonWhitelisted` en los **8 endpoints**.
  - **Frontend (`front-tamanaco/` — `874ff86`)**:
    - Nuevo modelo `src/app/shared/models/account.model.ts` y método `AuthService.refreshSession()`.
    - Feature modular `src/app/features/accounts/`: `AccountsService` (8 métodos HTTP), `AccountActionModal` (6 modos in-place con `ReactiveFormsModule`, Signals, protección visual último `ADMIN`, confirmación reforzada en auto-modificación/auto-eliminación, CSS `3.71 kB` crudo) y `ManageAccounts` (5 KPIs, panel desplegable de matriz de roles, 2 pestañas **Cuentas activas** y **Jugadores sin acceso**, filtros combinados, indicador `(Tú)`, identidad **`Liga de Tenis Tamanaco`**, manejo de `refreshSession()`/`logout()` ante auto-modificación, CSS `5.34 kB` compilado).
    - Ruta `/backoffice/accounts` (`RenderMode.Client`, `permissionGuard('accounts:read')`) en `app.routes.ts`.
    - `BackofficeSidebar`: enlace `Cuentas` → `Gestor de cuentas` estrictamente oculto sin `accounts:read` (`STAFF`).
    - Vitest: nuevos `accounts.service.spec.ts`, `manage-accounts.spec.ts` y ampliación de `backoffice-sidebar.spec.ts`.
  - **Notion**: ficha `SPEC-028` (`44239948fd4481c38142c374619175d1`) movida a `Listo para Despliegue`.
- **Verificación y SQA**:
  - **Verificadores paralelos solo-lectura (`verify_implementation.py`) — Ronda 1**: **`overall_status: PASS`** (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, **`0` bloqueantes**).
  - **SQA (`run_sqa_pipeline.py`) sobre `874ff86`**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, **`0` defectos**):
    - `verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
    - `nest build`: exit 0 | `tsc -p tsconfig.app.json --noEmit`: exit 0 | `ng build --configuration production`: exit 0 (3 rutas prerenderizadas; bundle inicial `843.26 kB`; `manage-accounts.css` `5.34 kB`, `account-action-modal.css` `< 4 kB` — todos `< 8 kB`).
    - Jest Backend: **`30/30` suites, `148/148` tests PASSED**.
    - Vitest Frontend (`accounts/` + `backoffice-sidebar`): **`3/3` suites, `9/9` tests PASSED**.
    - Seguridad: 0 `.env`, 0 secretos, 0 SQL sin parametrizar, 0 sinks XSS, 8/8 endpoints `/accounts/**` protegidos por RBAC + `ParseIntPipe` + `ValidationPipe`.
- **Pendientes / Bloqueos**:
  - **Docker Desktop apagado** (`localhost:5433` cerrado, `DATABASE_URL_TEST` sin definir): `test/auth-rbac.e2e-spec.ts` no corrió contra PostgreSQL vivo en esta máquina (matriz HTTP RBAC validada vía Jest en `accounts-rbac.integration.spec.ts`).
  - Advertencias menores no bloqueantes registradas en `PROJECT_CONTEXT.md` (TOCTOU teórico entre últimos 2 `ADMIN`, `result.affected`, `@MaxLength(255)` en `CreateProfileDto.email`, `refreshSession` ante 5xx, Prettier en `src/auth/**`, pipe `date` sin `'UTC'`, agrupar matriz de permisos por `perm.module`).
  - **Gate 3 ejecutado (2026-12-26)**: **PR #11** abierto hacia `dev` (sin auto-merge): https://github.com/freddybit/tamanaco-tennis-management/pull/11. Pendiente revisión y merge del usuario hacia `dev`.

---

## 2026-12-26 — [DESIGN-028] Cierre Gate 1 y Diseño Técnico del Gestor de Cuentas y Staff (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 1 (Cierre Gate 1) y Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación de diseño antes de Gate 2; rama objetivo `feature/SPEC-028-accounts-and-staff-manager`)
- **Spec / Diseño**: `docs/specs/SPEC-028-accounts-and-staff-manager/{spec,design}.md` (extiende `docs/adr/0001-rbac-jwt-architecture.md`; sin nuevo ADR)
- **Cambios realizados**:
  - **Gate 1 (`SPEC-028/spec.md`)**: marcado como aprobado por el usuario (2026-12-26).
  - **Diseño (`SPEC-028/design.md`)**: arquitectura RBAC en doble barrera (UI + API con re-hidratación inmediata vía `JwtAuthGuard`), diagrama Mermaid de secuencia, confirmación de **0 cambios DDL** (39 tablas, 56 FKs, 26 permisos), contratos de los **8 endpoints** en `@Controller('accounts')` (incl. `GET /accounts/unlinked-players`, `PATCH /accounts/profiles/:profileKey/email`, `PATCH /accounts/profiles/:profileKey/password`, `DELETE /accounts/profiles/:profileKey` y endurecimiento contra rol `PLAYER` sin `playerKey`), DTOs `class-validator`, método `refreshSession()` en `AuthService` frontend, feature modular `front-tamanaco/src/app/features/accounts/` (`ManageAccounts` + `AccountActionModal` con 6 modos, presupuesto CSS `< 4 kB` / `< 8 kB`, branding `Liga de Tenis Tamanaco`) y matriz de pruebas mapeada a los 8 escenarios *Given/When/Then*.
  - **Notion**: ficha `SPEC-028` (`44239948fd4481c38142c374619175d1`) actualizada a `Pendiente Gate 2`.
- **Decisiones tomadas**: no crear nuevo ADR (extiende `ADR-0001`) y no modificar `sql/`, `api-tamanaco/` ni `front-tamanaco/` hasta recibir aprobación humana explícita de **Gate 2**.
- **Verificación y SQA**: contratos contrastados contra `auth.module.ts`, `jwt-auth.guard.ts`, `permissions.guard.ts`, `accounts.controller.ts`, `accounts.service.ts`, `auth.repository.ts`, `accounts.service.spec.ts`, `payments-anti-idor.integration.spec.ts`, `auth.service.ts` (front), `auth.interceptor.ts`, `backoffice-sidebar.html`, `app.routes.ts`, `app.routes.server.ts`, `angular.json` y `manage-finances`.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** para crear rama `feature/SPEC-028-accounts-and-staff-manager` e iniciar Equipo 3 (Implementación + Verificadores paralelos) ↔ Equipo 4 (SQA).

---

## 2026-12-26 — [SPEC-028] Análisis de Requisitos: Gestor de Cuentas de Administradores, Staff y Activación de Jugadores (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de spec antes de Gate 1; rama objetivo `feature/SPEC-028-accounts-and-staff-manager`)
- **Spec / Diseño**: `docs/specs/SPEC-028-accounts-and-staff-manager/spec.md`
- **Cambios realizados**:
  - **Notion**: creada ficha `SPEC-028` (`https://app.notion.com/p/44239948fd4481c38142c374619175d1?pvs=204`) en *Requisitos y Prototipos por Módulo* (`Módulo: Cuentas`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`) y vinculada en *Prototipo Cuentas* (`TMN-1`, sección 6).
  - **Git (`docs/specs/`)**: redactado contrato espejo `spec.md` con reglas `RN-1..RN-9`, matriz RBAC y 8 escenarios *Given/When/Then*.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - **Activación de jugadores (`PLAYER`)**: sí incluir pestaña/acción aparte (**Jugadores sin acceso**) para activar cuentas de jugadores existentes sin `Profile` (`GET /accounts/unlinked-players` + `POST /accounts/profiles`).
  - **Mantenimiento de cuentas (0 cambios DDL)**: incluir reseteo de contraseña (`PATCH /accounts/profiles/:profileKey/password`), edición de correo (`PATCH /accounts/profiles/:profileKey/email`) y eliminación física de cuenta (`DELETE /accounts/profiles/:profileKey`), preservando al `Player` si está vinculado y limpiando el `Email` huérfano (`Player_profileKey IS NULL`) en cuentas Admin/Staff sin jugador.
  - **Protección anti-lockout**: bloquear (`400 Bad Request`) la remoción de `ADMIN` y la eliminación de cuenta solo cuando sea el último `ADMIN` activo (`adminCount <= 1`); si existen ≥ 2 `ADMIN` y el usuario se auto-edita/elimina, la UI muestra advertencia reforzada y refresca/cierra sesión o redirige fuera de `/backoffice/accounts`.
  - **Nombre visible (`displayName`)**: mantener la derivación actual sin alterar la tabla `Profile` (0 cambios DDL).
  - **Aislamiento RBAC y branding**: reutilizar exclusivamente `accounts:read` y `accounts:manage` (solo `ADMIN`, 26 permisos en `sql/insert-rbac.sql`), bloquear `PLAYER` en cuentas sin `playerKey`, ocultar sección en `BackofficeSidebar` para `STAFF`, proteger `/backoffice/accounts` con `permissionGuard`, y usar identidad **`Liga de Tenis Tamanaco`**.
- **Verificación y SQA**: ficha creada en Notion, `TMN-1` actualizado y contrato `spec.md` sincronizado bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** antes de pasar a Equipo 2 (`team-2-design`). Sin cambios en `sql/`, `api-tamanaco/` ni `front-tamanaco/`.

---

## 2026-12-26 — [SPEC-027] Implementación, Verificación Paralela y SQA en Verde (Reportes Exclusivamente en PDF — Liga de Tenis Tamanaco)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura) y Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-027-pdf-only-league-reports-and-statement-redesign` (creada desde `dev` `41ad31b`; **PR #10**: https://github.com/freddybit/tamanaco-tennis-management/pull/10; commits trazables: `6807e32`, `5827405`, `e31a364`, `df13e37`, `a6d6225`, `5b87950`)
- **Spec / Diseño**: `docs/specs/SPEC-027-pdf-only-league-reports-and-statement-redesign/{spec,design}.md`, `docs/adr/0006-pdf-only-institutional-reporting-architecture.md`
- **Cambios realizados**:
  - **BD (`sql/`)**: sin cambios (39 tablas, 56 FKs, 26 permisos RBAC).
  - **Backend (`api-tamanaco/` — `e31a364`, `a6d6225`)**:
    - Copiado logo oficial circular sin flama a `src/assets/logos/logo-tamanaco-sin-fuego.png` y configurado `"assets": ["assets/**/*"]` en `nest-cli.json` (verificado en `dist/`).
    - Desinstalado `exceljs` (-151 paquetes) y eliminados `csv.util.ts` y `csv.util.spec.ts`.
    - DTOs `charges-query.dto.ts`, `payments-query.dto.ts`, `statement-query.dto.ts` restringidos a `@IsOptional() @IsIn(['pdf'])` (`400 Bad Request` para `csv`/`xlsx`); `SelfAccountQueryDto` y anti-IDOR intactos.
    - Nuevo motor editorial `src/payments/utils/pdf-layout.util.ts` (`drawLeagueHeader` con logo `52×52 pt` y `LIGA DE TENIS TAMANACO`, `drawKpiRow`, `drawPdfTable` con cabeceras repetibles/zebra/totales/altura dinámica, y `drawLeagueFooters` fijando `margins.bottom = 0` + `lineBreak: false` para evitar páginas extra en blanco).
    - Rediseñados `StatementExportService` (Portrait, tarjeta titular sin estado/morosidad/`Club Tamanaco`, 4 KPIs limpios y 3 tablas reales: Cargos, Pagos multi-divisa `SPEC-026` y Movimientos) y `FinancesExportService` (Landscape: Reporte de Cargos y Reporte de Pagos + `Detalle de Imputaciones`).
    - Pruebas Jest actualizadas (`statement-export.service.spec.ts` y `finances-export.service.spec.ts` con extractor `zlib` y conteo exacto `/Type /Page`, `payments-anti-idor.integration.spec.ts` y `test/payments.e2e-spec.ts`).
  - **Frontend (`front-tamanaco/` — `df13e37`, `a6d6225`)**:
    - Nuevo helper `period-presets.util.ts` (*Mes actual*, *Últimos 30 días*, *Año actual*, *Histórico completo*) + `period-presets.util.spec.ts`.
    - `FinancesService`: 4 exportaciones fijadas a `format=pdf`.
    - `AccountDetails`: barra de selección de período + atajos (`aria-pressed`) y botón único **Descargar Estado PDF**; receptor por defecto `Liga de Tenis Tamanaco`.
    - `PlayerSelfProfile`: atajos de período, solo **Descargar PDF** (sin CSV) y textos `Liga de Tenis Tamanaco`.
    - `ManageCharges` y `ManagePayments`: botón único **Exportar PDF** (sin CSV/Excel) y receptor por defecto `Liga de Tenis Tamanaco`. `ManageFinances`: subtítulo actualizado a `Liga de Tenis Tamanaco`.
    - Vitest actualizado en `finances.service.spec.ts`, `account-details.spec.ts`, `player-self-profile.spec.ts`, `manage-charges.spec.ts` y `manage-payments.spec.ts`.
  - **Notion**: ficha `SPEC-027` (`44239948fd448132bb23f06a185b3ba1`) movida a `Listo para Despliegue`.
- **Verificación y SQA**:
  - **Verificadores paralelos solo-lectura (`verify_implementation.py`)**: Ronda 1 detectó un bug crítico real (`DB: PASS`, `Frontend: PASS`, `Backend: FAIL` porque `drawLeagueFooters` agregaba una página extra en blanco por cada página al no desactivar `margins.bottom`/`lineBreak`) → corregido en `a6d6225` con aserciones de `/Type /Page` → **Ronda 2: `overall_status: PASS` (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, `0` bloqueantes)**.
  - **SQA (`run_sqa_pipeline.py`) sobre `a6d6225`**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, `0` defectos):
    - `verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
    - `nest build`: exit 0 (`dist/assets/logos/logo-tamanaco-sin-fuego.png` presente) | `tsc --noEmit`: exit 0 | `ng build --configuration production`: exit 0 (3 rutas prerenderizadas; bundle inicial `793.63 kB`; `account-details.css` `6.16 kB`, `player-self-profile.css` `5.44 kB`).
    - Jest Backend: **`29/29` suites, `138/138` tests PASSED**.
    - Vitest Frontend (`finances/`): **`13/13` suites, `31/31` tests PASSED**.
    - Seguridad: 0 `.env`, 0 secretos, 0 SQL inseguro, 0 sinks XSS, 0 referencias restantes a `exceljs`/`csv.util`.
- **Pendientes / Bloqueos**:
  - **Docker Desktop apagado** (`localhost:5433` cerrado, `DATABASE_URL_TEST` sin definir): `test/payments.e2e-spec.ts` no corrió contra PostgreSQL vivo localmente.
  - **Gate 3 aprobado y mergeado (2026-12-26)**: **PR #10** (https://github.com/freddybit/tamanaco-tennis-management/pull/10) abierto y mergeado hacia `dev`.

---

## 2026-12-26 — [DESIGN-027] Cierre Gate 1 y Diseño Técnico + ADR-0006 de Reportes Solo PDF Liga de Tenis Tamanaco (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 1 (Cierre Gate 1) y Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `feature/SPEC-027-pdf-only-league-reports-and-statement-redesign` (desde `dev` `41ad31b`)
- **Spec / Diseño**: `docs/specs/SPEC-027-pdf-only-league-reports-and-statement-redesign/{spec,design}.md`, `docs/adr/0006-pdf-only-institutional-reporting-architecture.md`
- **Cambios realizados**:
  - **Gate 1 (`SPEC-027/spec.md`)**: marcado como aprobado por el usuario (2026-12-26).
  - **ADR-0006**: documentada la arquitectura exclusivamente en PDF (`pdfkit@0.17.2` + `pdf-layout.util.ts`), eliminación de `exceljs` y `csv.util.ts`, embebido de `logo-tamanaco-sin-fuego.png` vía `nest-cli.json` (`assets`), separación de privacidad en el PDF del jugador y verificación automatizada descomprimiendo streams PDF con `zlib.inflateSync`.
  - **Diseño (`SPEC-027/design.md`)**: contratos solo-PDF en los 4 endpoints (`format=csv`/`xlsx` → `400 Bad Request`, sin cambios BD: 39 tablas/56 FKs/26 permisos), diseño tabular editorial para Estado de Cuenta (4 KPIs limpios + 3 tablas reales), Reporte de Cargos PDF y Reporte de Pagos PDF (Landscape), helper `period-presets.util.ts`, selector de período con atajos en `AccountDetails` y `PlayerSelfProfile`, branding `Liga de Tenis Tamanaco` y estrategia de pruebas mapeada a los 7 escenarios *Given/When/Then*.
  - **Notion**: ficha `SPEC-027` (`44239948fd448132bb23f06a185b3ba1`) actualizada a `Pendiente Gate 2`.
- **Decisiones tomadas**: no modificar `sql/`, `api-tamanaco/` ni `front-tamanaco/` hasta recibir aprobación explícita de **Gate 2**.
- **Verificación y SQA**: contratos contrastados contra `nest-cli.json`, `package.json`, `charges-query.dto.ts`, `payments-query.dto.ts`, `statement-query.dto.ts`, controladores, `finances.service.ts`, `manage-charges`, `manage-payments`, `account-details` y `player-self-profile`.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** para iniciar Equipo 3 (Implementación + Verificadores) ↔ Equipo 4 (SQA).

---

## 2026-12-26 — [SPEC-027] Análisis de Requisitos: Reportes Exclusivamente en PDF y Rediseño Institucional Liga de Tenis Tamanaco (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `feature/SPEC-027-pdf-only-league-reports-and-statement-redesign` (creada desde `dev` `41ad31b`)
- **Spec / Diseño**: `docs/specs/SPEC-027-pdf-only-league-reports-and-statement-redesign/spec.md`
- **Cambios realizados**:
  - **Notion**: creada ficha `SPEC-027` (`https://app.notion.com/p/44239948fd448132bb23f06a185b3ba1?pvs=204`) en *Requisitos y Prototipos por Módulo* (`Módulo: Pagos`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`).
  - **Git (`docs/specs/`)**: redactado contrato espejo `spec.md` con reglas `RN-1..RN-8` y 7 escenarios *Given/When/Then*.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - **Solo formato PDF**: eliminar Excel (`.xlsx`) y CSV (`.csv`) en endpoints, dependencias (`exceljs`, `csv.util.ts`) y botones del frontend; Historial de Cargos e Historial de Pagos también exportan en PDF.
  - **Branding y logo oficial**: **`Liga de Tenis Tamanaco`** (no `Club Tamanaco`) con sello circular sin flama (`logo-tamanaco-sin-fuego.png`) en los 3 PDFs y actualización de textos en pantallas de Finanzas/Perfil (incluyendo receptor por defecto en pagos).
  - **Estado de cuenta limpio y seleccionable por período**: selector `Desde`/`Hasta` + atajos rápidos en `AccountDetails` y `PlayerSelfProfile`; ocultar del PDF datos internos (`Activa/Suspendida/Cerrada`, `Al día/Moroso`, `Límite de Crédito`, `Crédito Disponible`); resumen limpio de 4 indicadores (`Saldo Anterior`, `Cargos del Período`, `Pagos del Período`, `Saldo Final` con etiqueta humana); y tablas reales con cabeceras repetibles y totales para Cargos, Pagos (multi-divisa `SPEC-026`) y Movimientos.
- **Verificación y SQA**: ficha creada en Notion y contrato `spec.md` sincronizado bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** antes de pasar a Equipo 2 (`team-2-design`). Sin cambios en `sql/`, `api-tamanaco/` ni `front-tamanaco/`.

---

## 2026-12-26 — [SPEC-026] Implementación, Verificación Paralela y SQA en Verde (Registro Multi-divisa de Pagos con Conversión a USD)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura) y Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-026-multicurrency-payment-conversion` (creada desde `dev` `6b69a7d`; **PR #9**: https://github.com/freddybit/tamanaco-tennis-management/pull/9; commits trazables: `e293c88`, `fa1d47a`, `10f7f51`, `c98c7ce`, `fb05b47`, `f3732c5`)
- **Spec / Diseño**: `docs/specs/SPEC-026-multicurrency-payment-entry-and-usd-conversion/{spec,design}.md`, `docs/adr/0005-multicurrency-payment-conversion-and-additive-migration.md`
- **Cambios realizados**:
  - **BD (`sql/` & `.agents/scripts/` — `fa1d47a`)**: `sql/create.sql` (`Payment.originalAmount NUMERIC(12,2) NOT NULL`, `Payment.bolivarExchange` ampliada a `NUMERIC(12,4) NOT NULL`), nuevos `sql/apply-multicurrency-payments-update.sql` y `.agents/scripts/apply-multicurrency-payments-db.js` (migración aditiva e idempotente sin `drop.sql` con backfill `WHERE originalamount IS NULL`). Se mantienen 39 tablas, 56 FKs y 26 permisos.
  - **Backend (`api-tamanaco/` — `10f7f51`, `fb05b47`)**: `payment.entity.ts` 1:1 con DDL; `money.util.ts` (`toRateUnits`, `fromRateUnits`, `roundRate`, `roundHalfUpDiv`, `convertPaymentToUsd` con aritmética exacta `BigInt`: `USD` tasa fija `1`, `VES` dividiendo `originalAmount / rate`, `EUR` multiplicando `originalAmount * rate`, rango `>= $0.01` y `<= $99,999,999.99`); `CreatePaymentDto`/`UpdatePaymentDto` (`originalAmount` reemplaza `paymentAmount` vía `forbidNonWhitelisted`, `bolivarExchange` opcional hasta 4 dec.); `PaymentsService` (`create` autoritativo, `update` normalizando `badge`, `400` al cambiar a `VES`/`EUR` sin tasa, auto-fijación `1` al pasar a `USD`, reversión y re-imputación atómica); `finance-mapper.util.ts` (`originalAmount`, `roundRate`, `vesEquivalent` exacto); `finances-accounts.service.ts` (descripciones de movimientos enriquecidas); `csv.util.ts` (`decimals?: number` configurable); `finances-export.service.ts` (CSV/XLSX con `Monto Recibido`, `Divisa`, `Tasa` a 4 dec. y `Monto Contable (USD)`); `statement-export.service.ts` (PDF/CSV con monto original, tasa 4 dec. y abonado USD); pruebas actualizadas en `money.util.spec.ts`, `payments.service.spec.ts`, `finances-export.service.spec.ts`, `finances-accounts.service.spec.ts`, `statement-export.service.spec.ts` y `test/payments.e2e-spec.ts`.
  - **Frontend (`front-tamanaco/` — `c98c7ce`, `fb05b47`)**: `finance.model.ts`, nueva utilidad `currency-conversion.util.ts` (`previewUsdConversion` con `BigInt` espejo del backend, formateadores y etiquetas dinámicas), evolución de `AccountDetails`, `ManagePayments` y `PlayerSelfProfile` (selector divisa primero, tasa bloqueada en `1` para `USD` y editable hasta 4 dec. en `VES`/`EUR`, preservación de tasa `1.0000` al editar `EUR`, vista previa USD en vivo, alerta `< $0.01 USD`, imputación manual validada contra el USD convertido, y tablas con `Monto Recibido` + `Tasa` + `Monto Contable (USD)`); nuevos tests Vitest `currency-conversion.util.spec.ts` y `account-details.spec.ts`, más actualización de `finances.service.spec.ts`, `manage-payments.spec.ts` y `player-self-profile.spec.ts`.
  - **Notion**: ficha `SPEC-026` (`TMN-31`) movida a `Listo para Despliegue`.
- **Verificación y SQA**:
  - **Verificadores paralelos solo-lectura (`verify_implementation.py`)**: Ronda 1 detectó 2 bloqueantes reales (`DB: PASS`, `Backend: FAIL` por tasas redondeadas a 2 dec. en `csv.util.ts`, `Frontend: FAIL` por `isConvertedAmountTooLow` aplicado a `accountSettingsForm` y `chargeForm` en `account-details.html`) → corregidos en `fb05b47` → **Ronda 2: `overall_status: PASS` (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, `0` bloqueantes)**.
  - **SQA (`run_sqa_pipeline.py`) sobre `fb05b47`**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, `0` defectos):
    - `verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
    - `nest build`: exit 0 | `tsc -p tsconfig.app.json --noEmit`: exit 0 | `ng build --configuration production`: exit 0 (3 rutas prerenderizadas; bundle inicial `792.10 kB`; `account-details.css` `6.16 kB`, `player-self-profile.css` `5.44 kB` — todos `< 8 kB`).
    - Jest Backend: **`30/30` suites, `143/143` tests PASSED**.
    - Vitest Frontend (`finances/`): **`12/12` suites, `28/28` tests PASSED**.
    - Seguridad: 0 `.env`, 0 secretos, SQL parametrizado, DTOs cerrados anti-IDOR, anti-CSV-injection, 0 sinks XSS.
- **Pendientes / Bloqueos**:
  - **Docker Desktop apagado** (`localhost:5433` cerrado, `DATABASE_URL_TEST` sin definir): `test/payments.e2e-spec.ts` y la doble corrida de `apply-multicurrency-payments-db.js --target=test` no pudieron ejecutarse contra PostgreSQL vivo en esta máquina.
  - **Gate 3 ejecutado (2026-12-26)**:
    - **Neon dev migrado e idempotente (x2)**: `MULTICURRENCY_PAYMENTS_UPDATE_OK: { total_payments: 3, null_original_amounts: 0 }` (`payment.originalamount: numeric(12,2) nullable=NO`, `payment.bolivarexchange: numeric(12,4) nullable=NO`, `payment.paymentamount: numeric(10,2) nullable=NO`).
    - **PR #9 abierto hacia `dev`** (sin auto-merge): https://github.com/freddybit/tamanaco-tennis-management/pull/9. Pendiente revisión y merge del usuario hacia `dev`.

---

## 2026-12-26 — [DESIGN-026] Merge PR #8, Cierre Gate 1 y Diseño Técnico + ADR-0005 de Pagos Multi-divisa (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 1 (Cierre Gate 1) y Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `feature/SPEC-026-multicurrency-payment-conversion` (creada desde `dev` `6b69a7d`, tras merge de **PR #8** `SPEC-023..025`)
- **Spec / Diseño**: `docs/specs/SPEC-026-multicurrency-payment-entry-and-usd-conversion/{spec,design}.md`, `docs/adr/0005-multicurrency-payment-conversion-and-additive-migration.md`
- **Cambios realizados**:
  - **Git / PR #8**: mergeado PR #8 (`SPEC-023..025`) hacia `dev` (`6b69a7d`), sincronizado `dev` local y creada rama `feature/SPEC-026-multicurrency-payment-conversion`.
  - **Gate 1 (`SPEC-026/spec.md`)**: aprobado con las 3 precisiones de contrato (`originalAmount` reemplaza `paymentAmount` en body vía `forbidNonWhitelisted`, tasa `1` fija/opcional en `USD` y `400` al cambiar `badge` a `VES`/`EUR` sin tasa en `PATCH`, `vesEquivalent` exacto desde `originalAmount` y evolución de columnas en CSV/Excel/PDF).
  - **ADR-0005**: documentada la decisión de persistir `originalAmount NUMERIC(12,2) NOT NULL`, ampliar `bolivarExchange` a `NUMERIC(12,4) NOT NULL`, ejecutar conversión autoritativa en servidor con aritmética exacta `BigInt` (`roundHalfUpDiv`), mantener el libro mayor en `USD` y aplicar migración aditiva e idempotente sin `drop.sql`.
  - **Diseño (`SPEC-026/design.md`)**: plan de migración `sql/apply-multicurrency-payments-update.sql` + `.agents/scripts/apply-multicurrency-payments-db.js` para Neon dev, entidad TypeORM, `roundRate`/`convertPaymentToUsd` en `money.util.ts`, DTOs, reglas de `PaymentsService`, actualización de exportaciones (`SPEC-023`) y estado de cuenta (`SPEC-024`), utilidad/formularios/previews en `AccountDetails`/`ManagePayments`/`PlayerSelfProfile` (presupuesto `account-details.css < 7.8 kB`) y matriz de pruebas mapeada a los 7 escenarios *Given/When/Then*.
  - **Notion**: ficha `SPEC-026` (`TMN-31`) actualizada a `Pendiente Gate 2` con enlaces a `spec.md`, `design.md` y `ADR-0005`.
- **Decisiones tomadas**: no modificar `sql/`, `api-tamanaco/` ni `front-tamanaco/` hasta recibir aprobación humana explícita de **Gate 2**.
- **Verificación y SQA**: merge PR #8 confirmado en `dev` (`6b69a7d`); contratos contrastados contra `sql/create.sql`, `payment.entity.ts`, `money.util.ts`, `payments.service.ts`, `finance-mapper.util.ts`, `finances-export.service.ts`, `statement-export.service.ts`, `finances-accounts.service.ts`, `finance.model.ts` y tamaños actuales de CSS (`account-details.css` `7.37 kB`).
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** para iniciar Equipo 3 (Implementación + Verificadores paralelos) ↔ Equipo 4 (SQA).

---

## 2026-12-26 — [SPEC-023..025] Implementación, Verificación Paralela y SQA en Verde (Exportaciones y Estado de Cuenta Anti-IDOR)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos solo-lectura) y Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-023-025-payments-exports-and-statement` (commits trazables desde `dev`: `9d18ed7`, `2bf0a4f`, `6caf2cd`, `68971cb`, `9b9ce81`; pendiente PR hacia `dev` — Gate 3)
- **Spec / Diseño**: `docs/specs/SPEC-023-.../{spec,design}.md`, `docs/specs/SPEC-024-.../{spec,design}.md`, `docs/specs/SPEC-025-.../{spec,design}.md`, `docs/adr/0004-finance-exports-and-anti-idor-statement-architecture.md`
- **Cambios realizados**:
  - **BD (`sql/`)**: sin cambios DDL (39 tablas, 56 FKs, 26 permisos reutilizando `payments:read` y `payments:read_self`).
  - **Backend (`api-tamanaco/` — `2bf0a4f`, `6caf2cd`, `9b9ce81`)**:
    - Dependencias: `exceljs`, `pdfkit@0.17.2` (build CJS estable compatible con Jest y Node 22) y `@types/pdfkit`.
    - CORS en `src/main.ts`: `exposedHeaders: ['Content-Disposition']`.
    - `SPEC-023`: `date-range.util.ts`, `csv.util.ts` (BOM UTF-8, RFC-4180, mitigación CWE-1236, nombres sanitizados), `charges-query.dto.ts`, `payments-query.dto.ts`, enriquecimiento de `finance.interfaces.ts`/`finance-mapper.util.ts` (`originType`, `originLabel`, `isDoublesSplit`, `vesEquivalent`, `accountNumber`), `charge.repository.ts`/`payment.repository.ts` (`participation.double`, filtros `singles`/`doubles`, `countByFilters`), `FinancesExportService` (`MAX_EXPORT_ROWS = 10_000`, Excel `Cargos`+`Resumen` excluyendo anulados del neto, `Pagos`+`Detalle de Imputaciones`), y `@Get('export')` declarado antes de `@Get(':id')` en `ChargesController` y `PaymentsController`.
    - `SPEC-024`: `statement-query.dto.ts` (`SelfAccountQueryDto` vacío, `StatementQueryDto`, `StatementExportQueryDto` con `ValidationPipe(forbidNonWhitelisted)`), `buildAccountStatement`/`getMyStatement`/`getAccountStatementById` en `FinancesAccountsService` (saldo corrido exacto en centavos, `CANCELLED` sin efecto en saldo, `openingBalance`/`closingBalance`), `StatementExportService` (`pdfkit` institucional con altura dinámica `doc.heightOfString` y CSV seguro), rutas `my-account/statement`, `my-account/statement/export` y `accounts/:accountKey/statement/export`, suite de integración HTTP anti-IDOR `payments-anti-idor.integration.spec.ts` y ampliación E2E `test/payments.e2e-spec.ts` (`PLAYER A` vs `PLAYER B`).
  - **Frontend (`front-tamanaco/` — `68971cb`, `9b9ce81`)**:
    - `finance.model.ts`, `finances.service.ts` (`getCharges`, `exportCharges`, `exportPayments`, `getMyStatement`, `exportMyStatement`, `exportAccountStatement` como `Blob`), `download-blob.util.ts` (SSR-safe con fallback `FileReader` para `jsdom`), `finance-labels.util.ts`.
    - Ruta `/backoffice/finances/charges` (`RenderMode.Client`, `permissionGuard('payments:read')`), 4ta pestaña en `FinancesNav` y `BackofficeSidebar`, nueva página `ManageCharges`, filtro `accountKey` + exportación + equivalente `Bs.` en `ManagePayments`, barra de descargas PDF/CSV/Excel en `AccountDetails`, y ampliación de `PlayerSelfProfile` (`/my-profile`: 4 pestañas incl. `Mis Torneos` sin regresión, filtro fechas con saldo inicial/cierre, descargas autenticadas PDF/CSV).
    - Pruebas Vitest: `download-blob.util.spec.ts`, `manage-charges.spec.ts`, `manage-payments.spec.ts`, actualización de `finances.service.spec.ts` y `player-self-profile.spec.ts`.
  - **Notion**: fichas `SPEC-023`, `SPEC-024` y `SPEC-025` actualizadas a `Listo para Despliegue` (`SPEC-026` intacta como bloque posterior pendiente Gate 1).
- **Verificación y SQA**:
  - **Verificadores paralelos solo-lectura (`verify_implementation.py`)**: Ronda 1 **`overall_status: PASS`** (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, `0` bloqueantes) + 3 mejoras de pulido aplicadas en `9b9ce81` (altura dinámica PDF, `#accountNumber` en `ManageCharges`, `vesEquivalent != null`).
  - **SQA (`run_sqa_pipeline.py`) sobre `9b9ce81`**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, `0` defectos):
    - `verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
    - `nest build`: exit 0 | `tsc -p tsconfig.app.json --noEmit`: exit 0 | `ng build --configuration production`: exit 0 (3 rutas prerenderizadas; bundle inicial `788.57 kB`; `account-details.css` `6.16 kB`, `player-self-profile.css` `5.44 kB` — todos `< 8 kB`).
    - Jest Backend: **`30/30` suites, `133/133` tests PASSED** (incl. `payments-anti-idor.integration.spec.ts`).
    - Vitest Frontend: **`10/10` suites, `21/21` tests PASSED** en `finances/` (`27/33` suites, `58/64` tests en corrida completa; 6 fallos preexistentes en scaffolds CLI no tocados).
    - Seguridad: 0 `.env`, 0 secretos, SQL parametrizado, DTOs cerrados anti-IDOR, anti-CSV-injection, `Cache-Control: no-store`, 0 sinks XSS.
- **Pendientes / Bloqueos**:
  - **Docker Desktop apagado** (`localhost:5433` cerrado, `DATABASE_URL_TEST` sin definir): `test/payments.e2e-spec.ts` no corrió contra PostgreSQL real en esta máquina (matriz anti-IDOR HTTP validada en Jest vía `payments-anti-idor.integration.spec.ts`).
  - **Gate 3**: esperando aprobación humana para push, PR y merge de `feature/SPEC-023-025-payments-exports-and-statement` hacia `dev`. Bloque posterior `SPEC-026` (registro multi-divisa con `originalAmount`) listo en `docs/specs/SPEC-026-.../spec.md`.

---

## 2026-12-26 — [DESIGN-023..025] Diseño Técnico y ADR-0004 de Exportaciones y Estado de Cuenta Propio Anti-IDOR (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación de diseño antes de Gate 2; `SPEC-026` reservada para bloque posterior)
- **Spec / Diseño**: `docs/specs/SPEC-023-backoffice-charges-and-payments-exports/design.md`, `docs/specs/SPEC-024-player-self-statement-and-anti-idor-isolation/design.md`, `docs/specs/SPEC-025-frontend-finances-exports-and-self-statement-ui/design.md`, `docs/adr/0004-finance-exports-and-anti-idor-statement-architecture.md`
- **Cambios realizados**:
  - **ADR-0004**: documentadas las decisiones clave (generación server-side con `exceljs`, `pdfkit` + `@types/pdfkit` y helper nativo `csv.util.ts` con UTF-8 BOM y neutralización contra *CSV Formula Injection*; aislamiento **anti-IDOR en doble capa** combinando `ValidationPipe(forbidNonWhitelisted: true)` con RBAC + derivación exclusiva de `@CurrentUser()`; límite `MAX_EXPORT_ROWS = 10_000`; normalización inclusiva de fechas `date-range.util.ts`; `exposedHeaders: ['Content-Disposition']` en CORS; descargas `Blob` autenticadas en Angular y control de presupuesto CSS `< 8 kB`).
  - **Diseño `SPEC-023`**: DTOs `ChargesQueryDto`/`ChargesExportQueryDto`/`PaymentsQueryDto`/`PaymentsExportQueryDto`, origen `Producto`/`Torneo Singles`/`Torneo Dobles (50/50)` vía `participation.double`, `countByFilters`, `FinancesExportService` (hojas `Cargos`+`Resumen` excluyendo anulados del neto, y `Pagos`+`Detalle de Imputaciones` con `vesEquivalent`) y rutas `@Get('export')` declaradas antes de `@Get(':id')`.
  - **Diseño `SPEC-024`**: `SelfAccountQueryDto` vacío, `StatementQueryDto`, `StatementExportQueryDto`, algoritmo `buildAccountStatement` en centavos exactos (`openingBalance`/`runningBalance`/`closingBalance` con `CANCELLED` sin efecto en saldo), `StatementExportService` (PDF institucional con `pdfkit` y CSV seguro), rutas `my-account/statement`, `my-account/statement/export`, `accounts/:accountKey/statement/export` y plan E2E anti-IDOR (`PLAYER A` vs `PLAYER B` + `ADMIN` + `STAFF`).
  - **Diseño `SPEC-025`**: ruta `/backoffice/finances/charges` (`RenderMode.Client`, `permissionGuard('payments:read')`), 4ta pestaña en `FinancesNav` y `BackofficeSidebar`, `ManageCharges`, filtro `accountKey` + exportación en `ManagePayments`, descargas PDF/CSV/Excel en `AccountDetails` (`account-details.css < 7.8 kB`), ampliación de `PlayerSelfProfile` (`/my-profile`, 4 pestañas + filtro fechas + PDF/CSV), `download-blob.util.ts` y pruebas Vitest.
  - **Specs & Notion**: Gate 1 marcado como aprobado en `SPEC-023..025/spec.md`; las 3 fichas actualizadas a `Pendiente Gate 2` en Notion (`SPEC-026` intacta como bloque posterior).
- **Decisiones tomadas**: ejecutar la implementación en 1 rama feature (`feature/SPEC-023-025-payments-exports-and-statement`) desde `dev` con commits trazables por spec (`SPEC-023` → `SPEC-024` → `SPEC-025`), seguido de Verificadores paralelos (`verify_implementation.py`) y SQA (`run_sqa_pipeline.py`).
- **Verificación y SQA**: contratos verificados contra `main.ts`, `payments.module.ts`, `money.util.ts`, `participation.entity.ts`, `app.routes.ts`, `app.routes.server.ts`, `auth.interceptor.ts`, `backoffice-sidebar.html` y tamaños actuales de CSS (`account-details.css` 7.37 kB, `player-self-profile.css` 4.83 kB).
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** antes de iniciar Equipo 3 (Implementación + Verificadores + SQA).

---

## 2026-12-26 — [SPEC-026] Análisis de Requisitos de Registro Multi-divisa de Pagos con Conversión a USD (Bloque Posterior — Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de spec antes de Gate 1; bloque posterior separado a `SPEC-023..025`)
- **Spec / Diseño**: `docs/specs/SPEC-026-multicurrency-payment-entry-and-usd-conversion/spec.md`
- **Cambios realizados**:
  - **Notion**: creada ficha `SPEC-026` en *Requisitos y Prototipos por Módulo* (`Módulo: Pagos`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`) y vinculada en *Prototipo Pagos* (`TMN-2`) como bloque posterior independiente.
  - **Git (`docs/specs/`)**: redactado contrato espejo `spec.md` sin alterar `SPEC-023`, `SPEC-024` ni `SPEC-025`.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - **Conversión a USD**: `USD` tasa fija `1` (`USD = originalAmount`) | `VES` tasa en Bs/USD (`USD = round(originalAmount / bolivarExchange, 2)`) | `EUR` tasa en USD/EUR (`USD = round(originalAmount * bolivarExchange, 2)`). Libro mayor permanece en `USD`.
  - **BD**: agregar `Payment.originalAmount NUMERIC(12,2) NOT NULL`, ampliar `Payment.bolivarExchange` a `NUMERIC(12,4) NOT NULL`, y aplicar migración aditiva e idempotente (sin `drop.sql`) con backfill seguro en Neon dev.
  - **Secuenciación**: bloque separado posterior a `SPEC-023..025` (rama objetivo `feature/SPEC-026-multicurrency-payment-conversion`).
- **Verificación y SQA**: ficha creada en Notion, `TMN-2` actualizado y contrato `spec.md` sincronizado bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** (para iniciar Diseño de `SPEC-023..025` primero, dejando `SPEC-026` lista para su bloque posterior). Sin cambios en `sql/`, `api-tamanaco/` ni `front-tamanaco/`.

---

## 2026-12-26 — [SPEC-023..025] Análisis de Requisitos de Exportaciones y Estado de Cuenta Propio Anti-IDOR (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de specs antes de Gate 1)
- **Spec / Diseño**: `docs/specs/SPEC-023-backoffice-charges-and-payments-exports/spec.md`, `docs/specs/SPEC-024-player-self-statement-and-anti-idor-isolation/spec.md`, `docs/specs/SPEC-025-frontend-finances-exports-and-self-statement-ui/spec.md`
- **Cambios realizados**:
  - **Notion**: creadas 3 fichas (`SPEC-023`..`SPEC-025`) en *Requisitos y Prototipos por Módulo* (`Módulo: Pagos`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`) y ampliada la ficha maestra *Prototipo Pagos* (`TMN-2`) con las 5 decisiones confirmadas y enlaces nativos a las 3 nuevas specs.
  - **Git (`docs/specs/`)**: redactados los 3 contratos espejo `spec.md` con reglas de negocio, matriz anti-IDOR, permisos RBAC y criterios de aceptación *Given / When / Then*.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - **Formatos**: Backoffice (Cargos y Pagos): **CSV + Excel (`.xlsx`)** | Estado de cuenta del jugador (propio y `AccountDetails`): **PDF + CSV**.
  - **Ubicación UI Backoffice**: nueva 4ta pestaña y vista global **Historial de cargos** (`/backoffice/finances/charges`), filtro por jugador/cuenta (`accountKey`) y exportación en **Historial de pagos** (`/backoffice/finances/payments`), y descarga de estado de cuenta PDF/CSV en `AccountDetails`.
  - **Columnas, moneda/tasa e imputaciones**: Cargos distingue `Producto` / `Torneo Singles` / `Torneo Dobles (50/50)` con totales excluyendo anulados en Excel; Pagos incluye `Monto (USD)`, `Divisa (badge)`, `Tasa (Bs/USD)`, `Equivalente (Bs.)` si `badge === 'VES'`, resumen legible de imputaciones y segunda hoja `Detalle de Imputaciones` en Excel. CSV con UTF-8 BOM, RFC-4180 y mitigación contra *CSV Formula Injection*.
  - **Estado de cuenta propio (`/my-profile`) y seguridad anti-IDOR**: resumen completo, movimientos cronológicos con saldo corrido (`openingBalance`/`closingBalance`), cargos (incluyendo `CANCELLED` claramente marcado), pagos aplicados, filtro opcional por fechas y descargas autenticadas vía `HttpClient` (`Blob` + `Bearer`). Derivación exclusiva de `playerKey`/`accountKey` desde `@CurrentUser()` en `/finances/my-account/**`, bloqueo `403 Forbidden` para `PLAYER` en endpoints administrativos y pruebas unitarias/E2E anti-IDOR obligatorias.
  - **RBAC y límites**: reutiliza `payments:read` (`ADMIN`/`STAFF`) y `payments:read_self` (`PLAYER`) sin nuevos permisos en `sql/insert-rbac.sql` (26 permisos); límite máximo de **10.000 filas** por exportación; 0 resultados descarga archivo válido con encabezados (`200 OK`).
- **Verificación y SQA**: 3/3 fichas creadas en Notion (`SPEC-023..025`), ficha maestra `TMN-2` actualizada y 3/3 contratos `spec.md` sincronizados bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** sobre `SPEC-023`, `SPEC-024` y `SPEC-025` antes de pasar a Equipo 2 (Diseño Técnico + ADR). Sin cambios en `sql/`, `api-tamanaco/` ni `front-tamanaco/`.

---

## 2026-12-25 — [SPEC-019] Sincronización No Destructiva del Esquema de Torneos en Neon dev
- **Equipo / Fase**: Equipo 5 / Ops — Sincronización de BD dev
- **Rama / PR**: `fix/SPEC-019-neon-schema-sync` (desde `dev` `21b05ac`; pendiente PR hacia `dev`)
- **Spec / Diseño**: `docs/specs/SPEC-019-tournaments-schema-inscriptions-and-finance-charges/design.md`
- **Cambios realizados**:
  - **BD (`sql/` + `.agents/scripts/`)**: creados [sql/apply-tournaments-update.sql](sql/apply-tournaments-update.sql) y [.agents/scripts/apply-tournaments-db.js](.agents/scripts/apply-tournaments-db.js) para aplicar de forma aditiva e idempotente (sin `drop.sql` ni pérdida de datos) el delta de `SPEC-019` (`Tournament.status/modality/defaultFee`, índices parciales de `Participation`, nuevas columnas de `TournamentStage`/`StageParticipation`/`Match`/`PlayerMatch`, tabla `TournamentStageLink`, reemplazo de `Charge_Participation_UQ` por `Charge_Participation_Account_UQ`, `PaymentMethod_TypeMethod_UQ`, `MatchStatus_StatusName_UQ`, checks y 5 FKs nuevas) más `sql/insert-match-statuses.sql` y `sql/insert-rbac.sql`.
  - **Neon dev**: migración aplicada **2 veces** (idempotencia confirmada), conservando registros existentes (`tournament`: 2, `charge`: 1).
  - **Backend (`api-tamanaco/`)**: corregidos 2 bugs de ejecución en vivo detectados al poblar datos demo:
    1. `StageEngineService.generate()` y `confirmStage()` ahora usan `queryRunner.manager.update(...)` para `status` en lugar de `save(stage)` con `SubStages` obsoletos, evitando que TypeORM `cascade: true` ponga `tournamentstage_tournamentstagekey = NULL` en `Grupo A`/`Grupo B`.
    2. `TournamentsSelfService.getMyTournaments()` ahora filtra parejas de Dobles con subquery `EXISTS` sobre `playerdouble` para devolver la pareja completa en `myLabel` (`"Carlos Mendoza / Valentina Herrera"`).
  - **Datos demo (Neon dev)**: script local idempotente `.agents/scripts/seed-tournaments-demo.js` (no versionado) creó 5 jugadores adicionales (incl. `Diego Navarro` con cargo real de `$80.00` y límite `$50.00` → `Moroso`) y dejó 5 torneos listos para pruebas (`GROUPS_TO_KNOCKOUT`, `SINGLE_ELIMINATION` con 2 BYEs, `DOUBLES` `$45.01` split `$22.51/$22.50`, `DOUBLE_ELIMINATION` y `SWISS`).
- **Decisiones tomadas**: resolver el error `42703` (`column ...status does not exist` en `AccountRepository.findDetailById` al hacer join `charge → participation → tournament`) sincronizando el esquema Neon dev con el DDL oficial, y corregir ambos bugs de TypeORM con pruebas de regresión.
- **Verificación y SQA**:
  - Neon dev tras migración (x2): **39 tablas, 56 FKs, 7 `matchstatus`, 26 `permission`** (`ADMIN`: 26, `STAFF`: 15, `PLAYER`: 3).
  - `node .agents/scripts/verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
  - Consulta SQL de verificación `Account → Charge → Participation → Tournament` (`accountkey = 1`) ejecutada sin errores (`QUERY_OK`).
  - `nest build`: exit 0 | Jest Backend: **`25/25` suites, `107/107` tests PASSED**.
  - Verificación en vivo sobre Neon: Torneo `#1` regenerado con `Grupo A` y `Grupo B` conservando `parentStageKey = 1` (`10/12` partidos jugados, líderes `Carlos Mendoza` y `Sebastián Vargas` con `9 pts`), y `getMyTournaments()` de Carlos Mendoza devuelve `3` torneos con etiqueta completa `"Carlos Mendoza / Valentina Herrera"` en Dobles.
- **Pendientes / Bloqueos**: confirmar PR y merge de `fix/SPEC-019-neon-schema-sync` hacia `dev`.

---

## 2026-12-25 — [SPEC-019..022] Implementación, Verificación Paralela y SQA en Verde (Módulo de Torneos)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores paralelos) y Equipo 4 (SQA estático y dinámico)
- **Rama / PR**: `feature/SPEC-019-022-tournaments-engine` (8 commits desde `dev` `87455f6`: `816d62c`, `c96db4b`, `a9497c8`, `168881b`, `48f2f2c`, `98af3be`, `9586bca`, `53ac1ca`; pendiente PR hacia `dev` — Gate 3)
- **Spec / Diseño**: `docs/specs/SPEC-019-.../{spec,design}.md`, `docs/specs/SPEC-020-.../{spec,design}.md`, `docs/specs/SPEC-021-.../{spec,design}.md`, `docs/specs/SPEC-022-.../{spec,design}.md`, `docs/adr/0003-tournaments-dag-engine-and-bracket-architecture.md`
- **Cambios realizados**:
  - **BD (`sql/`)**: `sql/drop.sql`, `sql/create.sql`, `sql/alter.sql`, nuevo `sql/insert-match-statuses.sql` (7 estados de partido + `MatchStatus_StatusName_UQ`), `sql/insert-rbac.sql` (`tournaments:read_self` → **26 permisos**: `ADMIN`=26, `STAFF`=15, `PLAYER`=3), `.agents/scripts/init-test-db.js`. Esquema consolidado en **39 tablas, 56 FKs**, `Charge_Participation_Account_UQ` (soporte 50/50 en Dobles) e índices únicos parciales `Participation_TourPlayer_UQ` / `Participation_TourDouble_UQ`.
  - **Backend (`api-tamanaco/`)**: `PaymentsModule` exporta `FinancesLedgerService` con soporte de Dobles en `ChargesService`/`AccountRepository`; `TournamentsModule` completo (`TournamentsController`/`Service`/`Repository`, `ParticipationsController`/`Service` con cargo automático 100% Singles / 50/50 centavo-exacto Dobles, lock `accountKey ASC` y alerta `PLAYER_DELINQUENT`, motor DAG `StagesController`/`StagesService`/`StageEngineService`/`SeedingService`/`TemplateGeneratorService`, `dag-validator.util.ts` DFS anti-ciclos, `bracket-generator.util.ts`, `MatchesController`/`MatchesService`, `StandingsService` con H2H y desempate manual, `ProgressionService` con guardas mismo-torneo/anti-autoenlace, `TournamentsSelfService` en `GET /tournaments/my-tournaments`, y `test/tournaments.e2e-spec.ts`).
  - **Frontend (`front-tamanaco/`)**: `models/tournament.model.ts`, `utils/tournament-labels.util.ts`, `utils/bracket-layout.util.ts`, `services/tournaments.service.ts` ampliado, `ManageTournaments` (filtros + categoría + modal CRUD), `TournamentWorkspace` (`/backoffice/tournaments/:id`, `RenderMode.Client`, 4 pestañas), `InscriptionModal` (preview 50/50 + alerta `Moroso`), `StagePipelineMap` (DAG con flechas SVG), `GroupsBoard` (tablas, matriz cruzada Round-Robin, desempate manual y `effect` con `untracked`), `BracketTreeSvg` (zoom, conectores SVG, `readOnly`), `MatchResultModal` (sets, tie-break, `superTieBreak`, WO/retiro), `ReactiveFormsModule` en los 4 formularios principales, y pestaña **Mis Torneos** en solo lectura dentro de `PlayerSelfProfile`.
  - **Notion**: fichas `TMN-4` y `SPEC-019..022` actualizadas a `Listo para Despliegue`.
- **Decisiones tomadas**: resolver los hallazgos bloqueantes en 3 rondas de verificadores (`98af3be` para `RecordStatusMatch`, `pessimistic_write` separado de `relations`, rollback post-commit, payload `setKey`, reactividad `GroupsBoard` y orden de `playerStatus`; `9586bca` para 6 ítems Backend + 6 Frontend incluyendo formularios reactivos, flechas SVG DAG y matriz de grupos; `53ac1ca` para guardas mismo-torneo y anti-autoenlace en `stages.service.ts` y `progression.service.ts`).
- **Verificación y SQA**:
  - **Verificadores paralelos (`verify_implementation.py`)**: Ronda 3 finalizó `DB: PASS`, `Frontend: PASS` y el único hallazgo Backend quedó corregido y validado en `53ac1ca`.
  - **SQA (`run_sqa_pipeline.py`) sobre `53ac1ca`**: **`overall_status: PASS`** (`static: PASS`, `dynamic: PASS`, `0` defectos):
    - `verify-schema-sync.js`: **39/39 tablas, 39 drop tables, 56/56 FKs, 0 errores (`SCHEMA_SYNC_PASS`)**.
    - `nest build`: exit 0 | `tsc -p tsconfig.app.json --noEmit`: exit 0 | `ng build --configuration production`: exit 0 (3 rutas prerenderizadas; warnings no bloqueantes de bundle inicial `760.03 kB` y estilos `>4kB`/`<8kB` en `groups-board` `4.74 kB`, `manage-tournaments` `4.29 kB`, `stage-pipeline-map` `4.33 kB`).
    - Jest Backend: **`25/25` suites, `107/107` tests PASSED**.
    - Vitest Frontend: **`16/16` suites, `40/40` tests PASSED** (confirmación dirigida 5/5 suites en el run de SQA).
    - Seguridad: 0 secretos/`.env` en diff, 0 SQL sin parametrizar, 0 sinks XSS, 30 endpoints protegidos con `@RequirePermissions` + `ParseIntPipe`.
- **Pendientes / Bloqueos**:
  - **Docker Desktop offline localmente** (`localhost:5433` cerrado): no se ejecutó `init-test-db.js` ni `test/tournaments.e2e-spec.ts` contra PostgreSQL real en esta corrida.
  - **Activación en Neon dev** (manual): aplicar delta DDL de Torneos (`Tournament`, `TournamentStage`, `TournamentStageLink`, `StageParticipation`, `Match`, `PlayerMatch`, `MatchStatus_StatusName_UQ`, `Charge_Participation_Account_UQ` e índices parciales de `Participation` — sin ejecutar `drop.sql`), correr `sql/insert-match-statuses.sql` y re-ejecutar `sql/insert-rbac.sql`.
  - **Deuda técnica menor**: ver §6 de `docs/PROJECT_CONTEXT.md`.
  - **Gate 3**: esperando confirmación del usuario para push, PR y merge de `feature/SPEC-019-022-tournaments-engine` hacia `dev`.

---

## 2026-12-25 — [DESIGN-019..022] Diseño Técnico y ADR-0003 del Módulo de Torneos (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación de diseño antes de Gate 2)
- **Spec / Diseño**: `docs/specs/SPEC-019-.../design.md`, `docs/specs/SPEC-020-.../design.md`, `docs/specs/SPEC-021-.../design.md`, `docs/specs/SPEC-022-.../design.md`, `docs/adr/0003-tournaments-dag-engine-and-bracket-architecture.md`
- **Cambios realizados**:
  - **ADR-0003**: documentadas las decisiones clave del módulo de Torneos (modelo DAG unificado con `TournamentStage` recursiva + `TournamentStageLink` + punteros `Match.nextWinnerMatchKey`/`nextLoserMatchKey` + `stageConfig` JSONB; 3 modos `AUTO`/`SEMI_MANUAL`/`MANUAL` + DFS anti-ciclos; split financiero 50/50 en Dobles con `Charge_Participation_Account_UQ` + `FinancesLedgerService` exportado + lock ordenado `accountKey ASC`; renderizador nativo **Bracket SVG** reutilizable entre backoffice y `/my-profile`).
  - **Diseño `SPEC-019`**: esquema resultante de **39 tablas** (`+1`: `TournamentStageLink`), **56 FKs** (`+5`), `MatchStatus_StatusName_UQ` + semilla idempotente `sql/insert-match-statuses.sql`, permiso `tournaments:read_self` en `sql/insert-rbac.sql` (**26 permisos** totales: `ADMIN`=26, `STAFF`=15, `PLAYER`=3), ajuste de compatibilidad en `ChargesService`/`AccountRepository`/`PaymentsModule` y CRUD + inscripciones Singles/Dobles con cargo automático y alerta `Moroso` no bloqueante.
  - **Diseño `SPEC-020`**: `StageConfigDto` tipado, 16 endpoints en `StagesController`, validación DAG DFS anti-ciclos, algoritmos de distribución serpentina Round-Robin (1/2 vueltas), bracket estándar potencia de 2 con *byes* óptimos, 3er puesto, doble eliminación/consolación y rondas Suizas, más entradas directas (`RANKING_BYE`/`WILDCARD`) y `swap`.
  - **Diseño `SPEC-021`**: `MatchesController`, `StandingsService` (criterios configurables + mini-tabla H2H + mejores 2dos/3ros normalizados + `isTied`), `ProgressionService` (propagación/reversión transaccional con guarda `409` si el partido siguiente ya se jugó) y `GET /tournaments/my-tournaments` declarado antes de `/:id` para evitar colisión de ruta.
  - **Diseño `SPEC-022`**: ruta `/backoffice/tournaments/:id` (`RenderMode.Client`), `TournamentWorkspace` (4 pestañas), `InscriptionModal` (preview 50/50 + alerta `Moroso`), `StagePipelineMap` (DAG SVG), `GroupsBoard` (tablas/matriz/swap/configurador de desempates), `BracketTreeSvg` + `bracket-layout.util.ts` (zoom/pan, conectores ganador/consolación, `readOnly` reutilizado en `/my-profile` → **Mis Torneos**), `MatchResultModal` y presupuestos CSS `<4kB`.
  - **Specs & Notion**: Gate 1 marcado como aprobado en los 4 `spec.md`; las 5 fichas (`TMN-4` y `SPEC-019..022`) actualizadas a `Pendiente Gate 2` en Notion.
- **Decisiones tomadas**: ejecutar la implementación en 1 rama feature (`feature/SPEC-019-022-tournaments-engine`) desde `dev` con commits trazables por spec (`SPEC-019` → `SPEC-020` → `SPEC-021` → `SPEC-022`), seguido de Verificadores paralelos (`verify_implementation.py`) y SQA (`run_sqa_pipeline.py`).
- **Verificación y SQA**: contratos verificados contra `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `verify-schema-sync.js`, `Charge`, `FinancesLedgerService`, `ChargesService`, `AccountRepository`, `PaymentsModule`, `app.routes.ts` y `app.routes.server.ts`.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** antes de iniciar Equipo 3 (Implementación + Verificadores + SQA).

---

## 2026-12-25 — [SPEC-019..022] Análisis de Requisitos del Módulo de Torneos (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de specs antes de Gate 1; PR #5 de UI/overflow ya mergeado en `87455f6`)
- **Spec / Diseño**: `docs/specs/SPEC-019-tournaments-schema-inscriptions-and-finance-charges/spec.md`, `docs/specs/SPEC-020-tournament-engine-stages-groups-brackets-and-byes/spec.md`, `docs/specs/SPEC-021-match-scoring-standings-and-auto-progression/spec.md`, `docs/specs/SPEC-022-frontend-tournaments-workspace-and-bracket-ui/spec.md`
- **Cambios realizados**:
  - **Notion**: creadas 4 fichas (`SPEC-019`..`SPEC-022`) en *Requisitos y Prototipos por Módulo* (`Módulo: Torneos`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`) y actualizada la ficha maestra *Prototipo Torneos* (`TMN-4`) con las 6 decisiones confirmadas y enlaces nativos a las 4 specs.
  - **Git (`docs/specs/`)**: redactados los 4 contratos espejo `spec.md` con reglas de negocio, permisos RBAC y criterios de aceptación *Given / When / Then*.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - **Alcance**: incluir carga de resultados (`Set`, tie-break, super tie-break, WO, retiro, `RecordStatusMatch`) y avance automático en llaves/tablas; diferir canchas (`PitchMatch`) y recálculo de `Stats` globales al bloque posterior de Partidos.
  - **Motor universal DAG**: fases encadenables en grafo acíclico dirigido con 3 modos independientes por fase (`AUTO`, `SEMI_MANUAL`, `MANUAL`). Plantillas día 1: Grupos Round-Robin (1/2 vueltas), Eliminación Directa (+ 3er puesto opcional), Consolación / Doble Eliminación, Sistema Suizo, Qualy → Cuadro Principal y Personalizado / Libre.
  - **Siembra, *Byes* y saltos de fase**: ranking base desde `PlayerTennisCategory.rankingPosition` (Dobles: suma/promedio o manual) con *override* total para *seeds*, *wildcards* y entradas directas a cualquier fase/ronda.
  - **Grupos y desempates**: 100% configurables por el organizador en `stageConfig` (`JSONB`): puntos, orden de desempates, H2H, resolución manual, cupos por grupo y mejores 2dos/3ros.
  - **Inscripciones e integración con Finanzas**: cargo **automático** vía `FinancesLedgerService` (`100%` en Singles; **50/50 exacto en centavos en Dobles**, centavo sobrante al Jugador 1, reemplazando `Charge_Participation_UQ` por `Charge_Participation_Account_UQ`); alerta visual **no bloqueante** para jugadores `Moroso`.
  - **UI y RBAC**: Workspace visual (`/backoffice/tournaments/:id`) con Mapa de Fases (Pipeline/DAG), Tablas/Matrices de Grupos y Árbol de Llaves **Bracket SVG** interactivo (zoom/pan). Nuevo permiso `tournaments:read_self` (26 permisos totales en `sql/insert-rbac.sql`) para vista **Mis Torneos** en solo lectura dentro de `/my-profile` para `PLAYER`.
- **Verificación y SQA**: 4/4 fichas creadas en Notion, ficha maestra `TMN-4` actualizada y 4/4 contratos `spec.md` sincronizados bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** sobre `SPEC-019`, `SPEC-020`, `SPEC-021` y `SPEC-022` antes de pasar a Equipo 2 (Diseño Técnico + ADR). (Nota menor: la propiedad `"Spec en Git"` en Notion sigue omitida al crear vía MCP por validación de nombre con espacios; la ruta exacta consta en el cuerpo de cada ficha.)

---

## 2026-12-25 — [UI-OVERFLOW] Corrección de Desbordamiento Visual y Responsivo en Frontend
- **Equipo / Fase**: Equipo 3 — Implementación Frontend (`front-tamanaco/`)
- **Rama / PR**: `feat/finances-ui-modals-ux`
- **Spec / Diseño**: Corrección visual sobre la unificación UI de `feat/finances-ui-modals-ux`
- **Cambios realizados**:
  - **Shell global y Auth** (`styles.css`, `backoffice-layout.css`, `backoffice-sidebar.css`, `backoffice-footer.css`, `auth-layout.css`, `auth-header.css`, `auth-footer.css`, `login.css`):
    - Aplicado `overflow-x: clip` en `html`, `body`, `.layout-container` y `.content` (sin `overflow-x: hidden`) para preservar `position: sticky` en `#sidebar` y evitar scrollbars horizontales/anidados.
    - Corregido `#sidebar.close` en escritorio (ocultando texto, `.user-btn`, chevron y submenús para centrar íconos) y la especificidad móvil `@media (max-width: 800px)` (`#sidebar, #sidebar.close`) para que la barra inferior ocupe `100%` y permita desplegar `.sub-menu.show` (`overflow: visible`); `#sidebar` en escritorio ahora usa `overflow-y: auto; flex-shrink: 0;`.
    - `auth-layout.css` y `login.css` migrados a flex-column eliminando el `min-height: calc(100vh - 122px)` rígido.
  - **Moléculas y módulo Jugadores** (`form-field.css`, `select-field.css`, `image-upload-field.css`, `player-create-form.css`, `create-players.css`, `manage-players.css`, `players-table.css`, `details-player.css`):
    - Añadido `:host { display: block; width: 100%; min-width: 0; max-width: 100%; }` y `min-width: 0; max-width: 100%;` en controles/selects (con `text-overflow: ellipsis`).
    - En `player-create-form.css`: `min-inline-size: 0` en `<fieldset class="form-section">`, `minmax(0, 1fr)` en `.form-layout`, definición de las clases faltantes `.grid-2` y `.grid-3`, y `.phone-grid` responsivo.
    - En `image-upload-field.css`: unificado hover/acento a índigo (`#eef2ff` / `--primary`) y contención `min-width: 0`.
    - En tablas/perfiles: `.search-box` flexible (`min-width: 0`), `overflow-wrap: anywhere` en `dd`/`li` y `.secondary-photo` fluida.
  - **Finanzas y Torneos** (`finance-modal.css`, `finances-nav.css`, `finances-player-table.css`, `manage-finances.css`, `account-details.css`, `manage-products.css`, `manage-payments.css`, `product-create-form.css`, `create-product.css`, `player-self-profile.css`, `manage-tournaments.css`):
    - Modales `FinanceModal` acotados con `min(..., 100%)` y `.modal-body` con `overflow-x: hidden; overflow-y: auto;`.
    - Contención `min-width: 0; max-width: 100%;` en contenedores, `<label>`, `<select>`, `<input>`, `.alloc-row` con `flex-wrap: wrap`, `minmax(min(Xpx, 100%), 1fr)` en todos los grids y `white-space: nowrap` en píldoras/montos.
- **Decisiones tomadas**: no extraer CSS global para silenciar los 3 warnings `anyComponentStyle` (`>4kB`, todos `<8kB`: `details-player.css` 4.33 kB, `backoffice-sidebar.css` 4.43 kB, `account-details.css` 6.16 kB) evitando colisiones de especificidad entre vistas.
- **Verificación y SQA**: `tsc -p tsconfig.app.json --noEmit` (0 errores), `ng build --configuration production` (exit 0, 3 rutas prerenderizadas; warning preexistente de bundle inicial 648.69 kB y 3 warnings de estilo `>4kB`/`<8kB`), Vitest **`12/12` suites, `34/34` tests PASSED**.
- **Pendientes / Bloqueos**: Pendiente revisión visual del usuario y confirmación para push + PR de `feat/finances-ui-modals-ux` hacia `dev`.

---

## 2026-12-25 — [UI-FINANCES] Modales y Mejora Visual UI/UX del Módulo de Finanzas
- **Equipo / Fase**: Equipo 3 — Implementación Frontend (`front-tamanaco/`)
- **Rama / PR**: `feat/finances-ui-modals-ux` (creada desde `dev`)
- **Spec / Diseño**: Evolución UX de `SPEC-018`
- **Cambios realizados**:
  - **Nuevos componentes y utilidades (`front-tamanaco/src/app/features/finances/`)**:
    - `components/finance-modal/`: modal reutilizable (`open`, `title`, `subtitle`, `size`, `closed`) con backdrop blur, animación suave, cierre por `Escape` o clic fuera.
    - `components/finances-nav/`: sub-navegación segmentada (`Cuentas corrientes`, `Productos`, `Historial de pagos`) con paleta oficial Club Tamanaco (`--deep-color`, `--btn-color`, `--background-color`).
    - `utils/finance-labels.util.ts`: etiquetas en español (`Pendiente`, `Abonado`, `Pagado`, `Anulado`, `Activa`, `Suspendida`, `Cerrada`), iniciales de avatar y porcentaje de progreso para cargos parciales.
  - **Modales in-place (sin redirecciones)**:
    - `ManageProducts`: **Nuevo producto** y **Editar** ahora abren `FinanceModal` con `ProductCreateForm` directamente sobre la tabla (rutas `/products/new` y `/:id/edit` siguen operativas como fallback).
    - `AccountDetails`: los formularios **Generar cargo**, **Registrar / Editar pago** y **Ajustar cuenta** pasaron a `FinanceModal`; se agregó cálculo en vivo de equivalente en `Bs.` cuando `badge === 'VES'` y resumen en vivo de imputación manual / saldo a favor.
    - `ManagePayments`: **Registrar pago** ahora abre `FinanceModal` con validación, guarda `isSubmitting` y preview en vivo en `Bs.`.
  - **Pulido visual**: paleta unificada Royal Navy/Blue en `ManageFinances` (KPIs con íconos SVG y hover), `FinancesPlayerTable` (avatar de iniciales, píldoras de saldo, punto indicador de estado), `AccountDetails` y `PlayerSelfProfile` (hero con gradiente, banner de salud financiera, etiquetas en español y barras de progreso).
  - **Unificación visual global (Auth, Layout, Jugadores y Torneos)**:
    - `styles.css`: tokens unificados Club Tamanaco (`--primary`, `--primary-hover`, `--text-main`, `--text-muted`, `--border-color`, `--bg-surface`, `--bg-app`, `--radius-sm/md`).
    - `backoffice-layout`, `backoffice-sidebar`, `backoffice-footer` (reemplazado scaffold `works!`), `auth-header` y `auth-footer` modernizados con estética cohesiva y responsiva.
    - `Login`: tarjeta responsiva con fondo radial suave, inputs con focus ring azul y botón primario con gradiente Royal Navy → Royal Blue.
    - `Players` (`ManagePlayers` con KPIs + RBAC `players:create`, `PlayersTable` con avatares/fotos + chips + acciones tintadas, `DetailsPlayer` con hero gradient + mini-tarjetas de estadísticas + enlace destacado a finanzas, `CreatePlayers`/`PlayerCreateForm`/`FormField`/`SelectField` sin acentos verdes heredados).
    - `Tournaments` (`TournamentsService` + `ManageTournaments` conectado a `GET /tournaments` eliminando restos rotos de plantilla `roles-section` / `/admin/roles/create`).
  - **Pruebas**: agregado `manage-products.spec.ts` verificando creación y edición vía modal.
- **Verificación y SQA**: `tsc -p tsconfig.app.json --noEmit` (0 errores), `ng build --configuration development` (0 errores, 0 warnings, 3 rutas prerenderizadas), Vitest **`12/12` suites, `34/34` tests PASSED**.
- **Pendientes / Bloqueos**: Pendiente revisión del usuario para abrir y mergear PR de `feat/finances-ui-modals-ux` hacia `dev`.

---

## 2026-12-25 — [SPEC-016..018] Implementación, Verificación Paralela y SQA en Verde (Módulo de Pagos / Finanzas)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura) + Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-016-018-payments-module` (commits trazados: `250ac64`, `96b54c0`, `c262d90`, `6d2345d`, `da4f649` + cierre documental)
- **Spec / Diseño**: `docs/specs/SPEC-016-.../{spec,design}.md`, `docs/specs/SPEC-017-.../{spec,design}.md`, `docs/specs/SPEC-018-.../{spec,design}.md`, `docs/adr/0002-payments-ledger-allocations-and-delinquency.md`
- **Cambios realizados**:
  - **BD (`sql/` & Infra)**:
    - `sql/create.sql`: agregado `CONSTRAINT PaymentMethod_TypeMethod_UQ UNIQUE (typeMethod)` alineado 1:1 en `payment-method.entity.ts`.
    - `sql/insert-payment-methods.sql`: semilla idempotente (`Zelle`, `Pago Móvil`, `Efectivo USD`, `Transferencia Bancaria`).
    - `sql/insert-rbac.sql`: agregado permiso `payments:read_self` (total: **25 permisos**, asignado a `ADMIN` y `PLAYER`).
    - `.agents/scripts/init-test-db.js`: actualizado para ejecutar `sql/insert-payment-methods.sql` y comentario de cabecera sincronizado.
  - **Backend (`api-tamanaco/`)**:
    - `SPEC-016` (`96b54c0`): `money.util.ts` (centavos), `pg-error.util.ts`, `finance.interfaces.ts`, `finance-mapper.util.ts`, `FinancesLedgerService`, CRUD validado `Product` (`/products`) y `PaymentMethod` (`/payment-methods`) con guarda `409` anti-cascada, y `FinancesAccountsController` bajo `/finances` (`summary`, `my-account`, `accounts`, `accounts/player/:playerKey`, `accounts/:accountKey/available-participations`, `PATCH accounts/:accountKey`) sin colisión con `/accounts` RBAC.
    - `SPEC-017` (`c262d90`, `da4f649`): `ChargesController`/`ChargesService` (arco XOR `Product` con precio sobreescribible vs `Participation` 1:1 + validación de titularidad, auto-aplicación FIFO de saldo a favor, `PATCH`/`DELETE` atómicos) y refactor `PaymentsController`/`PaymentsService` (DTOs `class-validator`, `ParseIntPipe`, USD + `badge` + `bolivarExchange`, imputación híbrida manual/FIFO, `PATCH`/`DELETE` con reversión atómica, fallback `lastPaymentDate = createdAt` y transición automática `Al día` ↔ `Moroso`).
    - Endurecimiento (`da4f649`): mapeo PG `22003`→`400`, guardas contra `null` explícito en `Update*`, verificación de existencia dentro del lock en `remove`.
    - Pruebas Backend: 7 nuevas suites unitarias (`money.util`, `product`, `payment-method`, `finances-accounts`, `finances-ledger`, `charges`, `payments`) y nueva suite E2E `api-tamanaco/test/payments.e2e-spec.ts`.
  - **Frontend (`front-tamanaco/`)**:
    - `SPEC-018` (`6d2345d`, `da4f649`): `finance.model.ts`, `FinancesService`, evolución de `AuthService`/`authGuard`/`guestGuard`/`playerSelfGuard`/`Login` para redirigir `PLAYER` a `/my-profile` (`RenderMode.Client`) manteniendo `/backoffice/**` bloqueado; deuda técnica resuelta en `FinancesPlayerTable` (`@angular/router`, `FlexRenderDirective`, `@empty` en filas); 4 vistas backoffice (`ManageFinances`, `AccountDetails`, `ManageProducts`/`CreateProduct`/`ProductCreateForm`, `ManagePayments`) en `app.routes.ts` (`permissionGuard`) y `BackofficeSidebar` (`STAFF` solo lectura, enlace desde `DetailsPlayer`); vista aislada `PlayerSelfProfile` con cargos pendientes y completados propios.
    - Pruebas Frontend Vitest: actualizadas `auth.service`, `login`, `auth.guard`, `backoffice-sidebar`; nuevas/actualizadas `finances.service`, `finances-player-table`, `player-self-profile`, `manage-finances`, `create-product`, `product-create-form`.
  - **Notion**: las 3 fichas (`SPEC-016`, `SPEC-017`, `SPEC-018`) y *Prototipo Pagos* movidas a `Listo para Despliegue`.
- **Verificación y SQA**:
  - **Verificadores Paralelos Solo-Lectura**: Ronda 1 (`DB: PASS`, `Backend: PASS`, `Frontend: FAIL` — 1 bloqueante de validación `key=0` en `chargeForm`) → corregido + endurecimiento (`da4f649`) → **Ronda 2: `PASS` global (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, `0` bloqueantes)**.
  - **SQA Estático + Dinámico**: **`PASS` global (`Static: PASS`, `Dynamic: PASS`, `0` defectos)** — `nest build`: 0, `verify-schema-sync`: `38/38` tablas y `51/51` FKs (`0` errores), `tsc --noEmit`: 0, `ng build --configuration development`: 0 (3 rutas prerenderizadas, 0 warnings `NG8116`), Backend Jest `15/15` suites `73/73` tests, Frontend Vitest `11/11` suites `32/32` tests.
- **Pendientes / Bloqueos**: Docker Desktop apagado en host local (`localhost:5433` cerrado), por lo que `test/payments.e2e-spec.ts` queda listo para correr en CI o al levantar `docker-compose.test.yml`. Para activar en **Neon dev**: aplicar `CONSTRAINT PaymentMethod_TypeMethod_UQ UNIQUE (typeMethod)`, ejecutar `sql/insert-payment-methods.sql` y re-ejecutar `sql/insert-rbac.sql` (para insertar `payments:read_self` y asignarlo a `ADMIN`/`PLAYER`).

---

## 2026-12-25 — [DESIGN-016..018] Diseño Técnico y ADR-0002 del Módulo de Pagos / Finanzas (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación de diseño antes de Gate 2)
- **Spec / Diseño**: `docs/specs/SPEC-016-finance-catalogs-seeds-and-accounts/design.md`, `docs/specs/SPEC-017-charges-payments-allocations-and-delinquency/design.md`, `docs/specs/SPEC-018-frontend-finances-and-player-charges/design.md`, `docs/adr/0002-payments-ledger-allocations-and-delinquency.md`
- **Cambios realizados**:
  - **ADR-0002**: documentada la arquitectura del libro mayor financiero centralizado (`FinancesLedgerService` con `QueryRunner`, `pessimistic_write` sobre `Account`, aritmética en centavos `money.util.ts`, recálculo autoritativo de `Account.balance` y `PlayerStatus`, fallback `account.createdAt` para `lastPaymentDate NOT NULL`, prefijo `/finances` sin colisión con `/accounts` de RBAC y mapeo `pg-error.util.ts`).
  - **Diseño `SPEC-016`**: constraint `PaymentMethod_TypeMethod_UQ`, semilla idempotente `sql/insert-payment-methods.sql`, permiso `payments:read_self` en `sql/insert-rbac.sql` (25 permisos), actualización de `init-test-db.js`, CRUD validado de `Product`/`PaymentMethod` (con guarda `409` anti-cascada accidental) y `FinancesAccountsController` (`/finances/summary`, `/finances/my-account`, `/finances/accounts`, `/finances/accounts/player/:playerKey`, `/finances/accounts/:accountKey/available-participations`, `/finances/accounts/:accountKey`).
  - **Diseño `SPEC-017`**: `ChargesController`/`ChargesService` (arco XOR, precio sobreescribible, auto-aplicación FIFO de saldo a favor, cancelación/eliminación atómica) y refactor de `PaymentsController`/`PaymentsService` (`class-validator`, `ParseIntPipe`, imputación híbrida manual/FIFO, `PATCH`/`DELETE` con reversión atómica y recálculo de `Account`/`PlayerStatus`), más diagramas Mermaid de ambos flujos.
  - **Diseño `SPEC-018`**: rutas `/backoffice/finances/**` (`permissionGuard`, `STAFF` solo lectura) + `/my-profile` (`playerSelfGuard`, `RenderMode.Client`), evolución compatible de `AuthService`/`authGuard`/`guestGuard`/`Login` para `PLAYER` (con impacto explícito en `auth.service.spec.ts`, `login.spec.ts` y `auth.guard.spec.ts`), corrección de `FinancesPlayerTable`, componentes standalone con Signals, menú **Finanzas** en `BackofficeSidebar` y enlace desde `DetailsPlayer`.
  - **Specs & Notion**: Gate 1 marcado como aprobado en los 3 `spec.md`; las 3 fichas (`SPEC-016`, `SPEC-017`, `SPEC-018`) y *Prototipo Pagos* actualizadas a `Pendiente Gate 2` en Notion.
- **Decisiones tomadas**: ejecutar la implementación en 1 rama feature (`feature/SPEC-016-018-payments-module`) desde `dev` con commits convencionales trazables por spec (`SPEC-016` → `SPEC-017` → `SPEC-018`), seguido de Verificadores paralelos (`verify_implementation.py`) y SQA (`run_sqa_pipeline.py`).
- **Verificación y SQA**: contratos verificados contra `sql/create.sql`, `sql/alter.sql`, `verify-schema-sync.js`, `init-test-db.js`, `auth.service.ts`, `auth.guard.ts`, `guest.guard.ts`, `permission.guard.ts` y `details-player.html`.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** antes de iniciar Equipo 3 (Implementación).

---

## 2026-12-25 — [SPEC-016..018] Análisis de Requisitos del Módulo de Pagos / Finanzas (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de specs antes de Gate 1)
- **Spec / Diseño**: `docs/specs/SPEC-016-finance-catalogs-seeds-and-accounts/spec.md`, `docs/specs/SPEC-017-charges-payments-allocations-and-delinquency/spec.md`, `docs/specs/SPEC-018-frontend-finances-and-player-charges/spec.md`
- **Cambios realizados**:
  - **Notion**: creadas 3 fichas (`SPEC-016`, `SPEC-017`, `SPEC-018`) en *Requisitos y Prototipos por Módulo* (`Módulo: Pagos`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`) y actualizada la ficha maestra *Prototipo Pagos* (`TMN-2`) con las decisiones confirmadas y enlaces a las 3 specs.
  - **Git (`docs/specs/`)**: redactados los 3 contratos espejo `spec.md` tras auditar `api-tamanaco/src/payments/`, `front-tamanaco/src/app/features/finances/` y `sql/create.sql`.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - Saldo y morosidad (**Opción A**): `balance = SUM(pagos) - SUM(cargos no cancelados)`; pasa a `Moroso` si `balance < -creditLimit` y vuelve a `Al día` si `balance >= -creditLimit`. `statusAccount`: `ACTIVE` | `SUSPENDED` | `CLOSED`.
  - Catálogo `Product` reutilizable con precio base (`productPrice`) **sobreescribible** en cada cargo (`chargeAmount > 0`) según cancha/club o marca; arco XOR `Product`/`Participation` (`UNIQUE` 1:1); estados de `Charge`: `PENDING`, `PARTIAL`, `PAID`, `CANCELLED`.
  - Imputación híbrida (**Opción A**): manual explícita (`allocations`) o **FIFO** automática; excedente queda como saldo a favor y se auto-aplica a cargos futuros; `PATCH`/`DELETE` de cargo o pago revierte atómicamente `PaymentAllocation` y recalcula `Charge`, `Account.balance` y `PlayerStatus`.
  - Moneda: `Account`/`Charge`/`Payment.paymentAmount` operan siempre en `USD`; `Payment.badge` representa la **divisa del pago** (`USD`, `VES`, `EUR`); `Payment.bolivarExchange` es la tasa ingresada por el `ADMIN`. Semilla SQL idempotente `sql/insert-payment-methods.sql` con `UNIQUE (typeMethod)`.
  - Pantallas y RBAC: 4 vistas en `/backoffice/finances/**` (`ADMIN` CRUD completo, `STAFF` solo lectura) bajo prefijo backend `/finances` (sin colisión con `/accounts` de RBAC), más permiso `payments:read_self` y vista de perfil propio `/my-profile` para `PLAYER` con sus cargos pendientes y completados.
- **Verificación y SQA**: 3/3 fichas creadas en Notion, ficha maestra `Prototipo Pagos` actualizada y 3/3 contratos `spec.md` sincronizados bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** sobre `SPEC-016`, `SPEC-017` y `SPEC-018` antes de pasar a Equipo 2 (Diseño). (Nota menor: la propiedad de texto `Spec en Git` en Notion no pudo fijarse vía MCP por una validación de nombre con espacios; la ruta exacta quedó registrada en el cuerpo de cada ficha.)

---

## 2026-12-25 — [SPEC-013..015] Implementación, Verificación Paralela y SQA en Verde (RBAC Básico — Módulo Cuentas)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura) + Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `feature/SPEC-013-015-rbac-basic` (commits trazados por spec: `SPEC-013`, `SPEC-014`, `SPEC-015` + endurecimiento de verificadores y corrección SQA)
- **Spec / Diseño**: `docs/specs/SPEC-013-.../{spec,design}.md`, `docs/specs/SPEC-014-.../{spec,design}.md`, `docs/specs/SPEC-015-.../{spec,design}.md`, `docs/adr/0001-rbac-jwt-architecture.md`
- **Cambios realizados**:
  - **BD (`sql/` & Infra)**:
    - `sql/create.sql`: agregados 3 constraints `UNIQUE` (`Profile_Email_UQ`, `Role_Name_UQ`, `Permission_Slug_UQ`) alineados 1:1 en TypeORM (`profile.entity.ts`, `role.entity.ts`, `permission.entity.ts`).
    - `sql/insert-rbac.sql`: semilla idempotente (`ON CONFLICT DO NOTHING`) con **3 roles iniciales** (`ADMIN`, `STAFF`, `PLAYER`), **24 permisos** por módulo y asignaciones `RolePermission` (24 para `ADMIN`, 15 para `STAFF`, 1 `players:read_self` para `PLAYER`).
    - `.agents/scripts/init-test-db.js`: actualizado para ejecutar `sql/insert-rbac.sql`; `.agents/workflows/verify_implementation.py`: parametrizado para leer `{design_path}` en los 3 verificadores.
  - **Backend (`api-tamanaco/`)**:
    - `SPEC-013` (`485a95d`): nuevo `AuthModule` con `bcryptjs`, `@nestjs/jwt` (`8h` configurable vía `JWT_EXPIRES_IN`, `JWT_SECRET` obligatorio), `AuthBootstrapService` idempotente leyendo `ADMIN_EMAIL`/`ADMIN_PASSWORD` desde `.env`, `POST /auth/login` (correo electrónico o cédula `IdentityDocument.docNumber`) y `GET /auth/me`; `AppModule` con SSL condicional por hostname (`localhost`/`127.0.0.1`); `api-tamanaco/.env.example`.
    - `SPEC-014` (`40d042c`, `944a155`, `b8342ef`): `JwtAuthGuard` y `PermissionsGuard` registrados globalmente (`APP_GUARD`), decoradores `@Public()`, `@RequirePermissions()`, `@RequireAnyPermission()` y `@CurrentUser()`; matriz de permisos aplicada a los **8 controladores existentes** (`players`, `payments`, `products`, `tournaments`, `tennis-categories`, `ranking`, `clubs`, `place`) con regla de autoservicio `players:read_self` en `GET /players/:id`; y `AccountsController`/`AccountsService` (`GET /accounts/profiles`, `GET /accounts/roles`, `POST /accounts/profiles` en modo Admin/Staff sin `Player` o activación de `Player` existente, `PUT /accounts/profiles/:id/roles` con protección anti-lockout).
    - Pruebas backend: `auth.service.spec.ts`, `auth-bootstrap.service.spec.ts`, `jwt-auth.guard.spec.ts`, `permissions.guard.spec.ts`, `accounts.service.spec.ts`, actualización de `players.controller.spec.ts`, actualización de `test/players.e2e-spec.ts` y nueva suite `test/auth-rbac.e2e-spec.ts`.
  - **Frontend (`front-tamanaco/`)**:
    - `SPEC-015` (`5db8bd2`, `944a155`, `b8342ef`): `auth.model.ts`, `AuthService` con Signals y persistencia `localStorage` SSR-safe (`isPlatformBrowser`), `authInterceptor` funcional (match estricto de origen API, header `Bearer` y manejo `401` preservando `returnUrl`), guards `authGuard`/`authChildGuard`/`guestGuard`/`permissionGuard` protegiendo `/auth/login` y `/backoffice/**`, `Login` reactivo (**Correo o Cédula** + **Contraseña**, sanitización de `returnUrl`, bloqueo a `PLAYER`), `BackofficeSidebar` dinámico con nombre/rol real, logout funcional y visibilidad por permisos.
    - Pruebas frontend Vitest: `auth.service.spec.ts`, `auth.interceptor.spec.ts`, `auth.guard.spec.ts`, `login.spec.ts`, `backoffice-sidebar.spec.ts`.
  - **Notion**: las 3 fichas (`SPEC-013`, `SPEC-014`, `SPEC-015`) movidas a `Listo para Despliegue`.
- **Decisiones tomadas**: ADR-0001 aceptado (`bcryptjs` + `@nestjs/jwt` + `APP_GUARD` con revalidación en BD + `localStorage` SSR-safe); snapshot de cambios locales previos de `payments`/`finances` preservado en commit aislado `0512a5b` antes de los commits RBAC.
- **Verificación y SQA**:
  - **Verificadores Paralelos Solo-Lectura**: **Ronda 1: `PASS` global (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`, `0` bloqueantes)** + endurecimiento aplicado sobre warnings no bloqueantes.
  - **SQA Estático + Dinámico**: Ronda 1 detectó 1 defecto en `accounts.service.ts:297` (línea sobrante de `hashPassword` en `updateProfileRoles`) → corregido (`b8342ef`) → **Ronda 2: `PASS` global (`Static: PASS`, `Dynamic: PASS`, `nest build`: 0, `verify-schema-sync`: 38/38 y 51/51, `tsc --noEmit`: 0, `ng build --configuration development`: 0 con 3 rutas prerenderizadas, Backend Jest `8/8` suites `45/45` tests, Frontend Vitest Auth `5/5` suites `19/19` tests)**.
- **Pendientes / Bloqueos**: Docker Desktop apagado en host local (las suites E2E `test/auth-rbac.e2e-spec.ts` y `test/players.e2e-spec.ts` están listas para correr en CI o al levantar `docker-compose.test.yml`). Para activar en entorno dev (Neon): aplicar los 3 constraints `UNIQUE` y `sql/insert-rbac.sql`, y definir `JWT_SECRET`, `ADMIN_EMAIL` y `ADMIN_PASSWORD` en `api-tamanaco/.env`.

---

## 2026-12-25 — [DESIGN-013..015] Diseño Técnico y ADR-0001 de RBAC Básico (Pendiente Gate 2)
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación de diseño antes de Gate 2)
- **Spec / Diseño**: `docs/specs/SPEC-013-.../design.md`, `docs/specs/SPEC-014-.../design.md`, `docs/specs/SPEC-015-.../design.md`, `docs/adr/0001-rbac-jwt-architecture.md`
- **Cambios realizados**:
  - **ADR-0001**: documentada la arquitectura JWT Bearer (`8h`) + `bcryptjs` + `APP_GUARD` *secure-by-default* con revalidación en BD + `sql/insert-rbac.sql` + bootstrap Admin desde `.env` + Angular 21 Signals SSR-safe.
  - **Diseño `SPEC-013`**: 3 constraints `UNIQUE` en `sql/create.sql` (`Profile.Email_EmailKey`, `Role.roleName`, `Permission.slug`), semilla idempotente `sql/insert-rbac.sql` (3 roles: `ADMIN`, `STAFF`, `PLAYER` + 24 permisos), actualización de `init-test-db.js` y `AppModule` SSL condicional para `localhost`, `AuthModule` con `POST /auth/login` (correo o cédula) y `GET /auth/me`.
  - **Diseño `SPEC-014`**: `JwtAuthGuard`, `PermissionsGuard`, `@Public()`, `@RequirePermissions()`, `@RequireAnyPermission()`, `@CurrentUser()`, matriz completa de permisos aplicada a los 8 controladores existentes + API `AccountsController` (`GET /accounts/profiles`, `GET /accounts/roles`, `POST /accounts/profiles` en modo Admin/Staff sin `Player` o activación de `Player`, `PUT /accounts/profiles/:id/roles` con protección anti-lockout).
  - **Diseño `SPEC-015`**: `AuthService` con Signals y `localStorage` SSR-safe, `authInterceptor`, `authGuard`/`guestGuard`/`permissionGuard`, `Login` reactivo (Correo o Cédula) con sanitización de `returnUrl` y bloqueo a `PLAYER`, y `BackofficeSidebar` dinámico con logout real y visibilidad por permisos.
  - **Notion**: las 3 fichas actualizadas a estado `Pendiente Gate 2`.
- **Decisiones tomadas**: ejecutar en 1 rama feature (`feature/SPEC-013-015-rbac-basic`) con commits convencionales trazables por spec (`SPEC-013` → `SPEC-014` → `SPEC-015`), seguido de Verificadores paralelos y SQA.
- **Verificación y SQA**: contratos verificados contra los 8 controladores actuales de `api-tamanaco`, `verify-schema-sync.js`, `app.routes.ts` y `backoffice-sidebar`.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** antes de iniciar Equipo 3 (Implementación).

---

## 2026-12-25 — [SPEC-013..015] Análisis de Requisitos de RBAC Básico (Módulo Cuentas — Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de specs antes de Gate 1)
- **Spec / Diseño**: `docs/specs/SPEC-013-rbac-schema-seeds-and-auth-backend/spec.md`, `docs/specs/SPEC-014-rbac-guards-permissions-and-accounts-api/spec.md`, `docs/specs/SPEC-015-frontend-auth-session-interceptor-and-guards/spec.md`
- **Cambios realizados**:
  - **Notion**: creadas 3 fichas (`SPEC-013`, `SPEC-014`, `SPEC-015`) en *Requisitos y Prototipos por Módulo* (`Módulo: Cuentas`, `Prioridad: Alta`, `Estado: Pendiente Gate 1`).
  - **Git (`docs/specs/`)**: redactados los 3 contratos espejo `spec.md` con reglas de negocio, matriz de roles/permisos, vinculación `Profile ↔ Player` / Admin sin `Player` y criterios *Given / When / Then*.
- **Decisiones tomadas** (confirmadas con Product Owner):
  - Login por **correo electrónico** (`Email.address`) o **cédula** (`IdentityDocument.docNumber` para jugadores con `Profile` vinculado).
  - **3 roles iniciales**: `ADMIN` (acceso total + `backoffice:access`), `STAFF` (`backoffice:access`, CRUD operativo en jugadores/torneos/partidos y solo lectura en pagos/categorías, sin gestión de cuentas) y `PLAYER` (solo su propia información vía `players:read_self` y `GET /auth/me`, sin acceso al backoffice), sobre catálogo extensible de 24 permisos por módulo.
  - **JWT Access Token** (`Authorization: Bearer`, expiración `8h` configurable) almacenado en `localStorage` (SSR-safe), sin refresh token en esta fase.
  - Semilla SQL idempotente `sql/insert-rbac.sql` + **Bootstrap idempotente en NestJS** leyendo `ADMIN_EMAIL` / `ADMIN_PASSWORD` desde `.env` (sin secretos en Git).
  - Agregar 3 restricciones `UNIQUE` en `sql/create.sql`: `Profile(Email_EmailKey)`, `Role(roleName)` y `Permission(slug)`.
  - API de gestión de cuentas (`POST /accounts/profiles`, `GET /accounts/profiles`, `GET /accounts/roles`, `PUT /accounts/profiles/:id/roles`) incluida en Backend; pantalla CRUD de cuentas en Frontend diferida a una iteración posterior.
- **Verificación y SQA**: 3/3 fichas creadas en Notion y 3/3 contratos `spec.md` sincronizados bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** sobre `SPEC-013`, `SPEC-014` y `SPEC-015` antes de pasar a Equipo 2 (Diseño).

---

## 2026-12-25 — [SPEC-001..012] Implementación, Verificación Paralela y SQA en Verde (Módulo Jugadores — 2 Bloques)
- **Equipo / Fase**: Equipo 3 (Implementación + Verificadores solo-lectura) + Equipo 4 (SQA Estático y Dinámico)
- **Rama / PR**: `fix/SPEC-001-012-players-fixes` (17 commits trazados, 1 por cada `SPEC-XXX` + dependencias `SYNC-001` + correcciones de Verificadores y SQA)
- **Spec / Diseño**: `docs/specs/DESIGN-BLOCK-1-players-backend.md`, `docs/specs/DESIGN-BLOCK-2-players-frontend.md`, `docs/specs/SPEC-001`..`SPEC-012`
- **Cambios realizados**:
  - **Bloque 1 Backend (`SPEC-001` a `SPEC-006`)**:
    - `SPEC-001` (`151fa24`): `PlayerTennisCategory` tipado con `rankingPosition: 0`, `lastUpdate: new Date()` y deduplicación.
    - `SPEC-002` (`01f9d7c`): creación atómica de `Account` (1:1) y `PlayerStatus` inicial (`Al día`) en `POST /players`.
    - `SPEC-003` (`7846830`, `d9acbf4`): clases DTO con `class-validator` (`@IsDate()` en `birthday`), `ValidationPipe` movido antes de `app.listen()` en `main.ts`, mapeo PG `23505`→`409` y `23503`/`23502`/`22P02`→`400`.
    - `SPEC-004` (`f68351b`, `d9acbf4`): `PATCH /players/:id` transaccional (`sex`, rechazo de `null` en campos `NOT NULL`, sincronización de relaciones preservando `rankingPosition` y retorno de `findById(id)`).
    - `SPEC-005` (`78284a8`): `DELETE /players/:id` devuelve `404` si no existe.
    - `SPEC-006` (`0ae5a17`): `GET /players/details` incluye `playerStatus.status` y `account`; `GET /players/:id` incluye `account`, `place.place.place` y `tennisCategory.ranking`.
  - **Bloque 2 Frontend (`SPEC-007` a `SPEC-012`)**:
    - `SPEC-011` (`f80fb03`, `f524b3d`): `Player` model alineado a relaciones reales del backend, `@empty` en bucle de filas de `PlayersTable`, `pageSize: 10`.
    - `SPEC-010` (`9413a79`): eliminado `import { Router } from 'express'`, `playersCount`/`clubsCount` únicos con `computed()`, estados de carga y error con reintento.
    - `SPEC-008` (`c0f293b`): `withComponentInputBinding()` en `app.config.ts` y carga real desde API en `DetailsPlayer`.
    - `SPEC-007` (`27da7dc`, `addb37a`): `DetailsPlayer` protegido contra `null`, foto real con avatar fallback y ficha completa (incluyendo jerarquía de ubicación y ranking).
    - `SPEC-009` (`c7627d1`, `addb37a`): acciones Editar/Eliminar conectadas (typo `"Elimar"` corregido), modo edición con precarga de cascadas en `CreatePlayers`/`PlayerCreateForm`, `Validators.required`+`maxLength` en `phones[*].areaCode` y eliminada ruta errónea `tournaments/new -> CreatePlayers`.
    - `SPEC-012` (`8044490`): `backoffice/**` con `RenderMode.Client` en `app.routes.server.ts` (`ng build` en verde).
  - **Pruebas y workflows**: calibrados `max_tokens` y `dev..HEAD` en `verify_implementation.py` y `run_sqa_pipeline.py`; agregadas suites `players.service.spec.ts`, `player.repository.spec.ts`, `players.controller.spec.ts` y `test/players.e2e-spec.ts` (`6bfdc23`).
  - **Notion**: las 12 fichas movidas a `Listo para Despliegue`.
- **Verificación y SQA**:
  - **Verificadores Paralelos Solo-Lectura**: Ronda 1 detectó 4 bloqueantes (`@IsDate`, `null` en `PATCH`, `email.model.ts` unstaged, `areaCode` required) → corregidos → **Ronda 2: `PASS` global (`DB: PASS`, `Backend: PASS`, `Frontend: PASS`)**.
  - **SQA Estático + Dinámico**: Ronda 1 `Static: PASS`, `Dynamic: FAIL` (brechas de tests) → agregadas 3 suites + E2E → **Ronda 2: `PASS` global (`Static: PASS`, `Dynamic: PASS`, `3/3` suites, `19/19` tests, `nest build`: 0, `tsc`: 0, `ng build`: 0, `verify-schema-sync`: 38/38 y 51/51)**.
- **Pendientes / Bloqueos**: Docker Desktop apagado en host local (pruebas E2E `test/players.e2e-spec.ts` listas para correr al levantar `docker-compose.test.yml` o en GitHub Actions CI). Siguiente paso acordado: plan de **RBAC básico**.

---

## 2026-12-25 — [DESIGN-BLOCK-1 & 2] Diseño Técnico de Corrección de Jugadores (`SPEC-001` a `SPEC-012`) — Pendiente Gate 2
- **Equipo / Fase**: Equipo 2 — Diseño y Arquitectura (`team-2-design`)
- **Rama / PR**: `dev` (documentación de diseño antes de Gate 2)
- **Spec / Diseño**: `docs/specs/DESIGN-BLOCK-1-players-backend.md` y `docs/specs/DESIGN-BLOCK-2-players-frontend.md`
- **Cambios realizados**:
  - **Diseño Bloque 1 (`SPEC-001..006`)**: flujo transaccional de `POST`/`PATCH /players`, DTOs `class-validator`, corrección de `ValidationPipe` antes de `app.listen()` en `main.ts`, mapeo `23505`→`409`/`23503`→`400`, alta automática de `Account` y `PlayerStatus`, `DELETE` con `404` y carga de `playerStatus`/`account`.
  - **Diseño Bloque 2 (`SPEC-007..012`)**: activación de `withComponentInputBinding()` en `app.config.ts`, alineación 1:1 de `Player` model, corrección de `@empty`/`pageSize`, `ManagePlayers` sin `express` y clubes únicos con `computed()`, `DetailsPlayer` completo sin crash, modo edición/eliminación y `RenderMode.Client` para `backoffice/**`.
  - **Notion**: las 12 fichas actualizadas a estado `Pendiente Gate 2`.
- **Decisiones tomadas**: ejecutar en 2 bloques ordenados (Backend → Frontend) manteniendo 1 commit convencional trazado por cada `SPEC-XXX`.
- **Verificación y SQA**: diseños verificados contra `main.ts`, `app.config.ts`, `sql/create.sql` y componentes actuales.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 2** antes de iniciar Equipo 3 (Implementación).

---

## 2026-12-25 — [SPEC-001..012] Especificación individual por fallo del Módulo de Jugadores (Pendiente Gate 1)
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos (`team-1-requirements`)
- **Rama / PR**: `dev` (documentación de specs antes de Gate 1)
- **Spec / Diseño**: `docs/specs/SPEC-001-.../spec.md` hasta `docs/specs/SPEC-012-.../spec.md` + fichas en Notion
- **Cambios realizados**:
  - **Notion**: creadas 12 fichas individuales (`SPEC-001` a `SPEC-012`) en la BD *Requisitos y Prototipos por Módulo* (`Módulo: Cuentas`, `Estado: Pendiente Gate 1`) y vinculadas desde la ficha maestra de `Cuentas`.
  - **Git (`docs/specs/`)**: creados los 12 contratos técnicos espejo `spec.md` con objetivos, reglas de negocio, criterios *Given/When/Then*, alcance y enlaces a Notion.
- **Decisiones tomadas**: aislar 1 requisito por cada fallo (6 backend + 6 frontend) para canalizar y aislar pruebas/rollbacks de cada corrección; al terminar los 12 fixes, iniciar el plan de **RBAC básico**.
- **Verificación y SQA**: 12/12 fichas creadas en Notion y 12/12 archivos `spec.md` creados y enlazados bidireccionalmente.
- **Pendientes / Bloqueos**: **Esperando aprobación humana de Gate 1** sobre `SPEC-001` a `SPEC-012` antes de pasar a Equipo 2 (Diseño).

---

## 2026-12-25 — [NOTION-001] Creación de Centro de Requisitos en Notion (5 Módulos) y Auditoría del Módulo de Jugadores
- **Equipo / Fase**: Equipo 1 — Análisis de Requisitos + Auditoría de Prototipo
- **Rama / PR**: `dev`
- **Spec / Diseño**: Centro Notion (`https://app.notion.com/p/44139948fd4481d8b4b1c749e1d315ff?pvs=204`)
- **Cambios realizados**:
  - **Notion**: creada página privada *Tamanaco Tennis Management — Centro de Requisitos*, base de datos inline *Requisitos y Prototipos por Módulo* (`Cuentas`, `Pagos`, `Categorías`, `Torneos`, `Partidos`), plantilla reutilizable *Plantilla de Requisito (Prototipo de Módulo)* y las 5 fichas iniciales de prototipo.
  - **Auditoría Módulo Jugadores (Back + Front)**: documentados 12 fallos concretos (6 backend, 6 frontend) en la ficha del prototipo de `Cuentas`.
  - **Contexto**: guardados los IDs/URLs de Notion y los 5 módulos funcionales en `docs/PROJECT_CONTEXT.md`.
- **Decisiones tomadas**: estructurar el producto en 5 prototipos funcionales (`Cuentas`, `Pagos`, `Categorías`, `Torneos`, `Partidos`) empezando por consolidar `Cuentas` (Jugadores + base de Administradores).
- **Verificación y SQA**: auditoría de código sobre `api-tamanaco/src/players/` y `front-tamanaco/src/app/features/players/`; páginas y base de datos creadas y verificadas en Notion.
- **Pendientes / Bloqueos**: definir con el usuario el alcance exacto de `SPEC-001` (Prototipo de Cuentas) para pasar Gate 1.

---

## 2026-12-25 — [SETUP-002] Arquitectura de 5 Equipos de Agentes SDLC, Contexto y Bitácora
- **Equipo / Fase**: Arquitectura / Setup de Agentes
- **Rama / PR**: `dev` (pendiente de commit)
- **Spec / Diseño**: Plan aprobado de arquitectura multi-agente en Antigravity
- **Cambios realizados**:
  - **Reglas jerárquicas**: creados `AGENTS.md`, `sql/AGENTS.md`, `api-tamanaco/AGENTS.md` y `front-tamanaco/AGENTS.md`.
  - **Memoria persistente y plantillas**: creados `docs/PROJECT_CONTEXT.md`, `docs/BITACORA.md`, `docs/specs/_TEMPLATE_SPEC.md`, `docs/specs/_TEMPLATE_DESIGN.md` y `docs/adr/_TEMPLATE_ADR.md`.
  - **Skills SDLC**: creadas las 7 skills en `.agents/skills/` (`orchestrator-sdlc`, `team-1-requirements`, `team-2-design`, `team-3-implement`, `team-3-verify`, `team-4-sqa`, `team-5-deploy`).
  - **Automatización y Workflows**: creados `.agents/scripts/verify-schema-sync.js`, `.agents/scripts/init-test-db.js`, `.agents/workflows/verify_implementation.py` y `.agents/workflows/run_sqa_pipeline.py`.
  - **Infraestructura SQA y CI**: creados `docker-compose.test.yml` y `.github/workflows/ci.yml`.
- **Decisiones tomadas**:
  - Arquitectura nativa del workspace (`.agents/` + `AGENTS.md`) + `run_workflow` Python para ciclos paralelos/autónomos.
  - Requisitos híbridos: Notion + `docs/specs/` en Git; plugins oficiales de Notion y GitHub instalados.
  - 3 Quality Gates humanos (Requisitos, Diseño, Despliegue); ciclo autónomo en Implementación ↔ Verificadores solo-lectura ↔ SQA.
- **Verificación y SQA**:
  - `node .agents/scripts/verify-schema-sync.js`: PASS (`38/38` tablas, `38/38` en `drop.sql`, `51/51` FKs, `0` errores).
  - `node --check .agents/scripts/init-test-db.js`: PASS.
  - Validación de frontmatter en las 7 skills (`.agents/skills/*/SKILL.md`) y tamaño de los 4 `AGENTS.md` (`1.6–2.4 KB`): PASS.
  - Validación sintáctica Python (`ast.parse`) de `verify_implementation.py` y `run_sqa_pipeline.py`: PASS.
  - Validación YAML de `docker-compose.test.yml` y `.github/workflows/ci.yml`: PASS.
- **Pendientes / Bloqueos**: configurar cuenta/workspace de Notion para la primera feature piloto.

---

## 2026-12-25 — [SYNC-001] Auditoría ER vs BD, Refactor DDL y Sincronización 1:1 (PostgreSQL + TypeORM + Angular)
- **Equipo / Fase**: Base de Datos + Implementación + Verificación
- **Rama / PR**: `dev`
- **Spec / Diseño**: Comparación contra `docs/tamanaco_er.pdf` y decisiones confirmadas con el usuario
- **Cambios realizados**:
  - **BD (`sql/create.sql`, `sql/alter.sql`)**:
    - Consolidado `sql/create.sql` + `sql/alter.sql` como fuente única de verdad.
    - Refactorizado `Email`: reemplazados `username`, `atSymbol`, `domainName` por `address VARCHAR(255) NOT NULL UNIQUE` y `Player_profileKey` nullable (soporta perfiles admin/staff sin jugador).
    - Estandarizadas PKs simples en tablas con clave subrogada (`PlayerTennisCategory`, `RecordStatusMatch`) y agregadas restricciones `UNIQUE` en pares de FK asociativos (`PlayerClub`, `PlayerDouble`, `StageParticipation`, `PaymentAllocation`, `PlayerTennisCategory`, `RolePermission`, `ProfileRole`).
    - Agregadas restricciones `UNIQUE` 1:1 en `Account.Player_profileKey`, `Profile.Player_profileKey`, `Stats.Player_profileKey`, `Stats.Participation_parKey` y `Charge.Participation_parKey`.
    - Agregados arcos exclusivos `CHECK` (XOR) en `Charge` (`Product` vs `Participation`) y `Stats` (`Player` vs `Participation`).
    - Centralizadas las 6 FKs inline de `StageParticipation`, `RolePermission` y `ProfileRole` dentro de `sql/alter.sql` (51 FKs totales).
    - Aplicados `drop.sql` → `create.sql` → `alter.sql` → `insert-place.sql` → `insert-status.sql` en Neon PostgreSQL con resincronización de secuencias.
  - **Backend (`api-tamanaco/`)**:
    - Creadas y registradas las 15 entidades TypeORM faltantes (`Account`, `Charge`, `PaymentAllocation`, `Pitch`, `Match`, `MatchStatus`, `RecordStatusMatch`, `Set`, `PlayerMatch`, `PitchMatch`, `Profile`, `Role`, `Permission`, `RolePermission`, `ProfileRole`).
    - Sincronizadas las 23 entidades existentes y actualizados DTOs/servicios/repositorios afectados (`Email`, `Payment`, `Product`, `Player`, `Stats`).
  - **Frontend (`front-tamanaco/`)**:
    - Actualizados `email.model.ts`, `player.model.ts` y `player-create-form` para usar `address` (`type="email"`) y `place_placeKey` obligatorio.
- **Decisiones tomadas**:
  - Mantener `drop.sql` / `create.sql` / `alter.sql` / `insert-*.sql` en la versión actual (sin migraciones incrementales aún).
- **Verificación y SQA**:
  - `nest build`: PASS (0 errores).
  - Auditoría metadatos TypeORM vs DDL: **38/38 tablas**, **51/51 FKs**, **0 diferencias**.
  - `tsc -p tsconfig.app.json --noEmit` en `front-tamanaco`: PASS (0 errores).
  - Neon PostgreSQL verificado: 38 tablas, 51 FKs, 13 UNIQUE, 4 arcos CHECK, 363 lugares, 2 estados.
- **Pendientes / Bloqueos**: resolver deuda preexistente de prerenderizado SSR en rutas `:id` y corregir import de `Router` en `FinancesPlayerTable`.
