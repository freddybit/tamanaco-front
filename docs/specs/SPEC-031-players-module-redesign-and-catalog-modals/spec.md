# [SPEC-031] Rediseño del Módulo de Jugadores (KPIs por Sexo, Ficha Visual, Formulario sin `*` Rojo, Multi-Categoría y Modales)

- **Estado**: `Listo para Despliegue`
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd4481c3998dc1dd34d7acd3?pvs=204 *(Nota: la propiedad de texto `Spec en Git` quedó pendiente de setear manualmente por quirk de validación MCP en nombres con espacios; la ruta exacta consta en el cuerpo de la página).*
- **Rama objetivo**: `feature/SPEC-031-players-module-redesign-and-catalog-modals`
- **Dependencia previa**: `SPEC-030` (reutiliza tokens CSS, `<app-icon>`, skeletons, `<app-empty-state>`, `<app-error-state>` y `ToastService`).

---

## 1. Problema y Objetivo
El módulo de Jugadores (`front-tamanaco/src/app/features/players/`) requiere cerrar las últimas brechas funcionales y visuales previas a producción:
- El listado `manage-players` muestra un KPI poco útil para operación (`"Clubes afiliados activos"`) en lugar de la distribución por sexo (**Total**, **Hombres**, **Mujeres**).
- La vista de detalle `details-player` (`/backoffice/players/:id`) tiene un diseño básico y conserva la marca `"Club Tamanaco"`.
- El formulario `player-create-form` y sus moléculas (`form-field`, `select-field`) aún muestran asteriscos rojos (`*`) en campos obligatorios en lugar de indicar con claridad **`(opcional)`** únicamente en los campos no obligatorios.
- Solo permite seleccionar **una única categoría de tenis** al crear o editar un jugador, aunque el backend (`CreatePlayerDto` / `UpdatePlayerDto`) ya soporta `tennisCategoriesKeys: number[]` y la tabla `PlayerTennisCategory` admite múltiples categorías por jugador.
- No permite dar de alta un nuevo **Club**, **Ranking** o **Categoría** de forma inline sin abandonar el formulario; además, en `api-tamanaco/`, `CreateClubDto`, `CreateRankingDto` y `CreateTennisCategoryDto` siguen definidos como `interface` incompatibles con `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`.

**Objetivo**: Rediseñar la experiencia del módulo de Jugadores (KPIs, ficha visual y formulario multi-categoría con creación inline de catálogos solo para `ADMIN`), y endurecer los DTOs/controladores/servicios backend de `clubs`, `ranking` y `tennis-categories`, **sin cambios DDL en `sql/`**.

## 2. Alcance
### Incluido (In Scope)
1. **KPIs en `manage-players`**:
   - Eliminar la tarjeta KPI `"Clubes afiliados activos"`.
   - Mostrar exactamente **3 KPIs**:
     1. **Total de jugadores registrados**
     2. **Hombres (Masculino)** (`sex` normalizado igual a `'M'`)
     3. **Mujeres (Femenino)** (`sex` normalizado igual a `'F'`)
   - Usar `<app-icon>` y skeleton de KPIs de `SPEC-030`.
2. **Rediseño completo de `details-player`** (`/backoffice/players/:id`, conservando `RenderMode.Client`):
   - Hero moderno y escaneable con fotografía principal o avatar estilizado con iniciales, identidad **`Tamanaco Asociación Deportiva`** (retirando `"Club Tamanaco"`), cédula, estado financiero (`Al día` / `Moroso`), y acciones rápidas (`Editar jugador` si `players:update`, `Ver relación de cuenta` si `payments:read`, `Volver`).
   - Secciones claramente jerarquizadas para:
     - Datos personales (fecha de nacimiento, sexo, ubicación completa País/Estado/Ciudad).
     - Canales de contacto (correos y teléfonos).
     - Clubes afiliados.
     - **Todas sus categorías de tenis** (ranking, categoría y posición).
     - Resumen financiero (Nº de cuenta, estado, saldo, acceso a relación de cuenta).
     - Estadísticas deportivas (partidos jugados/ganados/perdidos, sets, games).
     - Fotografía secundaria presentada limpiamente cuando exista.
   - 4 estados completos: **Loading** (skeleton de ficha), **Error** (accionable con *Reintentar* y volver), **Empty** (subsecciones sin datos), navegación clara y soporte de toasts.
3. **Formulario con `*` rojo en obligatorios (ajustado en revisión Gate 3) (`form-field`, `select-field`, `image-upload-field`, `player-create-form`)**:
   - Restaurar el asterisco rojo (`*`) en campos obligatorios de `form-field` y `select-field` (retirando la etiqueta `(opcional)` en todo el formulario e `image-upload-field` para preservar la alineación de la UI).
   - Hacer **opcional la Ubicación Geográfica** (`countryKey`, `stateKey`, `cityKey` / `Player.Place_placeKey` nullable en `sql/create.sql`, parche aditivo `sql/apply-player-optional-place-update.sql`, entidad/DTO/servicio backend y formulario frontend).
   - Mantener intactas las validaciones `Validators.required` y mensajes de error claros/accesibles en los demás campos obligatorios.
4. **Múltiples categorías de tenis por jugador (`FormArray`)**:
   - Reemplazar los controles únicos `rankingKey` y `tennisCategory_catKey` por un `FormArray` dinámico de pares **Ranking → Categoría** con cascada independiente por fila.
   - Botón **`+ Agregar categoría`** para añadir filas, botón eliminar disponible cuando haya más de una fila.
   - Validación anti-duplicados de categoría (en UI y deduplicación antes de enviar).
   - Enviar `tennisCategoriesKeys: number[]` y asegurar que tanto **Crear** como **Editar jugador** persistan y precarguen correctamente todas las categorías del jugador (incluyendo sus rankings).
5. **Modales de creación inline (Club, Ranking y Categoría — solo `ADMIN`)**:
   - Botones discretos (`+ Nuevo`) junto a los selectores de **Club**, **Ranking** y **Categoría**, visibles **exclusivamente** cuando el usuario posee el permiso requerido:
     - **Club**: `accounts:manage` (`ADMIN`).
     - **Ranking**: `categories:create` (`ADMIN`).
     - **Categoría**: `categories:create` (`ADMIN`).
   - Modales accesibles (cierre con `Escape` y backdrop, manejo de foco, loading, error inline y toast de éxito) que invocan:
     - `POST /clubs` (`clubName`, ubicación `Place_placeKey` con cascada o preselección de ubicación).
     - `POST /ranking` (`name`).
     - `POST /tennis-categories` (`categoryName`, `ranking_rankingKey` preseleccionado desde la fila activa, `description` y `type` opcionales).
   - Tras creación exitosa: recargar el catálogo afectado y **auto-seleccionar** el nuevo registro en el selector/fila que abrió el modal sin perder ningún progreso del formulario de jugador.
6. **Soporte Backend (`api-tamanaco/`)**:
   - Migrar `CreateClubDto`, `CreateRankingDto` y `CreateTennisCategoryDto` (y `UpdateTennisCategoryDto` por consistencia) de `interface` a clases `class-validator` (`@IsString`, `@IsNotEmpty`, `@MaxLength`, `@IsInt`, `@Min`, `@IsOptional`, `@Type(() => Number)`) compatibles con `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`.
   - Revisar `ClubController`/`ClubService`, `RankingController`/`RankingService` y `TennisCategoriesController`/`TennisCategoriesService`:
     - Confirmar `ParseIntPipe` en parámetros de ruta (`:id`, `:clubKey`).
     - Preservar permisos RBAC exclusivos de **`ADMIN`** (`accounts:manage` en `POST /clubs`; `categories:create` en `POST /ranking` y `POST /tennis-categories`).
     - Validar existencia de FKs (`Place`, `Ranking`) y duplicados lógicos (trim / case-insensitive cuando aplique), respondiendo limpiamente `400 Bad Request`, `404 Not Found` o `409 Conflict` (evitar errores `500`).
   - Verificar que `PlayersService.update` sincronice correctamente múltiples `tennisCategoriesKeys` sin pérdidas inesperadas y añadir/actualizar pruebas Jest y Vitest.

### Excluido (Out of Scope)
- **Actualización solicitada en Gate 3 (2026-12-26)**:
  1. Se restauraron los asteriscos rojos (`*`) en los campos obligatorios (retirando `(opcional)`) para evitar saltos en la UI de formularios.
  2. Se hizo **opcional** la **Ubicación Geográfica** del jugador (`Player.Place_placeKey` nullable en `sql/create.sql` + parche aditivo no destructivo `sql/apply-player-optional-place-update.sql` aplicado en Neon dev; `api-tamanaco/` y `front-tamanaco/` actualizados). Se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**.
- Cambios de permisos para `STAFF` o `PLAYER` (`sql/insert-rbac.sql` intacto).
- Pantallas CRUD completas independientes (editar/eliminar) para Clubes, Rankings y Categorías.
- Cambios de diseño global, `<app-icon>` base, login o `auth-header` (resueltos previamente en **`SPEC-030`**).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | Ver KPIs/listado, ver ficha rediseñada, crear/editar jugadores con múltiples categorías y crear nuevos Clubes (`accounts:manage`), Rankings (`categories:create`) y Categorías (`categories:create`) desde modales inline | Ninguna dentro del módulo de jugadores y catálogos inline |
| `STAFF` | Ver KPIs/listado, ver ficha rediseñada, crear/editar/eliminar jugadores y asignar múltiples categorías ya existentes | **No** ve botones `+ Nuevo` junto a Club, Ranking o Categoría; recibe `403 Forbidden` si llama directamente a `POST /clubs`, `POST /ranking` o `POST /tennis-categories` |
| `PLAYER` | Mantiene únicamente acceso a su perfil propio (`players:read_self`) | Sin acceso al backoffice de jugadores ni creación de catálogos (`403 Forbidden`) |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN` o `STAFF`, quiero ver en `manage-players` el total de jugadores, cuántos son hombres y cuántos mujeres, para conocer rápidamente la composición demográfica del club.
- **HU-2**: Como `ADMIN` o `STAFF`, quiero consultar una ficha de jugador (`details-player`) moderna, escaneable y con toda su información (incluyendo todas sus categorías y acceso rápido a su relación de cuenta), para revisar su perfil sin fricción.
- **HU-3**: Como `ADMIN` o `STAFF`, quiero completar el formulario de jugador sin asteriscos rojos intrusivos y viendo claramente `(opcional)` solo en los campos no obligatorios, para reducir ruido visual al cargar datos.
- **HU-4**: Como `ADMIN` o `STAFF`, quiero asignar y editar **múltiples categorías de tenis** (pares Ranking → Categoría) en un mismo jugador, para reflejar su participación real en distintas categorías o modalidades.
- **HU-5**: Como `ADMIN`, quiero crear un nuevo Club, Ranking o Categoría desde una ventana modal dentro del mismo formulario de jugador y que se auto-seleccione, para no perder el trabajo ya llenado.
- **HU-6**: Como responsable de seguridad/backend, quiero que `POST /clubs`, `POST /ranking` y `POST /tennis-categories` validen payloads estrictamente con `class-validator` y devuelvan errores `400`/`404`/`409` controlados manteniendo RBAC solo para `ADMIN`.

## 5. Reglas de Negocio
1. **RN-1 (3 KPIs por sexo)**: `manage-players` muestra únicamente: **Total de jugadores registrados**, **Hombres (Masculino)** y **Mujeres (Femenino)**. Se retira `"Clubes afiliados activos"`. El conteo por sexo normaliza mayúsculas/espacios (`'M'`, `'F'`).
2. **RN-2 (Marca y enlaces en `details-player`)**: La ficha usa **`Tamanaco Asociación Deportiva`** (sin `"Club Tamanaco"`), muestra enlace `Editar jugador` solo con `players:update` y `Ver relación de cuenta` solo con `payments:read`. Conserva `RenderMode.Client`.
3. **RN-3 (Todas las categorías en ficha)**: `details-player` lista todas las relaciones `playerTennisCategories` del jugador con nombre de ranking, categoría y posición (`#`).
4. **RN-4 (Etiquetas con `*` rojo y ubicación opcional — ajuste Gate 3)**: `form-field` y `select-field` renderizan `*` rojo únicamente cuando `required()` es `true` (sin etiqueta `(opcional)`). Los campos de **Ubicación Geográfica** (`País`, `Estado`, `Ciudad / Municipio` / `Player.Place_placeKey`) son opcionales en BD, backend y frontend.
5. **RN-5 (Multi-categoría y anti-duplicados)**: El formulario permite 1 o más pares Ranking → Categoría (`FormArray`). No permite enviar la misma categoría dos veces; el botón eliminar solo aparece cuando hay más de 1 fila. Al editar un jugador se precargan todas sus categorías con sus rankings correspondientes.
6. **RN-6 (Modales inline solo `ADMIN`)**: Los botones `+ Nuevo` junto a Club (`accounts:manage`), Ranking (`categories:create`) y Categoría (`categories:create`) se ocultan estrictamente si el usuario no posee el permiso. Al crear un registro, el formulario principal preserva intactos todos los campos ya diligenciados y auto-selecciona la nueva opción en el control/fila origen.
7. **RN-7 (Preselección de ranking en modal de Categoría)**: Si el usuario abre el modal de nueva Categoría desde una fila que ya tiene un Ranking seleccionado, ese Ranking aparece preseleccionado en el modal.
8. **RN-8 (DTOs `class-validator` compatibles con `ValidationPipe`)**: `CreateClubDto`, `CreateRankingDto` y `CreateTennisCategoryDto` (y `UpdateTennisCategoryDto`) son clases con decoradores `class-validator`, compatibles con `whitelist: true` y `forbidNonWhitelisted: true`.
9. **RN-9 (Validación de FKs y duplicados en backend)**: `ClubService`, `RankingService` y `TennisCategoriesService` validan existencia de referencias (`Place`, `Ranking` → `400`/`404`) y previenen duplicados lógicos (`409 Conflict`), sin exponer errores `500` ni alterar `sql/`.
10. **RN-10 (`ParseIntPipe` en rutas)**: Los parámetros `:id` / `:clubKey` de `ClubController`, `RankingController` y `TennisCategoriesController` usan `ParseIntPipe` para rechazar IDs no numéricos con `400 Bad Request`.
11. **RN-11 (Persistencia multi-categoría en `PlayersService`)**: Crear y actualizar jugador persisten el arreglo completo `tennisCategoriesKeys` (deduplicado), manteniendo intacta la transacción y reglas de `SPEC-001`..`SPEC-004`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: KPIs por sexo en `manage-players`
- **Given** existen jugadores registrados con sexo `M` y `F`
- **When** el usuario abre `/backoffice/players`
- **Then** no aparece `"Clubes afiliados activos"` y se muestran exactamente **3 KPIs**: Total de jugadores registrados, Hombres (Masculino) y Mujeres (Femenino) con valores exactos e iconos `<app-icon>`.

### Escenario 2: Nueva ficha visual `details-player` con 4 estados
- **Given** un usuario con `players:read` navega a `/backoffice/players/:id`
- **When** la página carga, recibe error o renderiza un jugador con múltiples categorías, contactos, clubes y foto secundaria
- **Then** muestra skeleton al cargar, error accionable con *Reintentar* si falla, estados vacíos discretos en subsecciones sin datos, y al cargar presenta el hero con **`Tamanaco Asociación Deportiva`** (sin `"Club Tamanaco"`), acciones rápidas respetando RBAC (`Editar jugador`, `Ver relación de cuenta`, `Volver`), todas las categorías con ranking/posición, resumen financiero, estadísticas deportivas y foto secundaria.

### Escenario 3: Formulario con `*` rojo en obligatorios y Ubicación Geográfica opcional
- **Given** un usuario abre crear o editar jugador
- **When** inspecciona los campos de `form-field`, `select-field` y `image-upload-field` y envía el formulario sin País/Estado/Ciudad
- **Then** los campos obligatorios muestran `*` rojo, no aparece la etiqueta `(opcional)`, los campos de Ubicación Geográfica no tienen `*` y el formulario permite guardar/editar enviando `place_placeKey: null`.

### Escenario 4: Múltiples categorías en Crear y Editar jugador con anti-duplicados
- **Given** un usuario en el formulario de jugador
- **When** agrega una segunda y tercera fila de Ranking → Categoría, intenta elegir una categoría duplicada, corrige la selección y guarda
- **Then** la UI alerta/impide categorías duplicadas, envía `tennisCategoriesKeys` con todos los IDs seleccionados, y al reabrir el jugador en `/backoffice/players/:id/edit` precarga correctamente todas las categorías y sus rankings.

### Escenario 5: Modales inline de Club, Ranking y Categoría para `ADMIN` sin pérdida de datos
- **Given** un usuario **`ADMIN`** ha llenado parcialmente el formulario de jugador
- **When** pulsa `+ Nuevo` junto a Club, Ranking o Categoría, completa el modal y confirma
- **Then** se invoca `POST /clubs`, `POST /ranking` o `POST /tennis-categories`, se recarga el catálogo, el nuevo registro queda auto-seleccionado en la fila/selector origen, se muestra toast de éxito y ninguno de los datos previos del formulario se pierde.

### Escenario 6: Restricción RBAC para `STAFF` en UI y API
- **Given** un usuario **`STAFF`** autenticado
- **When** abre el formulario de jugador o intenta invocar `POST /clubs`, `POST /ranking` o `POST /tennis-categories`
- **Then** la UI oculta los botones `+ Nuevo` junto a Club, Ranking y Categoría, y la API responde `403 Forbidden` en los tres endpoints.

### Escenario 7: Validación `class-validator` (`400`/`404`/`409`) en endpoints de catálogos
- **Given** un `ADMIN` envía un payload inválido (propiedad extra no permitida, campo vacío, ID de `Place`/`Ranking` inexistente) o un nombre duplicado a `POST /clubs`, `POST /ranking` o `POST /tennis-categories`
- **When** `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` y los servicios procesan la solicitud
- **Then** la API responde `400 Bad Request` ante payload inválido/propiedad extra, `404 Not Found`/`400 Bad Request` ante FK inexistente y `409 Conflict` ante duplicado lógico (nunca `500`), y `ParseIntPipe` rechaza IDs no numéricos en rutas `:id`/`:clubKey`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: **Sin cambios** (39 tablas, 56 FKs, 26 permisos RBAC).
- **Backend (`api-tamanaco/`)**:
  - `src/shared/dto/create-club.dto.ts`, `src/shared/controllers/club.controller.ts`, `src/shared/services/club.service.ts`.
  - `src/tennis-categories/dto/create-ranking.dto.ts`, `create-tennis-category.dto.ts`, `update-tennis-category.dto.ts`.
  - `src/tennis-categories/controllers/ranking.controller.ts`, `tennis-categories.controller.ts`.
  - `src/tennis-categories/services/ranking.service.ts`, `tennis-categories.service.ts`.
  - Verificación/pruebas de `PlayersService.update` para múltiples `tennisCategoriesKeys`.
  - Pruebas unitarias/integración Jest de DTOs, errores `400`/`404`/`409` y RBAC `403`.
- **Frontend (`front-tamanaco/`)**:
  - `src/app/shared/ui/molecules/form-field/`, `select-field/`, `image-upload-field/`.
  - `src/app/features/players/pages/manage-players/` (3 KPIs por sexo, skeleton).
  - `src/app/features/players/pages/details-player/` (rediseño completo + 4 estados + marca unificada).
  - `src/app/features/players/components/player-create-form/` (`FormArray` multi-categoría, `(opcional)`, botones `+ Nuevo` con RBAC).
  - Modales inline reutilizables para crear Club, Ranking y Categoría.
  - `src/app/shared/services/club.service.ts` y `tennis-category.service.ts` (métodos `create*`).
  - Pruebas Vitest actualizadas (`form-field.spec.ts`, `select-field.spec.ts`, `details-player.spec.ts`, `manage-players`, `player-create-form`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] **Decisión 1 (RBAC modales)**: Solo **`ADMIN`** (`accounts:manage` para Club, `categories:create` para Ranking y Categoría); `sql/insert-rbac.sql` intacto; botones ocultos para `STAFF`.
- [x] **Decisión 2 (Marca)**: **`Tamanaco Asociación Deportiva`** unificada desde `SPEC-030` y aplicada en la nueva ficha `details-player`.
- [x] **Decisión 3 (Secuencia)**: Ejecutar **`SPEC-031`** tras cerrar el ciclo completo de **`SPEC-030`**.
- [x] Sincronizado con Notion: https://app.notion.com/p/44239948fd4481c3998dc1dd34d7acd3?pvs=204
- [x] **Aprobado por el usuario (Gate 1)** (2026-12-26).
