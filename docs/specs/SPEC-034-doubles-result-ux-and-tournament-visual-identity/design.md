# [DESIGN-034] Diseño Técnico — Claridad de Registro de Resultados en Dobles/Singles, Identidad Visual NOS y Paleta de Colores del Torneo

- **Spec asociado**: [spec.md](spec.md) (`docs/specs/SPEC-034-doubles-result-ux-and-tournament-visual-identity/spec.md`)
- **Estado**: `Listo para Despliegue` (Gate 2 aprobado el 2026-12-28; Verificadores y SQA `PASS`)
- **Fecha**: 2026-12-28
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**:
  - [ADR-0003](../../adr/0003-tournaments-dag-engine-and-bracket-architecture.md) (Motor DAG de Torneos)
  - [ADR-0007](../../adr/0007-frontend-design-system-and-inline-lucide-icons.md) (Sistema `.ui-*` e iconos `<app-icon>`)
  - [ADR-0008](../../adr/0008-object-storage-port-and-transactional-media-lifecycle.md) (`ObjectStoragePort` y ciclo de vida `MediaObject`)

---

## 1. Arquitectura General y Flujo

`SPEC-034` extiende el módulo de Torneos sin introducir nuevas tablas ni permisos RBAC (se mantienen **40 tablas, 57 FKs y 28 permisos**). Reutiliza íntegramente la arquitectura desacoplada de **Neon Object Storage (NOS)** de `SPEC-033` y el sistema de diseño `.ui-*` de `SPEC-030`.

```mermaid
sequenceDiagram
    actor Org as Organizador (ADMIN/STAFF)
    participant UI as Angular UI (ManageTournaments / MatchResultModal)
    participant StorAPI as NestJS StorageController / StorageService
    participant NOS as Neon Object Storage (S3 API)
    participant TourAPI as NestJS TournamentsService / MatchesService
    participant DB as PostgreSQL

    Note over Org,DB: Flujo A — Subida WebP e Identidad Visual del Torneo
    Org->>UI: Selecciona Logo / Banner / Patrocinante
    UI->>UI: compressImageToWebp (max 1200px, q=0.80, <=2MB)
    UI->>StorAPI: POST /storage/presign-upload (purpose, image/webp, fileSize)
    StorAPI->>DB: Valida cuota PENDING (<=10) e inserta MediaObject (PENDING)
    StorAPI-->>UI: { objectKey, uploadUrl, publicUrl, expiresIn }
    UI->>NOS: HTTPS PUT uploadUrl (HttpBackend, SIN JWT)
    NOS-->>UI: 200 OK
    Org->>UI: Guarda Torneo (logo, banner?, sponsorImage?, colores #RRGGBB)
    UI->>TourAPI: POST /tournaments o PATCH /tournaments/:id
    TourAPI->>DB: BEGIN -> INSERT/UPDATE Tournament -> PENDING->CONFIRMED -> prev->PENDING_DELETE -> COMMIT
    TourAPI->>NOS: deleteObjectsBestEffort (solo post-commit)
    TourAPI-->>UI: Torneo con *Url resueltos y colores normalizados

    Note over Org,DB: Flujo B — Registro de Resultado en Dobles / Singles
    Org->>UI: Abre MatchResultModal (Slot 1 vs Slot 2 explícitos)
    UI->>UI: Preview ganador en vivo (COMPLETED) o tarjeta radio (WO/RET)
    UI->>TourAPI: PUT /tournaments/:tourKey/matches/:matchKey/result
    TourAPI->>DB: BEGIN -> Lock Match -> ProgressionService (XOR double/player) -> Replace Sets -> UPDATE Match (escalar) -> RecordStatusMatch -> COMMIT
    TourAPI-->>UI: Resultado y partidos propagados
```

---

## 2. Diseño de Base de Datos (`sql/`)

Se mantienen **40 tablas, 57 FKs y 28 permisos RBAC**. No se requieren cambios en `sql/alter.sql`, `sql/drop.sql` ni `sql/insert-rbac.sql`.

### 2.1 Cambios en `sql/create.sql`

#### Tabla `Tournament` (+6 columnas y 3 `CHECK` de color)
| Columna | Tipo PostgreSQL | Default | Nulabilidad | Restricciones |
| :--- | :--- | :--- | :--- | :--- |
| `logo` | `TEXT` | `'/images/logos/tamanaco-logo.png'` | `NOT NULL` | Obligatorio en nuevos torneos; fallback institucional para backfill |
| `banner` | `TEXT` | `NULL` | `NULL` | Opcional (`objectKey` relativo o URL/ruta legada) |
| `sponsorImage` | `TEXT` | `NULL` | `NULL` | Opcional (solo imagen WebP; sin texto ni URL externa) |
| `primaryColor` | `VARCHAR(7)` | `'#041162'` | `NOT NULL` | `Tournament_PrimaryColor_Check`: `primaryColor ~ '^#[0-9A-Fa-f]{6}$'` |
| `secondaryColor` | `VARCHAR(7)` | `NULL` | `NULL` | `Tournament_SecondaryColor_Check`: `secondaryColor IS NULL OR secondaryColor ~ '^#[0-9A-Fa-f]{6}$'` |
| `tertiaryColor` | `VARCHAR(7)` | `NULL` | `NULL` | `Tournament_TertiaryColor_Check`: `tertiaryColor IS NULL OR tertiaryColor ~ '^#[0-9A-Fa-f]{6}$'` |

*(Las 3 columnas de imagen son `TEXT`, idéntico a `Player.photoOne`/`Player.photoTwo`, por decisión del Product Owner).*

#### Tabla `MediaObject` (ampliación de `MediaObject_Purpose_Check`)
```sql
CONSTRAINT MediaObject_Purpose_Check CHECK (
    purpose IN (
        'player-photo',
        'club-logo',
        'tournament-cover',
        'tournament-logo',
        'tournament-banner',
        'tournament-sponsor'
    )
)
```
Se conserva `'tournament-cover'` para compatibilidad hacia atrás con registros o clientes existentes.

### 2.2 Script SQL Aditivo e Idempotente (sin `drop.sql`)

- **`sql/apply-tournament-identity-update.sql`**:
  1. `ALTER TABLE Tournament ADD COLUMN IF NOT EXISTS` para las 6 columnas con defaults seguros (`logo TEXT DEFAULT '/images/logos/tamanaco-logo.png' NOT NULL`, `banner TEXT`, `sponsorImage TEXT`, `primaryColor VARCHAR(7) DEFAULT '#041162' NOT NULL`, `secondaryColor VARCHAR(7)`, `tertiaryColor VARCHAR(7)`).
  2. Backfill defensivo idempotente:
     - `UPDATE Tournament SET logo = '/images/logos/tamanaco-logo.png' WHERE logo IS NULL OR btrim(logo) = '';`
     - `UPDATE Tournament SET primaryColor = '#041162' WHERE primaryColor IS NULL OR primaryColor !~ '^#[0-9A-Fa-f]{6}$';`
  3. Bloque `DO $$`: agrega `tournament_primarycolor_check`, `tournament_secondarycolor_check` y `tournament_tertiarycolor_check` solo si no existen; actualiza `mediaobject_purpose_check` (`DROP CONSTRAINT IF EXISTS` + `ADD CONSTRAINT` con los 6 propósitos) solo si la definición actual no contiene los nuevos valores.
- **`.agents/scripts/apply-tournament-identity-db.js`**: ejecutor siguiendo el patrón exacto de `apply-media-object-db.js` (soporta `DATABASE_URL` y `--target=test`, envuelve en `BEGIN/COMMIT/ROLLBACK`, y verifica columnas, defaults y constraints post-commit).

### 2.3 Impacto en Entidades TypeORM

- **`api-tamanaco/src/tournaments/entities/tournament.entity.ts`**:
  - Agregar `@Check(...)` para `tournament_primarycolor_check`, `tournament_secondarycolor_check` y `tournament_tertiarycolor_check`.
  - Agregar columnas con nombres exactos en minúsculas para `verify-schema-sync.js`:
    - `logo` (`name: 'logo', type: 'text', default: '/images/logos/tamanaco-logo.png'`)
    - `banner` (`name: 'banner', type: 'text', nullable: true`)
    - `sponsorImage` (`name: 'sponsorimage', type: 'text', nullable: true`)
    - `primaryColor` (`name: 'primarycolor', type: 'varchar', length: 7, default: '#041162'`)
    - `secondaryColor` (`name: 'secondarycolor', type: 'varchar', length: 7, nullable: true`)
    - `tertiaryColor` (`name: 'tertiarycolor', type: 'varchar', length: 7, nullable: true`)
- **`api-tamanaco/src/storage/entities/media-object.entity.ts`**:
  - Extender `MediaPurpose`: `'player-photo' | 'club-logo' | 'tournament-cover' | 'tournament-logo' | 'tournament-banner' | 'tournament-sponsor'`.
  - Actualizar `@Check('mediaobject_purpose_check', ...)`.

---

## 3. Contratos de API Backend (`api-tamanaco/`)

### 3.1 Endpoints Impactados

| Método | Ruta | Auth / Permiso | Cambios de Request DTO | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/storage/presign-upload` | `storage:upload` + (`tournaments:create` \| `tournaments:update`) | Admite `tournament-logo`, `tournament-banner`, `tournament-sponsor` | `{ mediaKey, objectKey, uploadUrl, publicUrl, contentType, expiresIn }` | `201`, `400`, `401`, `403`, `429`, `503` |
| `POST` | `/tournaments` | `tournaments:create` | `CreateTournamentDto` (+ `logo` requerido, `banner?`, `sponsorImage?`, `primaryColor?` default `#041162`, `secondaryColor?`, `tertiaryColor?`) | `TournamentDetail` con `*Url` resueltos | `201`, `400`, `401`, `403`, `409` |
| `GET` | `/tournaments` | `tournaments:read` | Sin cambios en query | `TournamentSummary[]` con `logo`/`banner`/`sponsorImage`, `*Url` y 3 colores | `200`, `401`, `403` |
| `GET` | `/tournaments/:id` | `tournaments:read` | Sin cambios | `TournamentDetail` con `*Url` y 3 colores | `200`, `401`, `403`, `404` |
| `PATCH` | `/tournaments/:id` | `tournaments:update` | `UpdateTournamentDto` (rechaza `logo: null`/`""` y `primaryColor: null`/`""`; permite `banner: null`, `sponsorImage: null`, `secondaryColor: null`, `tertiaryColor: null`) | `TournamentDetail` con `*Url` y 3 colores | `200`, `400`, `401`, `403`, `404`, `409` |
| `DELETE` | `/tournaments/:id` | `tournaments:delete` | Sin cambios | `{ message }` (+ limpieza post-commit NOS de claves gestionadas) | `200`, `401`, `403`, `404`, `409` |
| `GET` | `/tournaments/my-tournaments` | `tournaments:read_self` | Sin cambios | `PlayerTournamentView[]` (+ `logoUrl`, `bannerUrl`, `sponsorImageUrl`, 3 colores) | `200`, `401`, `403` |
| `PUT` | `/tournaments/:tourKey/matches/:matchKey/result` | `matches:update` | Sin cambios de contrato (`RecordMatchResultDto`) | Resultado actualizado usando `update()` escalar en `Match` | `200`, `400`, `401`, `403`, `404`, `409` |
| `PATCH` | `/tournaments/:tourKey/matches/:matchKey/status` | `matches:update` | Sin cambios (`UpdateMatchStatusDto`) | Estado actualizado usando `update()` escalar en `Match` | `200`, `400`, `401`, `403`, `404`, `409` |

### 3.2 `StorageService` (`src/storage/`)

- **`PURPOSE_PREFIX_MAP`**:
  - `'tournament-logo': 'tournaments/logos'`
  - `'tournament-banner': 'tournaments/banners'`
  - `'tournament-sponsor': 'tournaments/sponsors'`
- **`PURPOSE_REQUIRED_ANY_PERMISSION`**:
  - Los 3 nuevos propósitos exigen `['tournaments:create', 'tournaments:update']` (además del permiso base `storage:upload` en el controlador; `ADMIN` siempre autorizado).
- **`ALLOWED_MEDIA_PURPOSES`** (`presign-upload.dto.ts`): incluir los 3 nuevos valores.
- **Guarda crítica para assets locales institucionales**:
  - En `isManagedObjectKey(value)`: devolver `false` cuando `trimmed.startsWith('/')` (ej. `/images/logos/tamanaco-logo.png`), además de `http(s)://` y `data:image/`, para que el logo de backfill jamás se envíe a `confirmObjectWithRunner` ni a `DeleteObject` en NOS.
  - En `resolvePublicUrl(value)`: si `trimmed.startsWith('/')`, devolver `trimmed` tal cual sin anteponer `STORAGE_PUBLIC_BASE_URL`.

### 3.3 DTOs (`CreateTournamentDto` y `UpdateTournamentDto`)

- Helper compartido `normalizeOptionalTrimmed(v)` (`""` / solo espacios → `null`, string → `.trim()`) y `normalizeHexColorValue(v)` (`""` → `null`, string → `.trim().toUpperCase()`).
- **`logo`**:
  - `CreateTournamentDto`: `@Transform(trim)` + `@IsString()` + `@IsNotEmpty()` + `@MaxLength(500)`.
  - `UpdateTournamentDto`: `@ValidateIf((o) => o.logo !== undefined)` + `@Transform(trim)` + `@IsString()` + `@IsNotEmpty()` + `@MaxLength(500)` (rechaza explícitamente `logo: null` o `""` con `400`).
- **`banner` / `sponsorImage`**:
  - `@IsOptional()` + `@Transform(normalizeOptionalTrimmed)` + `@IsString()` + `@MaxLength(500)` (aceptan `null` en `PATCH` para limpiar).
- **`primaryColor`**:
  - `CreateTournamentDto`: `@ValidateIf((o) => o.primaryColor !== undefined)` + `@Transform(normalizeHex)` + `@IsString()` + `@Matches(/^#[0-9A-F]{6}$/)`. Si se omite (`undefined`), el servicio aplica `'#041162'`. Si llega `null` o `""`, devuelve `400`.
  - `UpdateTournamentDto`: `@ValidateIf((o) => o.primaryColor !== undefined)` + `@Transform(normalizeHex)` + `@IsString()` + `@Matches(/^#[0-9A-F]{6}$/)` (rechaza `null`/`""`/inválidos con `400`).
- **`secondaryColor` / `tertiaryColor`**:
  - `@IsOptional()` + `@Transform(normalizeHexOrNull)` + `@IsString()` + `@Matches(/^#[0-9A-F]{6}$/)` (permiten `null` para limpiar).

### 3.4 `TournamentsModule`, `TournamentsService` y `TournamentsSelfService`

- `TournamentsModule` importa `StorageModule`.
- `TournamentsController` inyecta `@CurrentUser() user: AuthUserDto` en `create()` y `update()` y lo pasa a `TournamentsService`.
- **`TournamentsService`** (inyecta `DataSource` y `@Optional() StorageService` siguiendo `PlayersService`):
  - **`create(dto, actor)`**: transacción `QueryRunner` → persiste `Tournament` → por cada campo con clave gestionada (`logo` → `'tournament-logo'`, `banner` → `'tournament-banner'`, `sponsorImage` → `'tournament-sponsor'`) ejecuta `storageService.confirmObjectWithRunner(..., { objectKey, purpose, entityType: 'tournament', entityKey: saved.tourKey, actor })` → `commit` → retorna `findOne(saved.tourKey)`.
  - **`update(tourKey, dto, actor)`**: transacción `QueryRunner` → carga/bloquea torneo (`pessimistic_write` opcional o lectura + `update`) → valida fechas y candado de modalidad → `queryRunner.manager.update(Tournament, { tourKey }, scalarPatch)` (evita side effects de relaciones cargadas) → confirma claves **nuevas** (con su `purpose` exacto) → marca claves **reemplazadas o limpiadas** como `PENDING_DELETE` → `commit` → **post-commit** `deleteObjectsBestEffort(keysToDeletePostCommit)` → retorna `findOne(tourKey)`.
  - **`remove(tourKey)`**: transacción `QueryRunner` → verifica que no existan partidos finalizados (`409`) → marca claves gestionadas (`logo`, `banner`, `sponsorImage`) como `PENDING_DELETE` → elimina `Tournament` → `commit` → **post-commit** `deleteObjectsBestEffort`.
  - **`mapSummary` / `mapDetail`**: siempre retornan `logo`, `banner`, `sponsorImage`, `logoUrl`, `bannerUrl`, `sponsorImageUrl`, `primaryColor`, `secondaryColor`, `tertiaryColor`.
- **`TournamentsSelfService.getMyTournaments()`**: inyecta `@Optional() StorageService` e incluye los mismos 9 campos (`logo`, `banner`, `sponsorImage`, `logoUrl`, `bannerUrl`, `sponsorImageUrl`, `primaryColor`, `secondaryColor`, `tertiaryColor`).

### 3.5 Endurecimiento de `MatchesService` (Singles y Dobles)

- En **`recordResult()`** (`matches.service.ts`):
  - Sustituir `await queryRunner.manager.save(Match, match)` por:
    ```ts
    await queryRunner.manager.update(
      Match,
      { matchKey },
      {
        winnerParticipationKey: winnerParKey,
        isWalkover: dto.status === 'WALKOVER',
        isRetired: dto.status === 'RETIRED',
      },
    );
    ```
  - Asignar también las propiedades en memoria para el objeto de retorno.
- En **`updateStatus()`**: sustituir `save(Match, match)` por `update(Match, { matchKey }, { winnerParticipationKey: null, isWalkover: false, isRetired: false })`.
- Verificar explícitamente el arco XOR en `ProgressionService` (`double_doubleKey` NOT NULL y `player_profileKey` NULL en `DOUBLES`) mediante pruebas unitarias dedicadas.

---

## 4. Diseño Frontend (`front-tamanaco/`)

- **Rutas**: sin rutas nuevas; se conservan `/backoffice/tournaments`, `/backoffice/tournaments/:id` (`RenderMode.Client`) y `/my-profile` (`RenderMode.Client`).
- **Servicio compartido `StorageUploadService`** (`src/app/shared/services/storage-upload.service.ts`):
  - Ampliar `MediaUploadPurpose` con `'tournament-logo' | 'tournament-banner' | 'tournament-sponsor'`.
- **Modelos** (`src/app/features/tournaments/models/tournament.model.ts`):
  - Agregar a `TournamentItem` y `PlayerTournamentView`: `logo`, `banner`, `sponsorImage`, `logoUrl`, `bannerUrl`, `sponsorImageUrl`, `primaryColor`, `secondaryColor`, `tertiaryColor`.
  - Actualizar payloads `create()` / `update()` en `TournamentsService`.
- **Nueva utilidad pura SSR-safe `src/app/features/tournaments/utils/tournament-theme.util.ts`**:
  - `DEFAULT_TOURNAMENT_PRIMARY_COLOR = '#041162'`
  - `DEFAULT_TOURNAMENT_LOGO_URL = '/images/logos/tamanaco-logo.png'`
  - `normalizeHexColor(value: string | null | undefined): string | null`
  - `isValidHexColor(value: string | null | undefined): boolean`
  - `getContrastTextColor(hexColor: string): '#FFFFFF' | '#0F172A'` (luminancia relativa WCAG)
  - `buildTournamentThemeVars(tour: { primaryColor?: string | null; secondaryColor?: string | null; tertiaryColor?: string | null }): Record<string, string>`
- **Componentes**:
  1. **`MatchResultModal`** (`components/match-result-modal/`):
     - Cabecera visual **Enfrentamiento**: muestra tarjetas enfrentadas con badge **`Slot 1`** + nombre completo (`slots[0].label`) vs **`Slot 2`** + nombre completo (`slots[1].label`) con `word-break`/wrap limpio para parejas de Dobles.
     - En modo `COMPLETED`: encabezados de columna explícitos (`Set` | `Slot 1` (con tooltip/etiqueta corta) | `Slot 2` | `TB/STB`), y banner en vivo `computedWinner()` indicando qué jugador o pareja va ganando (`Slot 1 — ...` o `Slot 2 — ...`) o advirtiendo si los sets están empatados.
     - En modos `WALKOVER` y `RETIRED`: dos tarjetas radio accesibles (`role="radio"`, `aria-checked`, `tabindex`) con `Slot 1` / `Slot 2` y nombre completo, seleccionables con un clic.
     - Migración completa a `.ui-*` y `<app-icon>` (sin glifo `✕`; CSS `< 4 kB`).
  2. **`ManageTournaments`** (`pages/manage-tournaments/`):
     - Modal (`size="lg"`) con:
       - 3 `<image-upload-field>`: **`Logo del torneo`** (`[required]="true"`, `tournament-logo`), **`Banner / portada`** (`tournament-banner`), **`Publicidad / patrocinante`** (`tournament-sponsor`), gestionados con señales de estado/progreso/error por campo, `DestroyRef` y `StorageUploadService.compressAndUpload()` (bloquea submit mientras sube cualquier imagen o mientras `logo` esté vacío).
       - 3 controles de color (`primaryColor` obligatorio default `#041162`, `secondaryColor` y `tertiaryColor` opcionales con botón *Limpiar*), cada uno con `<input type="color">` sincronizado bidireccionalmente con input de texto `#RRGGBB` y **chip de vista previa de contraste en vivo** usando `getContrastTextColor`.
     - Tarjetas de listado con franja superior/acento en `primaryColor`, miniatura de `logoUrl`, preview opcional de `bannerUrl` (si existe) y estilos compactos (`< 4 kB` CSS).
  3. **`TournamentWorkspace`** (`pages/tournament-workspace/`):
     - Hero tematizado con `primaryColor` (y `secondaryColor`/`tertiaryColor` como acentos), `bannerUrl` opcional como fondo con overlay oscuro/claro para asegurar legibilidad, `logoUrl` como emblema principal, texto calculado con `getContrastTextColor`, y bloque discreto **Patrocinante** mostrando `sponsorImageUrl` cuando esté presente.
  4. **`PlayerSelfProfile`** (`features/finances/pages/player-self-profile/` — pestaña *Mis Torneos*):
     - Tarjetas en solo lectura con franja/acento `primaryColor` + texto de contraste, `logoUrl`, `bannerUrl` (si existe), imagen discreta `sponsorImageUrl` (si existe) y contenedor `.ui-table-scroll` para la tabla de posiciones del grupo.

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)

| Escenario `SPEC-034` | Tipo de Prueba | Archivo / Verificación |
| :--- | :--- | :--- |
| **Esc. 1** (`COMPLETED` en Dobles + Slot 1/2 + XOR) | Jest + Vitest | `matches.service.spec.ts` (assert `update()` escalar y no `save()`), `progression.service.spec.ts` (arco XOR `double_doubleKey`), `match-result-modal.spec.ts` (etiquetas completas y ganador en vivo) |
| **Esc. 2** (`WALKOVER` / `RETIRED` tarjetas radio Dobles) | Jest + Vitest | `matches.service.spec.ts` (`WALKOVER`/`RETIRED` Dobles), `match-result-modal.spec.ts` (selección de tarjeta `Slot 2`) |
| **Esc. 3** (Crear torneo con 3 imágenes NOS + colores) | Jest + Vitest | `tournaments.service.spec.ts` (confirmación transaccional por propósito + `*Url`), `storage.service.spec.ts` (prefijos + permisos de los 3 propósitos), `manage-tournaments.spec.ts` |
| **Esc. 4** (Validación `logo` obligatorio + hex `#RRGGBB`) | Jest | `tournaments.service.spec.ts` + test DTO `class-validator` (`POST` sin `logo`, `PATCH logo: null`, color `blue` / `#12345` → `400`) |
| **Esc. 5** (Reemplazo/limpieza → `PENDING_DELETE` post-commit) | Jest | `tournaments.service.spec.ts` (verifica orden: commit → `deleteObjectsBestEffort`; fallo NOS no revierte; asset local `/images/...` no se confirma ni borra) |
| **Esc. 6** (Script SQL aditivo idempotente + sync) | Estática / BD test | `node .agents/scripts/verify-schema-sync.js` (`SCHEMA_SYNC_PASS`, 40/40 tablas, 57/57 FKs) + doble ejecución de `apply-tournament-identity-db.js` cuando `DATABASE_URL_TEST` esté disponible |
| **Esc. 7** (Identidad visual + contraste en Backoffice y `/my-profile`) | Vitest | `tournament-theme.util.spec.ts` (`#FACC15` → `#0F172A`, `#041162` → `#FFFFFF`), `tournaments-self.service.spec.ts` (expone `*Url` y colores) |
| **Esc. 8** (RBAC `403` para `PLAYER` en presign torneo) | Jest | `storage.service.spec.ts` (`PLAYER` rechazado en `tournament-logo`/`banner`/`sponsor`) |

**Validaciones obligatorias de cierre Equipo 3/4**:
- `node .agents/scripts/verify-schema-sync.js` → `SCHEMA_SYNC_PASS`
- `api-tamanaco`: `nest build` + Jest en verde
- `front-tamanaco`: `tsc -p tsconfig.app.json --noEmit` + `ng build --configuration production` (sin nuevas advertencias CSS `> 4 kB`) + Vitest en verde

---

## 6. Checklist de Aprobación (Gate 2)

- [x] Alineado con `docs/PROJECT_CONTEXT.md`, `sql/AGENTS.md`, `api-tamanaco/AGENTS.md` y `front-tamanaco/AGENTS.md`.
- [x] Contratos BD (`sql/`) ↔ TypeORM ↔ API NestJS ↔ Angular 21 consistentes (incl. guarda para assets locales `/images/...` y actualización escalar en `Match`).
- [x] **Aprobado por el usuario (Gate 2)** para sincronizar `dev`, crear la rama `feature/SPEC-034-doubles-result-ux-and-tournament-visual-identity` e iniciar Equipo 3 + Equipo 4.
