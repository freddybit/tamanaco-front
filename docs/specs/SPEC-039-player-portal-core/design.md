# [DESIGN-039] Diseño Técnico — Portal del Jugador (Core)

- **Spec asociado**: [spec.md](spec.md) (`Aprobado` Gate 1)
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-29
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: [ADR-0009](../../adr/0009-player-portal-soft-delete-and-directory-isolation.md)

---

## 1. Arquitectura General y Flujo

El Portal del Jugador opera bajo un espacio de rutas dedicado (`/portal/**`) protegido por `playerSelfGuard`, separado de `/backoffice/**`, y consume endpoints específicos con derivación estricta de identidad desde `@CurrentUser()` (Anti-IDOR) y proyecciones públicas sanitizadas en servidor.

```mermaid
flowchart LR
    subgraph UI["Angular 21 (front-tamanaco/)"]
        PL["PlayerLayout + PlayerSidebar<br/>(Desktop colapsable / Móvil drawer + 4 iconos)"]
        P1["/portal/my-tournaments<br/>/portal/tournaments"]
        P2["/portal/tournaments/:id"]
        P3["/portal/players<br/>/portal/players/:id"]
        P4["/portal/account<br/>(solo lectura, sin PDF)"]
        P5["/portal/profile<br/>(Datos + Seguridad + Baja)"]
        PL --> P1 & P2 & P3 & P4 & P5
    end

    subgraph API["NestJS 11 (api-tamanaco/)"]
        G["JwtAuthGuard + PermissionsGuard<br/>(valida isActive = true)"]
        AUTH["AuthController<br/>PATCH /auth/me/email<br/>PATCH /auth/me/password"]
        PLY["PlayersController<br/>GET/PATCH/DELETE /players/me<br/>GET /players/directory(/:id)"]
        FIN["FinancesAccountsController<br/>GET /finances/my-account/**<br/>(export PDF → 403 PLAYER)"]
        TOUR["TournamentsController<br/>GET /tournaments/portal/my<br/>GET /tournaments/portal/explore<br/>GET /tournaments/portal/:tourKey<br/>(export PDF → 403 PLAYER)"]
        STO["StorageController<br/>POST /storage/presign-upload<br/>(PLAYER: solo player-photo)"]
        G --> AUTH & PLY & FIN & TOUR & STO
    end

    subgraph DB["PostgreSQL + Neon Object Storage"]
        PG[("PostgreSQL (40 tablas, 57 FKs)<br/>Player/Profile + isActive/deletedAt<br/>32 permisos RBAC")]
        NOS[("Neon Object Storage (WebP)")]
    end

    UI -->|JWT Bearer| G
    AUTH & PLY & FIN & TOUR --> PG
    STO --> NOS
```

### Flujo de baja lógica e invalidación inmediata de JWT

```mermaid
sequenceDiagram
    participant U as Jugador (/portal/profile)
    participant API as NestJS (PlayersController / PlayersService)
    participant DB as PostgreSQL (QueryRunner)
    participant G as JwtAuthGuard

    U->>API: DELETE /players/me { currentPassword }
    API->>DB: BEGIN
    API->>DB: Cargar Profile (+addSelect hashPassword) & Player del JWT
    API->>API: bcrypt.compare(currentPassword, profile.hashPassword)
    alt Contraseña inválida
        API->>DB: ROLLBACK
        API-->>U: 401 Unauthorized ("Contraseña actual incorrecta")
    else Contraseña válida
        API->>DB: UPDATE profile SET isactive = false, deletedat = NOW()
        API->>DB: UPDATE player SET isactive = false, deletedat = NOW()
        API->>DB: COMMIT
        API-->>U: 200 OK { deactivated: true }
        Note over U: clearSession() y redirect a /auth/login
        U->>G: Cualquier request con JWT previo
        G->>DB: getActiveUserByProfileKey(sub) → isActive = false → null
        G-->>U: 401 Unauthorized
    end
```

---

## 2. Diseño de Base de Datos (`sql/`)

**Sin tablas nuevas y sin cambios destructivos** (`40` tablas, `57` FKs intactas).

### 2.1 Cambios en `sql/create.sql`
1. En `CREATE TABLE Player`:
   ```sql
   isActive       BOOLEAN   NOT NULL DEFAULT TRUE,
   deletedAt      TIMESTAMP,
   ```
   Índice parcial para acelerar búsquedas del directorio sobre jugadores activos:
   ```sql
   CREATE INDEX Player_Active_IDX ON Player (firstLastname, firstName) WHERE isActive = TRUE;
   ```
2. En `CREATE TABLE Profile`:
   ```sql
   isActive          BOOLEAN   NOT NULL DEFAULT TRUE,
   deletedAt         TIMESTAMP,
   ```

### 2.2 Cambios en `sql/alter.sql` y `sql/drop.sql`
- **Ninguno**. Se conservan las `57` FKs actuales con sus políticas `ON DELETE` (la baja lógica evita disparar `ON DELETE CASCADE` desde el portal del jugador).

### 2.3 Cambios en `sql/insert-rbac.sql` (`28 → 32` permisos)
Nuevos 4 permisos idempotentes (`ON CONFLICT (slug) DO NOTHING`):
- `('players', 'players:update_self', 'Editar únicamente su propia ficha deportiva de jugador')`
- `('players', 'players:delete_self', 'Dar de baja lógica únicamente su propio perfil y acceso')`
- `('players', 'players:read_directory', 'Consultar el directorio deportivo público de jugadores activos')`
- `('tournaments', 'tournaments:read_portal', 'Explorar torneos y consultar detalles sanitizados en modo solo lectura')`

Asignaciones:
- **`ADMIN`**: recibe automáticamente todos los **`32` permisos**.
- **`STAFF`**: mantiene sus **`16` permisos** actuales (no requiere permisos `*_self` ni `read_portal`, ya posee los permisos completos de backoffice).
- **`PLAYER`**: pasa de `3` a **`8` permisos**:
  - `players:read_self`
  - `players:update_self` *(nuevo)*
  - `players:delete_self` *(nuevo)*
  - `players:read_directory` *(nuevo)*
  - `payments:read_self`
  - `tournaments:read_self`
  - `tournaments:read_portal` *(nuevo)*
  - `storage:upload` *(acotado exclusivamente a `purpose = 'player-photo'` en `StorageService`)*

### 2.4 Script aditivo idempotente para Neon dev/prod
- Crear `sql/apply-player-portal-update.sql` (sin `drop.sql`, ejecutable múltiples veces de forma segura):
  - `ALTER TABLE player ADD COLUMN IF NOT EXISTS isactive BOOLEAN NOT NULL DEFAULT TRUE;`
  - `ALTER TABLE player ADD COLUMN IF NOT EXISTS deletedat TIMESTAMP;`
  - `ALTER TABLE profile ADD COLUMN IF NOT EXISTS isactive BOOLEAN NOT NULL DEFAULT TRUE;`
  - `ALTER TABLE profile ADD COLUMN IF NOT EXISTS deletedat TIMESTAMP;`
  - `CREATE INDEX IF NOT EXISTS Player_Active_IDX ON Player (firstLastname, firstName) WHERE isActive = TRUE;`
  - Inserción idempotente de los 4 permisos nuevos y su asignación a `ADMIN` y `PLAYER` (incluyendo `storage:upload` para `PLAYER`).

### 2.5 Impacto en entidades TypeORM
- `api-tamanaco/src/players/entities/player.entity.ts`:
  - `@Column({ name: 'isactive', type: 'boolean', default: true }) isActive!: boolean;`
  - `@Column({ name: 'deletedat', type: 'timestamp', nullable: true }) deletedAt!: Date | null;`
- `api-tamanaco/src/shared/entities/profile.entity.ts`:
  - `@Column({ name: 'isactive', type: 'boolean', default: true }) isActive!: boolean;`
  - `@Column({ name: 'deletedat', type: 'timestamp', nullable: true }) deletedAt!: Date | null;`
- Verificación obligatoria tras implementar: `node .agents/scripts/verify-schema-sync.js` → `SCHEMA_SYNC_PASS` (`40/40` tablas, `57/57` FKs, `0` errores).

---

## 3. Contratos de API Backend (`api-tamanaco/`)

### 3.1 Orden obligatorio de rutas en NestJS
- En `PlayersController`: declarar `me` y `directory` / `directory/:id` **antes** de `:id` para evitar que `ParseIntPipe` intercepte literales.
- En `TournamentsController`: declarar `portal/my`, `portal/explore`, `portal/:tourKey` y `portal/:tourKey/participants/:parKey/stats` **antes** de `:id`.

### 3.2 Tabla de Endpoints

| Método | Ruta | Auth / Permiso | Request DTO | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `PATCH` | `/auth/me/email` | Autenticado (`@Throttle` `8/min`) | `UpdateMyEmailDto` (`currentPassword`, `newEmail`) | `{ accessToken, expiresIn, user }` | `200`, `400`, `401`, `409`, `429` |
| `PATCH` | `/auth/me/password` | Autenticado (`@Throttle` `8/min`) | `UpdateMyPasswordDto` (`currentPassword`, `newPassword` `8..72`) | `{ updated: true }` | `200`, `400`, `401`, `429` |
| `GET` | `/players/me` | `players:read_self` | — (identidad de `@CurrentUser()`) | Ficha completa propia (sin `hashPassword`) | `200`, `401`, `403`, `404` |
| `PATCH` | `/players/me` | `players:update_self` | `UpdateMyPlayerProfileDto` (solo personales, doc, `place_placeKey`, `phones`, `photoOne`, `photoTwo`, `clubs`) | Ficha propia actualizada | `200`, `400`, `401`, `403`, `409` |
| `DELETE` | `/players/me` | `players:delete_self` | `DeactivateMyProfileDto` (`currentPassword`) | `{ deactivated: true }` | `200`, `400`, `401`, `403` |
| `GET` | `/players/directory` | `players:read_directory` \| `players:read` | `DirectoryQueryDto` (`search?`, `sex?`, `clubKey?`, `categoryKey?`) | `DirectoryPlayerSummaryDto[]` (solo `isActive = true`) | `200`, `400`, `401`, `403` |
| `GET` | `/players/directory/:id` | `players:read_directory` \| `players:read` | `:id` (`ParseIntPipe`) | `DirectoryPlayerDetailDto` (proyección estricta) | `200`, `401`, `403`, `404` |
| `GET` | `/clubs`, `/clubs/:clubKey` | `backoffice:access` \| `players:update_self` \| `players:read_directory` | — | `Club[]` / `Club` | `200`, `401`, `403`, `404` |
| `GET` | `/place`, `/place/parent/:parentKey`, `/place/:placeKey` | `backoffice:access` \| `players:update_self` | — | `Place[]` / `Place` | `200`, `401`, `403`, `404` |
| `POST` | `/storage/presign-upload` | `storage:upload` + dominio (`player-photo` suma `players:update_self`) | `PresignUploadDto` | `PresignUploadResponse` | `201`, `400`, `401`, `403`, `429` |
| `GET` | `/finances/my-account/statement/export` | **`payments:read`** *(bloquea `PLAYER`)* | `StatementExportQueryDto` | PDF | `200`, `401`, **`403`** |
| `GET` | `/tournaments/my-tournaments/:tourKey/stages/:stageKey/standings/export` | **`tournaments:read`** *(bloquea `PLAYER`)* | `EmptyExportQueryDto` | PDF | `200`, `401`, **`403`** |
| `GET` | `/tournaments/my-tournaments/:tourKey/global-standings/export` | **`tournaments:read`** *(bloquea `PLAYER`)* | `GlobalStandingsQueryDto` | PDF | `200`, `401`, **`403`** |
| `GET` | `/tournaments/my-tournaments/:tourKey/stages/:stageKey/bracket/export` | **`tournaments:read`** *(bloquea `PLAYER`)* | `EmptyExportQueryDto` | PDF | `200`, `401`, **`403`** |
| `GET` | `/tournaments/portal/my` | `tournaments:read_self` | — | `PortalTournamentSummaryDto[]` | `200`, `401`, `403` |
| `GET` | `/tournaments/portal/explore` | `tournaments:read_portal` | `TournamentsQueryDto` (`search?`, `status?`, `modality?`) | `PortalTournamentSummaryDto[]` | `200`, `401`, `403` |
| `GET` | `/tournaments/portal/:tourKey` | `tournaments:read_portal` \| `tournaments:read_self` \| `tournaments:read` | `:tourKey` (`ParseIntPipe`) | `PortalTournamentDetailDto` (sanitizado) | `200`, `401`, `403`, `404` |
| `GET` | `/tournaments/portal/:tourKey/participants/:parKey/stats` | `tournaments:read_portal` \| `tournaments:read_self` \| `tournaments:read` | `:tourKey`, `:parKey` (`ParseIntPipe`) | Stats sanitizadas (`docNumber: null` para terceros) | `200`, `401`, `403`, `404` |

### 3.3 Validaciones, Proyecciones y Transacciones
1. **`AuthService` y `AuthRepository`**:
   - `login()` y `getActiveUserByProfileKey(profileKey)` verifican **`profile.isActive === true && (!profile.player || profile.player.isActive === true)`**; de lo contrario, lanzan `UnauthorizedException('Cuenta desactivada o inválida')` / retornan `null` (revocación inmediata en `JwtAuthGuard`).
   - `AuthRepository.findUnlinkedPlayers()` añade `.andWhere('player.isActive = true')`.
   - `updateMyEmail(profileKey, dto)`: transacción `QueryRunner`; carga `Profile` con `addSelect('profile.hashPassword')`, verifica `currentPassword` (`bcryptjs`), normaliza `newEmail` (`trim().toLowerCase()`), verifica unicidad en `Email` (rechazo `409` si pertenece a otro usuario), actualiza/crea la fila `Email` vinculada y re-emite JWT con el nuevo correo.
   - `updateMyPassword(profileKey, dto)`: carga `Profile` con `addSelect('profile.hashPassword')`, verifica `currentPassword`, valida longitud `8..72` y persiste `bcrypt.hash(newPassword, 12)`.
2. **`PlayersService` (`PATCH /players/me`, `DELETE /players/me`, `/players/directory`)**:
   - `UpdateMyPlayerProfileDto` usa `class-validator` (`ValidationPipe({ forbidNonWhitelisted: true })`) aceptando únicamente: `firstName`, `secondName?`, `firstLastname`, `secondLastname?`, `birthday?`, `sex`, `place_placeKey?`, `photoOne?` (validada con `SAFE_MEDIA_REF_REGEX`), `photoTwo?`, `identityDocuments?` (`type`, `docNumber`), `phones?`, `clubs?` (`clubKey[]`). Cualquier campo prohibido (`tennisCategories`, `ranking`, `account`, `roles`, `status`, `emails`, `isActive`, `deletedAt`) responde `400 Bad Request`.
   - `PATCH /players/me` usa `QueryRunner` + confirmación/reemplazo transaccional de `MediaObject` (`player-photo`) con borrado `PENDING_DELETE` post-commit, reutilizando el flujo NOS de `SPEC-033`.
   - `DELETE /players/me`: transacción `QueryRunner`; verifica `currentPassword`, actualiza `profile.isActive = false, profile.deletedAt = NOW()` y `player.isActive = false, player.deletedAt = NOW()`. **Jamás** ejecuta `DELETE FROM player` ni toca `Account`/`Charge`/`Payment`/`Participation`/`Match`/`Set`/`Stats`.
   - `GET /players/directory` y `GET /players/directory/:id`: query explícita con `.where('player.isActive = true')`. Proyección estricta:
     - `profileKey`, `firstName`, `secondName`, `firstLastname`, `secondLastname`, `fullName`
     - `photoOneUrl`, `photoTwoUrl` (resueltas vía `StorageService`)
     - `sex`, **`age`** (entero calculado en UTC desde `birthday`; `null` si no hay fecha — no se expone `birthday` exacto si no es necesario)
     - `identityDocument`: `{ type, docNumber }` (aprobado por el usuario en Gate 1)
     - `clubs`: `{ clubKey, clubName }[]`
     - `tennisCategories`: `{ catKey, categoryName, rankingName, currentPosition? }[]`
     - `stats`: `{ playedMatches, wonMatches, lostMatches, setsWon, setsLost, gamesWon, gamesLost }` (sin `Stats` de finanzas)
     - **Omitidos siempre**: `emails`, `phones`, `place`, `account`, `delinquencyStatus`, `profile`, `roles`, `permissions`.
3. **`TournamentsPortalService` (o extensión en `TournamentsSelfService`)**:
   - `getMyTournamentsSummary(user)`: torneos donde `user.playerKey` tiene `Participation` (Singles o Dobles vía `playerdouble`).
   - `getExploreTournaments(user, filters)`: torneos donde `NOT EXISTS` ninguna `Participation` de `user.playerKey` (ni Singles ni Dobles).
   - `getPortalTournamentDetail(user, tourKey)`: reutiliza `StagesService.getTournamentGraph(tourKey)` y `StandingsService.getStageStandings()` / `getGlobalStandings()`, y construye `participations` **sanitizadas** (`partKey`, `label`, `players: [{ profileKey, fullName, photoUrl }]` — **sin** `delinquencyStatus`, `charges`, `tournamentAmount`, `emails`, `phones`, ni `docNumber`). Incluye `isEnrolled`, `myParticipationKey` y `myMatches` (partidos donde interviene `myParticipationKey`, vacíos si no participa).
   - `getPortalParticipantStats(user, tourKey, parKey)`: llama a `StandingsService.getParticipantTournamentStats(tourKey, parKey)` y enmascara `docNumber: null` para cualquier jugador distinto de `user.playerKey`.
4. **`StorageService`**:
   - Actualizar `PURPOSE_REQUIRED_ANY_PERMISSION['player-photo'] = ['players:create', 'players:update', 'players:update_self']`. Los demás `purpose` (`club-logo`, `tournament-*`) siguen rechazando a `PLAYER` con `403 Forbidden`.
5. **Bloqueo total de `/accounts/**`, `/products/**`, `/charges/**`, `/payments/**`**:
   - Sin cambios de relajación; permanecen protegidos por `accounts:read`/`accounts:manage` y `payments:read`/`payments:create`.
   - `GET /finances/my-account/statement/export` pasa de `@RequireAnyPermission('payments:read_self', 'payments:read')` a `@RequirePermissions('payments:read')`.
   - Los 3 endpoints PDF de `/tournaments/my-tournaments/.../export` pasan a `@RequirePermissions('tournaments:read')`.

---

## 4. Diseño Frontend (`front-tamanaco/`)

### 4.1 Rutas y SSR
- En `src/app/core/app.routes.ts`:
  - `/my-profile` → `redirectTo: 'portal/my-tournaments', pathMatch: 'full'`.
  - Nuevo árbol bajo `PlayerLayout` (`canActivate: [playerSelfGuard]`, lazy `loadComponent` en todas las rutas hijas):
    - `/portal` → `redirectTo: 'my-tournaments'`
    - `/portal/my-tournaments` → `PortalTournaments` (`data: { mode: 'my' }`, título `Mis Torneos`)
    - `/portal/tournaments` → `PortalTournaments` (`data: { mode: 'explore' }`, título `Explorar Torneos`)
    - `/portal/tournaments/:tourKey` → `PortalTournamentDetail` (título `Detalle de Torneo`)
    - `/portal/players` → `PortalDirectory` (título `Directorio de Jugadores`)
    - `/portal/players/:id` → `PortalPlayerDetail` (título `Ficha Deportiva`)
    - `/portal/account` → `PortalAccount` (título `Mi Estado de Cuenta`)
    - `/portal/profile` → `PortalProfile` (título `Mi Perfil`)
- En `src/app/core/app.routes.server.ts`: agregar `{ path: 'portal/**', renderMode: RenderMode.Client }`.
- En `public/robots.txt`: agregar `Disallow: /portal/`.
- En `login.ts` y `guest.guard.ts`: redirigir a los usuarios `PLAYER` (sin `backoffice:access`) hacia `/portal/my-tournaments`.
- En `AuthService`: mantener `canAccessSelfProfile` (revisando `players:read_self` / `payments:read_self` / `tournaments:read_self`).

### 4.2 Shell de Navegación (`PlayerLayout` + `PlayerSidebar`)
- `src/app/shared/ui/layouts/player-layout/` — réplica de estructura de `BackofficeLayout` + `BackofficeFooter`.
- `src/app/shared/ui/sidebars/player-sidebar/` — réplica visual y responsive de `BackofficeSidebar` (con presupuesto CSS `< 4.00 kB`):
  - **Desktop (`≥ 769px`)**: sidebar sticky/colapsable (`248px`/`64px`) con logo Tamanaco, cabecera de usuario (nombre + *Jugador* + *Desconectarse*), y enlaces: **Mis Torneos**, **Explorar Torneos**, **Directorio de Jugadores**, **Mi Estado de Cuenta**, **Mi Perfil y Seguridad**.
  - **Móvil (`≤ 768px`)**: header fijo superior (`.mob-header`, `58px`) + menú hamburguesa con drawer lateral (todos los enlaces + *Mi Perfil* + *Desconectarse*) + barra inferior fija (`.mob-bottom-nav`, `58px + safe-area-inset-bottom`) con **4 iconos sin texto**:
    1. Mis Torneos (`trophy`) → `/portal/my-tournaments`
    2. Explorar Torneos (`compass` — agregar SVG Lucide inline a `icon-registry.ts`) → `/portal/tournaments`
    3. Directorio (`users`) → `/portal/players`
    4. Mi Estado de Cuenta (`wallet`) → `/portal/account`

### 4.3 Modelos, Servicios y Componentes (`src/app/features/player-portal/`)
- Modelos: `src/app/shared/models/player-portal.model.ts` (`DirectoryPlayerSummary`, `DirectoryPlayerDetail`, `PortalTournamentSummary`, `PortalTournamentDetail`, `PortalParticipant`, `UpdateMyPlayerProfilePayload`, `UpdateMyEmailPayload`, `UpdateMyPasswordPayload`, `DeactivateProfilePayload`).
- Servicio: `src/app/features/player-portal/services/player-portal.service.ts` (consume `/players/me`, `/players/directory`, `/auth/me/email`, `/auth/me/password`, `/tournaments/portal/**`, `/clubs`, `/place`, y reutiliza `FinancesService.getMyStatement()` y `StorageUploadService`).
- Páginas standalone con signals, estados `loading` (`<app-skeleton>`), `empty` (`<app-empty-state>`) y `error` (`<app-error-state>`), **0 botones PDF** y `anyComponentStyle < 4.00 kB`:
  1. **`portal-tournaments`** (reutilizada en `my` y `explore` según `route.data`): barra de búsqueda/filtro de estado y modalidad, grilla responsive de tarjetas con identidad visual del torneo (`logoUrl`, `bannerUrl`, colores dinámicos `--t-p`/`--t-s`/`--t-t`) y CTA *Ver torneo*.
  2. **`portal-tournament-detail`**: hero temático compacto (con fallback de logo/banner), pestañas uniformes `.ui-tabs` (*Inscritos*, *Grupos*, *Tabla General*, *Llaves*, y *Mis Partidos* solo si `isEnrolled`), reutilizando:
     - `BracketTreeSvg` con `[readOnly]="true"` y `[showExport]="false"`.
     - `GlobalStandingsTable` (añadir input opcional `showExport = input<boolean>(true)` y `portalMode = input<boolean>(false)` para consumir stats sanitizadas y ocultar *Exportar PDF* y *Editar reglas* en el portal).
     - `ParticipantStatsModal` (añadir input opcional `portalMode = input<boolean>(false)` para consumir `/tournaments/portal/:tourKey/participants/:parKey/stats`).
  3. **`portal-directory`**: buscador, filtro de sexo/club, grilla de tarjetas compactas (avatar/foto con `img[appImgFallback]`, nombre, edad, sexo, categoría/ranking, clubes).
  4. **`portal-player-detail`**: ficha deportiva pública solo lectura (sin botones editar/borrar), exponiendo únicamente nombre, foto(s), sexo, edad calculada, documento de identidad (`type`/`docNumber`), clubes, categorías/ranking y estadísticas (`stats-grid` 2 columnas en móvil).
  5. **`portal-account`**: evolución limpia de la parte financiera de `player-self-profile`: 5 KPIs en grilla de 2 columnas (`span 2` en impar), filtros de período/fechas, pestañas *Movimientos*, *Cargos* y *Pagos aplicados*, **sin botón PDF** y **sin acciones de pago/cargo**.
  6. **`portal-profile`**: 2 pestañas `.ui-tabs` uniformes:
     - *Datos deportivos*: `ReactiveFormsModule` tipado para personales, documento, ubicación (`País/Estado/Ciudad`), teléfonos (`FormArray`), `ImageUploadField` WebP para `photoOne`/`photoTwo` (NOS `player-photo`) y selección múltiple de clubes (`clubs`); bloque separado **Categorías y Ranking (Solo lectura)**.
     - *Seguridad y baja*: formulario de cambio de correo (pide contraseña actual), formulario de cambio de contraseña (actual + nueva + confirmación) y sección de peligro con botón **Dar de baja mi perfil** que abre modal *bottom-sheet* pidiendo confirmación y contraseña actual.

### 4.4 Presupuesto CSS y Reutilización
- Toda regla común móvil (`≤ 768px`, `≤ 640px`, `≤ 480px`) se reutiliza directamente desde `src/styles.css` (KPIs 2 col + impar full-width, `.ui-tabs` 2 col, escala `<h1>`, modales *bottom-sheet*).
- Cada CSS nuevo debe mantenerse `≤ 3.5 kB` en bruto (margen seguro bajo `4.00 kB` de `angular.json`).

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)

### 5.1 Estáticas
- `node .agents/scripts/verify-schema-sync.js` → `SCHEMA_SYNC_PASS` (`40/40` tablas, `57/57` FKs, `0` errores).
- `nest build` (0 errores).
- `tsc -p tsconfig.app.json --noEmit` (0 errores).
- `ng build --configuration production` (0 errores, `0` warnings `anyComponentStyle`, rutas `/portal/**` en `RenderMode.Client`).
- Escaneo de secretos, XSS (`0` `innerHTML`/`bypassSecurityTrust`) y verificación de ausencia de botones PDF en `features/player-portal/`.

### 5.2 Unitarias e Integración HTTP (Backend — Jest)
Mapeo 1:1 con Escenarios 1–8 de `spec.md`:
- `auth-self-service.integration.spec.ts`:
  - `PATCH /auth/me/email` (contraseña incorrecta `401`, correo duplicado `409`, éxito `200` + re-login).
  - `PATCH /auth/me/password` (contraseña incorrecta `401`, `< 8` o `> 72` chars `400`, éxito `200` + hash factor `12`).
  - Usuario con `isActive = false` rechazado en `POST /auth/login` y en `JwtAuthGuard` con token previo (`401`).
- `players-portal-rbac.integration.spec.ts`:
  - `GET/PATCH /players/me` (solo campos permitidos; `tennisCategories`/`roles` → `400`; `PATCH /players/:otroId` → `403`).
  - `DELETE /players/me` (baja lógica: preserva `Account`/`Charge`/`Payment`/`Participation`, marca `isActive = false` en `Player` y `Profile`, excluye de `/players/directory`).
  - `GET /players/directory` y `/players/directory/:id` (expone `identityDocument` y `age`; **assert negativo**: `emails`, `phones`, `account`, `delinquencyStatus`, `roles` son `undefined`).
  - Bloqueo `403` de `PLAYER` en `GET /accounts/profiles`.
- `payments-portal-isolation.integration.spec.ts`:
  - `PLAYER` accede a `GET /finances/my-account` y `/statement` (`200`); **bloqueado (`403`)** en `/finances/my-account/statement/export`, `/products`, `/charges`, `/payments`, `/finances/accounts/:otroId`; `?playerKey=999` → `400`.
- `tournaments-portal-rbac.integration.spec.ts`:
  - `/tournaments/portal/my` vs `/tournaments/portal/explore` mutuamente excluyentes.
  - `/tournaments/portal/:tourKey` omite `delinquencyStatus`, `charges`, `tournamentAmount`, `emails`, `phones` y `docNumber` de otros inscritos.
  - Los 3 endpoints `/tournaments/my-tournaments/:tourKey/.../export` retornan `403` para `PLAYER`.
- `storage.service.spec.ts`: `PLAYER` puede firmar `player-photo` (`201`) y recibe `403` en `tournament-banner`.

### 5.3 Unitarias (Frontend — Vitest)
- `player-sidebar.spec.ts`: render desktop + móvil (4 iconos exactos, drawer, backdrop, `Escape`, `logout`).
- `portal-profile.spec.ts`: validación de formularios, categorías solo lectura, flujo de baja lógica con confirmación.
- `portal-directory.spec.ts` / `portal-player-detail.spec.ts`: búsqueda, filtros y ausencia de datos privados/finanzas.
- `portal-account.spec.ts`: render de movimientos/cargos/pagos sin botón PDF ni acciones de pago/cargo.
- `portal-tournaments.spec.ts` / `portal-tournament-detail.spec.ts`: separación `my`/`explore`, render solo lectura de inscritos/tablas/llaves/mis partidos y **0 botones PDF**.
- Actualización de `auth.service.spec.ts` y `login.spec.ts` (redirect `PLAYER` → `/portal/my-tournaments`).

### 5.4 E2E (cuando `DATABASE_URL_TEST`/Docker esté disponible)
- Flujo completo con usuario `PLAYER`: login → editar perfil → directorio → cuenta (sin PDF) → Mis Torneos / Explorar Torneos (sin PDF) → intentos `403` a `/accounts` y PDFs → baja lógica → re-login fallido + verificación en BD de historial preservado.

---

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md`, `AGENTS.md` y reglas de `sql/`, `api-tamanaco/` y `front-tamanaco/`.
- [x] Contratos BD ↔ TypeORM ↔ API ↔ Angular 100% consistentes (incl. `ADR-0009`).
- [x] Aislamiento RBAC, Anti-IDOR, baja lógica y bloqueo de PDFs (`Finanzas` y `Torneos`) diseñados en backend y frontend.
- [x] **Aprobado por el usuario (Gate 2)** — aprobado el 2026-12-29 para crear `feature/SPEC-039-player-portal-core` e iniciar Equipo 3 (`team-3-implement`).
