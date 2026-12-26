# [DESIGN-031] Diseño Técnico — Rediseño del Módulo de Jugadores, Multi-Categoría y Modales de Catálogos Inline

- **Spec asociado**: `docs/specs/SPEC-031-players-module-redesign-and-catalog-modals/spec.md`
- **Estado**: `Aprobado (Gate 2) — Listo para Despliegue`
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0001-rbac-jwt-architecture.md`, `docs/adr/0007-frontend-design-system-and-inline-lucide-icons.md`
- **Dependencia previa**: `SPEC-030` (reutiliza tokens CSS, `.ui-*`, `<app-icon>`, `<app-skeleton>`, `<app-empty-state>`, `<app-error-state>` y `ToastService`).

---

## 1. Arquitectura General y Flujo

El rediseño del módulo de Jugadores combina mejoras UX/UI en `front-tamanaco/` con el endurecimiento de DTOs, repositorios y errores HTTP de `clubs`, `ranking` y `tennis-categories` en `api-tamanaco/`, y el cambio aditivo no destructivo `Player.Place_placeKey` nullable en `sql/create.sql` (`sql/apply-player-optional-place-update.sql`).

```mermaid
sequenceDiagram
    participant Admin as Usuario ADMIN (Angular)
    participant Form as PlayerCreateForm (FormArray)
    participant Modal as CatalogCreateModal
    participant API as NestJS (ValidationPipe + PermissionsGuard)
    participant DB as PostgreSQL (39 tablas intactas)

    Admin->>Form: Diligencia datos y agrega filas Ranking -> Categoría
    Admin->>Form: Clic "+ Nuevo club / ranking / categoría" (solo ADMIN)
    Form->>Modal: Abre modal con contexto { mode, targetIndex, preselectedRankingKey }
    Admin->>Modal: Envía datos del nuevo registro
    Modal->>API: POST /clubs | /ranking | /tennis-categories (JWT ADMIN)
    API->>API: ValidationPipe (class-validator, forbidNonWhitelisted)
    API->>DB: Valida FK y duplicado case-insensitive -> INSERT
    DB-->>API: Registro persistido con PK generada
    API-->>Modal: 201 Created (Club | Ranking | TennisCategory)
    Modal-->>Form: Emite created(entity) + ToastService.success()
    Form->>Form: Recarga catálogo, auto-selecciona en fila origen y preserva el resto del formulario
    Admin->>Form: Guardar jugador (tennisCategoriesKeys: number[])
    Form->>API: POST /players o PATCH /players/:id
    API->>DB: Transacción sincroniza PlayerTennisCategory (deduplicado)
    DB-->>API: 201 / 200 Player completo
```

## 2. Diseño de Base de Datos (`sql/`)
- **Cambio aditivo (ajuste Gate 3, 2026-12-26)**: `Player.Place_placeKey` pasa de `INT NOT NULL` a **`INT` (nullable)** en `sql/create.sql`, manteniendo intacta la FK `Player_Place_FK` en `sql/alter.sql`. Se agregan el parche idempotente no destructivo `sql/apply-player-optional-place-update.sql` y el runner `.agents/scripts/apply-player-optional-place-db.js` (aplicado en Neon dev).
- Se mantienen **39 tablas, 56 FKs y 26 permisos RBAC** (`sql/insert-rbac.sql` intacto).
- La tabla `PlayerTennisCategory` ya posee PK simple `PlaTenCatKey` y `UNIQUE (Player_profileKey, TennisCategory_catKey)`, por lo que soporta múltiples categorías por jugador sin modificaciones adicionales.
- **Impacto en entidades TypeORM**: `Player.place_placeKey` y la relación `@ManyToOne` `Player.place` pasan a ser `nullable: true` (`number | null` / `Place | null`).

## 3. Contratos de API Backend (`api-tamanaco/`)

### Endpoints afectados
| Método | Ruta | Auth / Permiso | Request DTO (`class-validator`) | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/clubs` | `accounts:manage` (`ADMIN`) | `CreateClubDto` | `Club` | `201`, `400`, `403`, `404`, `409` |
| `GET` | `/clubs` | `backoffice:access` | — | `Club[]` | `200`, `401`, `403` |
| `GET` | `/clubs/:clubKey` | `backoffice:access` | `ParseIntPipe` | `Club` | `200`, `400`, `404` |
| `POST` | `/ranking` | `categories:create` (`ADMIN`) | `CreateRankingDto` | `Ranking` | `201`, `400`, `403`, `409` |
| `GET` | `/ranking` | `categories:read` | — | `Ranking[]` | `200`, `401`, `403` |
| `GET` | `/ranking/:id` | `categories:read` | `ParseIntPipe` | `Ranking` | `200`, `400`, `404` |
| `DELETE` | `/ranking/:id` | `categories:delete` (`ADMIN`) | `ParseIntPipe` | `{ deleted: boolean }` / `boolean` | `200`, `400`, `403`, `404` |
| `POST` | `/tennis-categories` | `categories:create` (`ADMIN`) | `CreateTennisCategoryDto` | `TennisCategory` (con `catKey`) | `201`, `400`, `403`, `404`, `409` |
| `GET` | `/tennis-categories` | `categories:read` | Query opcional `?rankingKey=` (`ParseIntPipe` opcional) | `TennisCategory[]` | `200`, `400`, `401`, `403` |
| `GET` | `/tennis-categories/:id` | `categories:read` | `ParseIntPipe` | `TennisCategory` | `200`, `400`, `404` |
| `PATCH` | `/tennis-categories/:id` | `categories:update` (`ADMIN`) | `ParseIntPipe` + `UpdateTennisCategoryDto` | `TennisCategory` | `200`, `400`, `403`, `404`, `409` |
| `DELETE` | `/tennis-categories/:id` | `categories:delete` (`ADMIN`) | `ParseIntPipe` | `{ message: string }` | `200`, `400`, `403`, `404` |
| `POST` / `PATCH` | `/players` / `/players/:id` | `players:create` / `players:update` | `CreatePlayerDto` / `UpdatePlayerDto` *(ya validados)* | `Player` | `201`/`200`, `400`, `404`, `409` |

*(RBAC sin cambios: `STAFF` no posee `accounts:manage` ni `categories:create`, por lo que recibe `403 Forbidden` en los 3 `POST` de catálogos).*

### Migración de DTOs `interface` → clases `class-validator`
Quitar `import type` en los 3 controladores para que NestJS conserve los metadatos de reflexión con `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`:

1. **`src/shared/dto/create-club.dto.ts`**:
   - `clubName`: `@Transform(trim)` + `@IsString()` + `@IsNotEmpty()` + `@MaxLength(100)`.
   - `Place_placeKey`: `@Type(() => Number)` + `@IsInt()` + `@Min(1)`.
2. **`src/tennis-categories/dto/create-ranking.dto.ts`**:
   - `name`: `@Transform(trim)` + `@IsString()` + `@IsNotEmpty()` + `@MaxLength(100)`.
3. **`src/tennis-categories/dto/create-tennis-category.dto.ts`**:
   - `categoryName`: `@Transform(trim)` + `@IsString()` + `@IsNotEmpty()` + `@MaxLength(100)`.
   - `description?`: `@IsOptional()` + `@Transform(trimOrNull)` + `@IsString()` + `@MaxLength(500)`.
   - `type?`: `@IsOptional()` + `@Transform(trimOrNull)` + `@IsString()` + `@MaxLength(50)`.
   - `ranking_rankingKey`: `@Type(() => Number)` + `@IsInt()` + `@Min(1)`.
4. **`src/tennis-categories/dto/update-tennis-category.dto.ts`**:
   - `export class UpdateTennisCategoryDto extends PartialType(CreateTennisCategoryDto) {}` *(reemplaza `export interface UpdateTennisCategoryDto {}`)*.

### Endurecimiento y corrección de bugs reales en servicios y repositorios
1. **`ClubService` (`src/shared/services/club.service.ts`) & `ClubRepository`**:
   - Validar existencia de `Place_placeKey` (`PlaceRepository.findById` → `NotFoundException` `404` / `BadRequestException` `400`).
   - Validar duplicado lógico case-insensitive de `clubName` (`LOWER(TRIM(clubName))` → `ConflictException` `409`).
   - Reemplazar los `throw new Error(...)` actuales por `NotFoundException` / `BadRequestException`.
   - Añadir `ParseIntPipe` en `ClubController` (ya presente en `:clubKey`).
2. **`RankingService` (`src/tennis-categories/services/ranking.service.ts`) & `RankingRepository`**:
   - Validar duplicado lógico case-insensitive de `name` (`ConflictException` `409`).
   - Reemplazar `throw new Error(...)` por `NotFoundException` (`404`).
   - Añadir `ParseIntPipe` en `:id` de `RankingController`.
3. **`TennisCategoriesService` (`src/tennis-categories/services/tennis-categories.service.ts`) & `TennisCategoryRepository`**:
   - **Bug corregido #1**: `create()` actualmente ejecuta `await repo.create(newTennisCategory); return newTennisCategory;` (devolvía el objeto sin `catKey` garantizado del `save`). Cambiar a **`return await this.tennisCategoriesRepository.create(newTennisCategory)`** para devolver el registro persistido con `catKey`.
   - **Bug corregido #2**: `TennisCategoryRepository.findAll()` y `TennisCategoriesController.findAll()` ignoran el query param `?rankingKey=` que ya envía el frontend (`tennis-category.service.ts`). Añadir filtro opcional `rankingKey?: number` (validado) en `findAll(rankingKey?)` con `relations: { ranking: true }`.
   - **Bug corregido #3**: `TennisCategoryRepository.update()` es actualmente un stub vacío `{}`. Implementarlo con `this.typeOrmRepository.save(updateTennisCategory)`.
   - Validar existencia de `ranking_rankingKey` (`404 Not Found` si no existe el `Ranking`) y duplicado lógico case-insensitive `(categoryName, ranking_rankingKey)` (`409 Conflict`).
   - Reemplazar `throw new Error(...)` por `NotFoundException` y agregar `ParseIntPipe` en `:id` de `TennisCategoriesController`.
4. **`PlayersService` (`src/players/services/players.service.ts`)**:
   - Verificado que `create()` y `update()` ya soportan `tennisCategoriesKeys: number[]` con deduplicación y sincronización diferencial (preserva `rankingPosition` en categorías que no cambiaron). Se añade cobertura unitaria Jest específica para múltiples categorías en crear/editar.

## 4. Diseño Frontend (`front-tamanaco/`)

### 4.1 Rutas y SSR
- Sin cambios de rutas; `/backoffice/players/:id` y `/backoffice/players/:id/edit` mantienen `RenderMode.Client` vía `backoffice/**` en `app.routes.server.ts`.

### 4.2 KPIs en `manage-players` (`features/players/pages/manage-players/`)
- Eliminar el `computed` `clubsCount` y la tarjeta `"Clubes afiliados activos"`.
- Mostrar exactamente **3 KPIs** en `.ui-kpi-grid` usando `<app-icon>` y `<app-skeleton variant="kpi" [count]="3" />`:
  1. **Total de jugadores registrados** (`playersCount()`, icono `users`).
  2. **Hombres (Masculino)** (`maleCount()`: normaliza `sex.trim().toUpperCase()` ∈ `{'M', 'MASCULINO'}`, icono `user`, tono info/azul).
  3. **Mujeres (Femenino)** (`femaleCount()`: normaliza `sex.trim().toUpperCase()` ∈ `{'F', 'FEMENINO'}`, icono `user`, tono acento/violeta suave o neutral diferenciado).

### 4.3 Rediseño completo de `details-player` (`features/players/pages/details-player/`)
- **Barra superior**: botón `Volver al listado` (`arrow-left`) + acciones rápidas (`Editar jugador` con `players:update`, `Ver relación de cuenta` con `payments:read` si existe `p.account`).
- **Hero moderno y escaneable**:
  - Fotografía principal o avatar con iniciales (`92×92px`, borde sutil).
  - Marca **`Tamanaco Asociación Deportiva`** (`eyebrow`), nombre completo, cédula, ubicación resumida y badge de estado financiero (`Al día` / `Moroso`).
- **Grid de contenido responsive** (`1.35fr 1fr` en escritorio, `1fr` en `< 900px`, CSS `< 4 kB` reutilizando `.ui-*`):
  - **Datos personales**: fecha de nacimiento formateada, sexo, ubicación completa (País, Estado, Ciudad).
  - **Canales de contacto**: correos con `<app-icon name="mail" />` y teléfonos con `<app-icon name="phone" />` (vacío discreto si no existen).
  - **Clubes afiliados**: chips con `<app-icon name="building" />`.
  - **Categorías de tenis (todas)**: lista estructurada con nombre de **Ranking**, nombre de **Categoría** y badge `#rankingPosition`.
  - **Resumen financiero**: Nº de cuenta, estado operativo, saldo (rojo/verde/neutro), crédito y CTA `Ver relación de cuenta` (`payments:read`).
  - **Estadísticas deportivas**: partidos jugados, ganados, perdidos, efectividad `%`, sets y games.
  - **Fotografía secundaria**: tarjeta dedicada cuando `p.photoTwo` exista.
- **4 estados**: `<app-skeleton variant="detail" />`, `<app-error-state (retry)="loadPlayer()" />`, estados vacíos discretos por subsección y toasts si aplica.

### 4.4 Moléculas `form-field`, `select-field` e `image-upload-field` *(ajuste Gate 3)*
- En `src/app/shared/ui/molecules/{form-field,select-field}/`:
  - Se **restaura** `<span class="required-mark">*</span>` (`color: var(--danger, #dc2626)`) cuando `required()` es `true` y se retira el input `optional` / `.optional-tag` para evitar saltos en la UI.
  - En `select-field.html`, `<option value="" [disabled]="required()">` permite limpiar selectores opcionales (como ubicación geográfica).
- En `src/app/shared/ui/molecules/image-upload-field/`:
  - Se retira `optional` / `.optional-tag`, preservando `[initialPreview]` para edición.
- En `player-create-form.html` / `player-create-form.ts`:
  - `[required]="true"` en obligatorios (`firstName`, `firstLastname`, `sex`, `docType`, `docNumber`, `email-address-*`, `phone-*`, `club-*`, `rankingKey-*`, `categoryKey-*`).
  - Sin `required` ni `Validators.required` en opcionales: `secondName`, `secondLastname`, `birthday`, **`countryKey`, `stateKey`, `cityKey` (`place_placeKey: null`)**, `photoOne`, `photoTwo`.
  - Conectar `[initialPreview]="form.controls.photoOne.value"` y `[initialPreview]="form.controls.photoTwo.value"` para previsualizar fotos existentes al editar.
  - `CreatePlayerDto.place_placeKey` acepta omitido/`null`/`""` (transformado a `null`) y rechaza `<= 0` o no numéricos con `400`. `PlayersService.update()` permite actualizar `place_placeKey` a `null`.

### 4.5 Multi-Categoría en `player-create-form` (`FormArray`)
- Reemplazar `rankingKey` y `tennisCategory_catKey` por:
  ```ts
  categories: new FormArray<
    FormGroup<{
      rankingKey: FormControl<number | null>;
      tennisCategory_catKey: FormControl<number | null>;
    }>
  >([this.createCategoryRow()])
  ```
- **Cache reactivo por ranking**: `categoriesByRanking = signal<Record<number, SelectOption[]>>({})`. Al cambiar `rankingKey` de la fila `i`, se limpia `tennisCategory_catKey` de **esa fila** únicamente y se cargan (si no están cacheadas) las categorías de ese `rankingKey`.
- **Controles UI**:
  - Botón **`+ Agregar categoría`** (`addCategory()`).
  - Botón eliminar (`trash-2`) por fila visible solo cuando `categories.length > 1`.
  - Validación **anti-duplicados** (`hasDuplicateCategories` computed + mensaje inline `role="alert"` impidiendo enviar el formulario con categorías repetidas) + deduplicación defensiva al emitir `tennisCategoriesKeys: number[]`.
- **Precarga en Editar (`patchFormFromPlayer`)**:
  - Reconstruye `categories` con **todas** las filas de `player.playerTennisCategories`, solicita las opciones de cada `rankingKey` único (con `forkJoin` o carga por clave) y selecciona cada `tennisCategory_catKey`.

### 4.6 Modales de Creación Inline (`CatalogCreateModal` — solo `ADMIN`)
- **Nuevo componente standalone**: `src/app/features/players/components/catalog-create-modal/` (`catalog-create-modal.ts/.html/.css/.spec.ts`, reutilizando `<app-finance-modal>` para mantener `< 3 kB` CSS, `Escape`, backdrop, foco y `<app-icon>`).
- **3 modos**:
  - `'club'`: campos `clubName` (obligatorio) y ubicación `Place_placeKey` (cascada País → Estado → Ciudad o preselección de la ubicación actual del formulario de jugador). Llama `ClubService.create(...)`.
  - `'ranking'`: campo `name` (obligatorio). Llama `TennisCategoriesService.createRanking(...)`.
  - `'category'`: campos `ranking_rankingKey` (obligatorio, **preseleccionado** desde la fila activa), `categoryName` (obligatorio), `type` (opcional, sin `*`), `description` (opcional, sin `*`). Llama `TennisCategoriesService.createCategory(...)`.
- **Visibilidad RBAC en `player-create-form`**:
  - `+ Nuevo club`: `@if (authService.hasPermission('accounts:manage'))`
  - `+ Nuevo ranking`: `@if (authService.hasPermission('categories:create'))`
  - `+ Nueva categoría`: `@if (authService.hasPermission('categories:create'))`
- **Servicios HTTP extendidos**:
  - `src/app/shared/services/club.service.ts`: añadir `create(payload: { clubName: string; Place_placeKey: number }): Observable<Club>`.
  - `src/app/shared/services/tennis-category.service.ts`: añadir `createRanking(payload: { name: string }): Observable<Ranking>` y `createCategory(payload: CreateTennisCategoryPayload): Observable<TennisCategory>`.
- **Auto-selección sin pérdida de estado**:
  - `player-create-form` guarda `catalogModalContext` (`{ mode, targetIndex, preselectedRankingKey }`).
  - Al recibir `created(entity)` del modal: recarga la lista del catálogo (o `categoriesByRanking` del ranking afectado), asigna el nuevo ID al `FormControl` exacto (`clubs.at(targetIndex)` o `categories.at(targetIndex)`), muestra `ToastService.success(...)` y **no** resetea ningún otro campo del formulario.

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**: `verify-schema-sync.js`, `nest build`, `tsc -p tsconfig.app.json --noEmit`, `ng build --configuration production` (`anyComponentStyle < 4 kB` / `< 8 kB`), grep confirmando `*` rojo en obligatorios de `form-field`/`select-field`, ausencia de `(opcional)` y `0` `"Club Tamanaco"` en `details-player`.
- **Unitarias Backend (Jest)**:
  - Nuevas suites: `club.controller.spec.ts` / `club.service.spec.ts`, `ranking.controller.spec.ts` / `ranking.service.spec.ts`, `tennis-categories.controller.spec.ts` / `tennis-categories.service.spec.ts` (probando `ValidationPipe` `400`, `forbidNonWhitelisted`, `ParseIntPipe`, `404` FK inexistente, `409` duplicado, `403` para `STAFF`/`PLAYER`, `201` para `ADMIN`, y filtro `?rankingKey=`).
  - Ampliar `players.service.spec.ts` (crear y editar jugador con múltiples `tennisCategoriesKeys` deduplicados).
- **Unitarias Frontend (Vitest)**:
  - Corregir y ampliar `form-field.spec.ts`, `select-field.spec.ts`, `image-upload-field.spec.ts` y `details-player.spec.ts` (eliminando **4 de los 6** fallos preexistentes de scaffolds CLI).
  - Nuevas suites: `manage-players.spec.ts` (3 KPIs Total/Hombres/Mujeres, sin `"Clubes afiliados activos"`), `player-create-form.spec.ts` (`(opcional)` vs obligatorios sin `*`, multi-categoría, anti-duplicados, botones `+ Nuevo` ocultos para `STAFF` y visibles para `ADMIN`, preservación de estado tras modal) y `catalog-create-modal.spec.ts`.
- **API E2E / Visual**: verificación de endpoints contra BD de pruebas (si Docker está activo) y validación de flujos en navegador.

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md`, `api-tamanaco/AGENTS.md` y `front-tamanaco/AGENTS.md`.
- [x] Cambio aditivo mínimo y no destructivo en `sql/create.sql` (`Player.Place_placeKey` nullable + `sql/apply-player-optional-place-update.sql`; 39 tablas, 56 FKs y 26 permisos RBAC intactos).
- [x] Contratos Backend (`class-validator`, `ParseIntPipe`, `?rankingKey=`, bugfixes de retorno `catKey` y `update()`) ↔ Frontend (`FormArray`, `CatalogCreateModal`, `ClubService`/`TennisCategoriesService`) consistentes.
- [x] **Aprobado por el usuario (Gate 2)** (2026-12-26).
