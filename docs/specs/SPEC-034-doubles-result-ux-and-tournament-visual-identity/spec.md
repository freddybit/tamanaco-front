# [SPEC-034] Claridad de Registro de Resultados en Dobles/Singles, Identidad Visual NOS y Paleta de Colores del Torneo

- **Estado**: `Listo para Despliegue` (Gate 1 y Gate 2 aprobados el 2026-12-28; Verificadores y SQA `PASS`)
- **Fecha**: 2026-12-28
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44539948fd44811dbdb3ce6ea1301914?pvs=204 *(Nota: la propiedad de texto `Spec en Git` se omitió por quirk de validación MCP en nombres con espacios; la ruta exacta consta en el cuerpo de la página).*
- **Rama objetivo**: `feature/SPEC-034-doubles-result-ux-and-tournament-visual-identity`
- **Secuencia**: SPEC 1 de 3 (`SPEC-034` → `SPEC-035` → `SPEC-036`)

---

## 1. Problema y Objetivo

El módulo de Torneos (`SPEC-019..022`) permite administrar competencias Singles y Dobles, pero presenta tres brechas concretas antes de escalar el constructor de fases, la tabla general y las exportaciones PDF:

1. **Ambigüedad al registrar resultados en Dobles (y Singles)**: aunque el backend resuelve correctamente el ganador a partir de `PlayerMatch` (arco XOR `Player`/`Double`), en el modal de resultado (`MatchResultModal`) **no queda claro visualmente qué pareja o jugador corresponde al `Slot 1` (izquierda) y cuál al `Slot 2` (derecha)**, y tampoco existe una forma directa de visualizar o seleccionar al ganador como en Singles. Adicionalmente, `MatchesService` guarda la entidad `Match` con relaciones cargadas en memoria y **carece de pruebas automatizadas específicas para modalidad `DOUBLES`**.
2. **Ausencia de identidad visual del torneo**: `Tournament` solo almacena texto plano. Los organizadores y jugadores necesitan distinguir cada evento con su **logo obligatorio**, **banner/portada opcional** y **publicidad/patrocinante opcional**, reutilizando la infraestructura de **Neon Object Storage (NOS) y WebP de `SPEC-033`**.
3. **Ausencia de paleta de colores del torneo**: cada torneo necesita sus propios colores (`primaryColor` obligatorio y `secondaryColor`/`tertiaryColor` opcionales en formato `#RRGGBB`) aplicados en tarjetas, cabecera/workspace del backoffice y en la vista *Mis Torneos* de `PLAYER`, preservando contraste accesible y coherencia con el sistema `.ui-*` (`SPEC-030`).

## 2. Alcance

### Incluido (In Scope)

1. **Claridad UX y endurecimiento de resultados en Dobles y Singles**:
   - En `MatchResultModal` (`front-tamanaco/`):
     - Encabezados explícitos de **`Slot 1` (Izquierda)** y **`Slot 2` (Derecha)** mostrando el **nombre completo** de cada jugador (en Singles) o de **ambos integrantes de la pareja** (en Dobles), tanto en la cabecera de la tabla de sets como en cada indicador de marcador.
     - **Feedback en vivo del ganador** cuando el modo es `COMPLETED`: resalta en verde/primario qué participante o pareja va ganando según los sets ingresados (sin dejar lugar a duda si gana el Slot 1 o el Slot 2).
     - En `WALKOVER` y `RETIRED`: reemplaza el `<select>` genérico por **tarjetas/botones tipo radio claramente identificables** mostrando `Slot 1 — <Pareja/Jugador>` y `Slot 2 — <Pareja/Jugador>` para elegir el ganador con un solo clic.
     - Migración del modal a `.ui-*` y `<app-icon>` (eliminando glifos textuales como `✕` y alineando accesibilidad).
   - En `MatchesService` (`api-tamanaco/`):
     - Endurecimiento de `recordResult()` y `updateStatus()` para actualizar `Match` mediante `update(...)` sobre columnas escalares en lugar de `save(Match, match)` con relaciones cargadas (`tournamentStage`, `playerMatches`, `sets`, `recordStatusMatches`).
     - Suites unitarias y de integración específicas para **modalidad `DOUBLES`** en `MatchesService` (`COMPLETED` con tie-break/super tie-break, `WALKOVER`, `RETIRED`, reversión) y `ProgressionService` (propagación de pareja ganadora y perdedora manteniendo el arco XOR `double_doubleKey` / `player_profileKey: null`).

2. **Identidad visual del torneo — 3 nuevas columnas `TEXT` en `Tournament` (NOS `SPEC-033`)**:
   - Agregar 3 columnas de tipo **`TEXT`** en PostgreSQL (mismo tipo que `Player.photoOne` / `Player.photoTwo`):
     - **`logo`** (`TEXT NOT NULL`): **obligatorio** al crear/editar nuevos torneos.
     - **`banner`** (`TEXT`, nullable): opcional.
     - **`sponsorImage`** (`TEXT`, nullable): opcional (**solo imagen WebP**, sin columnas extra de nombre ni URL del patrocinante).
   - Estrategia segura para **torneos ya existentes en BD**: el script SQL aditivo realiza backfill del `logo` obligatorio usando una referencia/clave institucional por defecto (el logo oficial del club `Tamanaco Asociación Deportiva`), de modo que no falle la restricción `NOT NULL` ni se pierdan registros.
   - **Extensión de `MediaObject.purpose`**: ampliar el `CHECK` constraint (y `MediaPurpose` / `PresignUploadDto` / `StorageService` / `StorageUploadService`) para admitir:
     - `'tournament-logo'` (prefijo NOS `tournaments/logos/` o equivalente definido en Diseño)
     - `'tournament-banner'` (prefijo NOS `tournaments/banners/`)
     - `'tournament-sponsor'` (prefijo NOS `tournaments/sponsors/`)
     - Conservando `'tournament-cover'` por compatibilidad hacia atrás.
   - Reutilizar al 100% la infraestructura de `SPEC-033`: `ObjectStoragePort`, `S3CompatibleStorageAdapter`, `MediaObject`, compresión WebP en cliente, `StorageUploadService` (`HttpBackend` sin JWT en `PUT`), `image-upload-field`, almacenamiento de **`objectKey` relativo** en BD, resolución de URLs públicas (`logoUrl`, `bannerUrl`, `sponsorImageUrl`) con compatibilidad para rutas/URLs legadas, confirmación transaccional `PENDING` → `CONFIRMED` en `POST /tournaments` / `PATCH /tournaments/:id`, y marcado `PENDING_DELETE` + borrado *best-effort* post-commit al reemplazar, limpiar imágenes o eliminar torneo.

3. **Paleta de colores del torneo — 3 nuevas columnas hex en `Tournament`**:
   - Agregar 3 columnas en `Tournament`:
     - **`primaryColor`** (`VARCHAR(7) NOT NULL DEFAULT '#041162'`): **obligatorio** (formato estricto `#RRGGBB`, default/backfill `#041162` Royal Navy institucional).
     - **`secondaryColor`** (`VARCHAR(7)`, nullable): opcional (`#RRGGBB` o `null`).
     - **`tertiaryColor`** (`VARCHAR(7)`, nullable): opcional (`#RRGGBB` o `null`).
   - Validación `#RRGGBB` (insensible a mayúsculas, normalizada) tanto en DTO (`class-validator` + `CHECK` en BD si aplica en Diseño) como en UI (selector nativo `<input type="color">` sincronizado con campo de texto hex).

4. **Aplicación visual con contraste accesible**:
   - **Backoffice — Tarjetas de torneos (`manage-tournaments`)**: franja/acento con `primaryColor`, logo del torneo, preview compacta de banner (si existe) y botón/estados coherentes con `.ui-*`.
   - **Backoffice — Cabecera/Workspace (`tournament-workspace`)**: banner de portada (si existe), logo del torneo, acentos de `primaryColor`/`secondaryColor`/`tertiaryColor` con cálculo automático de texto de contraste accesible (oscuro o blanco según luminancia) y bloque discreto de **Patrocinante** (`sponsorImage`, si existe).
   - **Autoservicio `PLAYER` (`/my-profile` → *Mis Torneos*)**: extender la respuesta de `GET /tournaments/my-tournaments` para incluir `logoUrl`, `bannerUrl`, `sponsorImageUrl` y los 3 colores, y reflejarlos en las tarjetas de *Mis Torneos* manteniendo solo lectura y contraste accesible.

5. **Base de datos (`sql/`) y TypeORM**:
   - Actualizar `sql/create.sql`, `sql/alter.sql` (si aplica), `sql/drop.sql` (sin cambios si no hay nuevas tablas) y entidad TypeORM `Tournament` + `MediaObject`.
   - Crear **script SQL aditivo e idempotente** para Neon dev/prod (sin ejecutar `drop.sql`) y su ejecutor en `.agents/scripts/`.

### Excluido (Out of Scope)

- Rediseño del constructor de fases personalizadas y Tabla General del Torneo (`SPEC-035`).
- Exportaciones PDF de tablas y llaves (`SPEC-036`).
- Vistas públicas sin autenticación (`/public/tournaments/...`).
- Campos de texto, enlace o descripción para el patrocinante (únicamente imagen WebP).
- Conversión o redimensionado de imágenes en servidor (NestJS).

## 3. Actores y Permisos (RBAC)

No se requieren nuevos permisos RBAC: se reutilizan los **28 permisos existentes** (`sql/insert-rbac.sql` intacto).

| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| **`ADMIN`** | Solicitar presign (`storage:upload` + `tournaments:create`/`tournaments:update`) para `tournament-logo`, `tournament-banner`, `tournament-sponsor`; crear/editar torneos con imágenes y colores; registrar/corregir resultados en Singles y Dobles (`matches:update`) | Sin credenciales S3 en el navegador |
| **`STAFF`** | Mismas facultades operativas sobre torneos, imágenes (`storage:upload` + `tournaments:create`/`tournaments:update`) y resultados (`matches:update`) | No posee `storage:cleanup`; no puede confirmar objetos `PENDING` subidos por otro usuario |
| **`PLAYER`** | Visualizar logo, banner, patrocinante y colores en solo lectura dentro de sus propios torneos (`GET /tournaments/my-tournaments`, permiso `tournaments:read_self`) | `403 Forbidden` en presign, creación/edición de torneos y registro de resultados |
| **No autenticado** | Ninguna | `401 Unauthorized` |

## 4. Historias de Usuario

- **HU-1**: Como `ADMIN` o `STAFF`, quiero ver claramente qué jugador o pareja ocupa el `Slot 1` y el `Slot 2` en `MatchResultModal` (y elegir al ganador con tarjetas claras en WO/Retiro), para no confundirme al cargar resultados de Dobles.
- **HU-2**: Como `ADMIN` o `STAFF`, quiero subir el **logo obligatorio**, el **banner opcional** y la **imagen de patrocinante opcional** del torneo comprimidos en WebP directo a NOS, para personalizar cada competencia sin sobrecargar el backend ni la BD.
- **HU-3**: Como `ADMIN` o `STAFF`, quiero definir la paleta de colores (`primaryColor` obligatorio y `secondaryColor`/`tertiaryColor` opcionales) con selector visual y campo hex `#RRGGBB`, para que las tarjetas y el workspace reflejen la identidad del evento.
- **HU-4**: Como `ADMIN`, `STAFF` o `PLAYER`, quiero ver los torneos con su logo, banner, patrocinante y colores aplicados manteniendo lectura clara y contraste accesible.
- **HU-5**: Como responsable técnico, quiero que los torneos ya existentes en Neon dev/prod reciban valores por defecto válidos (`logo` institucional y `primaryColor: '#041162'`) mediante un script aditivo e idempotente sin pérdida de datos.

## 5. Reglas de Negocio

1. **RN-1 (Claridad de `Slot 1` / `Slot 2` y arco XOR en Dobles)**: `MatchResultModal` debe mostrar siempre el rótulo explícito `Slot 1` y `Slot 2` junto al nombre completo del participante/pareja. En `COMPLETED`, el ganador se calcula automáticamente desde los sets y se resalta en vivo; en `WALKOVER`/`RETIRED`, el usuario selecciona explícitamente la tarjeta del ganador (`winnerSlot: 1 | 2`). En backend, `MatchesService` y `ProgressionService` preservan estrictamente el arco XOR (`double_doubleKey` NOT NULL y `player_profileKey` NULL en Dobles).
2. **RN-2 (Actualización escalar en `Match`)**: `MatchesService.recordResult()` y `updateStatus()` no deben ejecutar `save(Match, match)` con relaciones cargadas en memoria; deben persistir únicamente las columnas escalares (`winnerParticipationKey`, `isWalkover`, `isRetired`) mediante `update(...)` dentro de la misma transacción `QueryRunner`.
3. **RN-3 (Columnas de imagen como `TEXT` y `logo` obligatorio)**: En `Tournament`, `logo` (`TEXT NOT NULL`), `banner` (`TEXT NULL`) y `sponsorImage` (`TEXT NULL`). En `POST /tournaments`, `logo` es obligatorio (se rechaza vacío/nulo con `400 Bad Request`). En `PATCH /tournaments/:id`, enviar `logo: null` o `""` se rechaza con `400 Bad Request`; `banner` y `sponsorImage` pueden limpiarse enviando `null`.
4. **RN-4 (Extensión de `MediaObject.purpose` y ciclo de vida `SPEC-033`)**: `MediaObject.purpose` admite `'player-photo'`, `'club-logo'`, `'tournament-cover'`, `'tournament-logo'`, `'tournament-banner'` y `'tournament-sponsor'`. Cada propósito nuevo exige `storage:upload` + (`tournaments:create` o `tournaments:update`). La confirmación `PENDING` → `CONFIRMED` ocurre dentro de la transacción de `POST /tournaments` / `PATCH /tournaments/:id`, validando propiedad (`uploadedByProfileKey` o `ADMIN`) y propósito exacto. El reemplazo/limpieza de imagen o eliminación de torneo marca el objeto previo como `PENDING_DELETE` y ejecuta `DeleteObject` *best-effort* únicamente post-commit.
5. **RN-5 (Backfill seguro para torneos existentes)**: El script SQL aditivo e idempotente (`sql/apply-tournament-identity-update.sql` o nombre definido en Diseño) agrega las columnas con `DEFAULT` seguro para registros previos (`logo` apuntando al asset institucional del club, `primaryColor = '#041162'`), actualiza el `CHECK` de `MediaObject.purpose` sin borrar filas, y solo después aplica `NOT NULL` en `logo` y `primaryColor`.
6. **RN-6 (Validación y normalización de colores `#RRGGBB`)**: `primaryColor` es obligatorio (`DEFAULT '#041162'`). `secondaryColor` y `tertiaryColor` son opcionales (`null` permitido). Todo valor no nulo debe cumplir `^#[0-9A-Fa-f]{6}$` (rechazo `400 Bad Request` en caso contrario). El backend y la UI normalizan el hex (p. ej. mayúsculas `#041162`).
7. **RN-7 (Compatibilidad de URLs de imagen)**: En BD se almacena el `objectKey` relativo para subidas NOS (o la ruta institucional de fallback / URL legada). La API siempre expone `logoUrl`, `bannerUrl` y `sponsorImageUrl` resueltos mediante `StorageService.resolvePublicUrl(...)`, preservando rutas locales `/images/...`, `http(s)://` o `data:image/` si existieran.
8. **RN-8 (Contraste accesible en UI)**: Al aplicar `primaryColor` (u otros colores del torneo) en fondos de cabeceras, badges o botones de acento, el frontend debe calcular el color de texto de contraste (`#FFFFFF` o `#0F172A`) para garantizar legibilidad con cualquier color válido elegido por el organizador.

## 6. Criterios de Aceptación (Given / When / Then)

### Escenario 1: Registro exitoso de resultado normal (`COMPLETED`) en partido de Dobles con claridad de slots
- **Given** un partido `PENDING` de un torneo `DOUBLES` con `Slot 1 = Ana Gil / Luis Paz` (`doubleKey: 10`) y `Slot 2 = María Pérez / Juan Soto` (`doubleKey: 11`)
- **When** `STAFF` abre `MatchResultModal`, observa ambos nombres completos etiquetados explícitamente como `Slot 1` y `Slot 2`, ingresa `4-6, 6-4, 1-0 (10-7)` y guarda el resultado
- **Then** la UI muestra en vivo que gana `Slot 1 — Ana Gil / Luis Paz`, el backend persiste los sets y actualiza `Match` vía `update(...)` escalar con `winnerParticipationKey` de la pareja 1, y `ProgressionService` propaga la pareja ganadora al siguiente partido preservando `double_doubleKey = 10` y `player_profileKey = NULL`.

### Escenario 2: Walkover o Retiro en Dobles seleccionando ganador por tarjeta clara
- **Given** un partido `PENDING` de Dobles en `MatchResultModal`
- **When** el usuario cambia el tipo de cierre a `WALKOVER` o `RETIRED`
- **Then** la UI muestra dos tarjetas seleccionables con los nombres completos de `Slot 1` y `Slot 2`; al elegir `Slot 2` y guardar, el backend registra `winnerSlot: 2` y avanza a la pareja 2 al siguiente partido.

### Escenario 3: Creación de torneo con logo obligatorio, banner, patrocinante y colores válidos
- **Given** un `ADMIN` o `STAFF` en el modal **Nuevo torneo** de `/backoffice/tournaments`
- **When** sube un logo (`tournament-logo`), un banner (`tournament-banner`) y una imagen de patrocinante (`tournament-sponsor`) en WebP, elige `primaryColor: #1E40AF`, `secondaryColor: #84CC16` y guarda
- **Then** las 3 imágenes se comprimen y suben directo a NOS (`HttpBackend` sin JWT), `POST /tournaments` guarda los 3 `objectKey` relativos en columnas `TEXT` y los 3 colores en `Tournament`, y confirma los 3 registros `MediaObject` a `CONFIRMED` en la misma transacción.

### Escenario 4: Validaciones de obligatoriedad de `logo` y formato hex de colores
- **Given** un `ADMIN` o `STAFF` creando o editando un torneo
- **When** intenta enviar `POST /tournaments` sin `logo`, `PATCH /tournaments/:id` con `logo: null`, o cualquier color fuera del formato `#RRGGBB` (ej. `blue` o `#12345`)
- **Then** la API responde `400 Bad Request` y no confirma ningún `MediaObject` ni modifica el torneo.

### Escenario 5: Reemplazo de imagen y eliminación segura post-commit (`PENDING_DELETE`)
- **Given** un torneo existente con `logo` y `banner` en estado `CONFIRMED`
- **When** `STAFF` reemplaza `banner` por una nueva imagen WebP y guarda (`PATCH /tournaments/:id`), o limpia `sponsorImage` enviando `null`
- **Then** el nuevo `MediaObject` pasa a `CONFIRMED`, los `objectKey` reemplazados/limpiados pasan a `PENDING_DELETE` en BD y se intenta `DeleteObject` en NOS solo **después** del commit (si NOS falla, el commit no se revierte y queda pendiente para `cleanup-orphans`).

### Escenario 6: Backfill aditivo para torneos existentes en BD
- **Given** una BD Neon dev/prod con torneos ya creados sin columnas de imágenes ni colores
- **When** se ejecuta el script SQL aditivo e idempotente (sin `drop.sql`) dos veces seguidas
- **Then** ambas ejecuciones terminan sin errores, los torneos previos conservan sus datos con `logo` institucional por defecto y `primaryColor = '#041162'`, y el `CHECK` de `MediaObject.purpose` incluye `'tournament-logo'`, `'tournament-banner'` y `'tournament-sponsor'`.

### Escenario 7: Identidad visual en Backoffice y `/my-profile` con contraste accesible
- **Given** un torneo con logo, banner, patrocinante y `primaryColor: '#FACC15'` (amarillo claro)
- **When** un `ADMIN`/`STAFF` abre `/backoffice/tournaments` y `/backoffice/tournaments/:id`, o un `PLAYER` inscrito abre `/my-profile` → *Mis Torneos*
- **Then** se renderizan el logo, banner (si existe), patrocinante (si existe) y colores del torneo con texto de contraste oscuro legible automáticamente, y `PLAYER` no ve ningún botón de edición ni subida.

### Escenario 8: Rechazo RBAC en presign de propósitos de torneo para `PLAYER`
- **Given** un usuario autenticado con rol `PLAYER`
- **When** intenta invocar `POST /storage/presign-upload` con `purpose: 'tournament-logo'`
- **Then** el backend responde `403 Forbidden`.

## 7. Impacto Estimado por Capa

- **BD (`sql/`)**:
  - `sql/create.sql`: 6 nuevas columnas en `Tournament` (`logo TEXT NOT NULL`, `banner TEXT`, `sponsorImage TEXT`, `primaryColor VARCHAR(7) NOT NULL DEFAULT '#041162'`, `secondaryColor VARCHAR(7)`, `tertiaryColor VARCHAR(7)`) + ampliación de `MediaObject_Purpose_Check`.
  - Nuevo script aditivo e idempotente (p. ej. `sql/apply-tournament-identity-update.sql`) + ejecutor `.agents/scripts/apply-tournament-identity-db.js`.
  - `sql/alter.sql`, `sql/drop.sql` y `sql/insert-rbac.sql`: sin nuevas tablas ni nuevos permisos RBAC (se mantienen 40 tablas, 57 FKs y 28 permisos).
- **Backend (`api-tamanaco/`)**:
  - `src/storage/`: ampliar `MediaPurpose`, `ALLOWED_MEDIA_PURPOSES`, `PURPOSE_PREFIX_MAP` y `PURPOSE_REQUIRED_ANY_PERMISSION` en `media-object.entity.ts`, `presign-upload.dto.ts` y `storage.service.ts`.
  - `src/tournaments/`: actualizar entidad `Tournament`, `CreateTournamentDto`, `UpdateTournamentDto`, `TournamentsService` (integrar `StorageService` en create/update/remove + exposición de `*Url`), `TournamentsSelfService`, endurecer `MatchesService` (`update()` escalar) y ampliar tests de `DOUBLES` en `matches.service.spec.ts` y `progression.service.spec.ts`.
- **Frontend (`front-tamanaco/`)**:
  - `src/app/shared/services/storage-upload.service.ts`: ampliar `MediaUploadPurpose`.
  - `src/app/features/tournaments/`: `models/tournament.model.ts`, `services/tournaments.service.ts`, utilidad de contraste hex, `match-result-modal` (slots claros Singles/Dobles, tarjetas de ganador, `.ui-*`/`<app-icon>`), `manage-tournaments` (modal con 3 `image-upload-field` + 3 pickers hex + tarjetas con identidad visual), `tournament-workspace` (hero con banner/logo/colores/patrocinante).
  - `src/app/features/finances/pages/player-self-profile/`: identidad visual en solo lectura dentro de *Mis Torneos*.

## 8. Preguntas Abiertas y Aprobación (Gate 1)

- [x] Todas las decisiones de negocio confirmadas con el Product Owner (secuencia 3 SPECs, UX clara de Slot 1/2 en Dobles, columnas de imagen como `TEXT`, `MediaObject.purpose` extendido, `primaryColor` `#041162`, solo imagen WebP para patrocinante, Backoffice + `/my-profile` sin ruta pública).
- [x] Sincronizado con Notion (`Pendiente Gate 1`): https://app.notion.com/p/44539948fd44811dbdb3ce6ea1301914?pvs=204
- [x] **Aprobado por el usuario (Gate 1)** para pasar a Equipo 2 (`team-2-design`).
