# [SPEC-033] Integración de Neon Object Storage (NOS) y Subida Directa WebP

- **Estado**: `Listo para Despliegue` (Gate 1 y Gate 2 aprobados el 2026-12-28; Verificadores y SQA `PASS`)
- **Fecha**: 2026-12-28
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44539948fd4481dbb121cdc976b7fa87?pvs=204 *(Nota: la propiedad de texto `Spec en Git` quedó omitida por quirk de validación MCP en nombres con espacios; la ruta exacta consta en el cuerpo de la página).*
- **Rama objetivo**: `feature/SPEC-033-neon-object-storage-webp-uploads`
- **Referencia arquitectónica**: [02-contenedores-tamanaco.drawio](../../diagrams/02-contenedores-tamanaco.drawio)

---

## 1. Problema y Objetivo

Actualmente las fotografías de jugadores (`Player.photoOne` y `Player.photoTwo`) se almacenan como cadenas de texto / Data URLs en Base64 generadas con `FileReader.readAsDataURL()` directamente desde el cliente (`image-upload-field`), sin optimización de formato ni un servicio de almacenamiento de objetos dedicado. Esto incrementa el peso de los payloads JSON y de la base de datos PostgreSQL, dificulta la caché en navegador, expone el backend a cargas innecesarias y no ofrece una base reutilizable para logos de clubes ni portadas de torneos.

**Objetivo**: Integrar **Neon Object Storage (NOS, API compatible con S3)** alineado con el diagrama de contenedores `02-contenedores-tamanaco.drawio`, implementando compresión **WebP** en el navegador, subida directa mediante **URLs prefirmadas (`PUT`)**, máquina de estados transaccional (`MediaObject`) para evitar pérdida de fotos o archivos huérfanos, visualización consistente en las vistas de jugadores y una arquitectura extensible para logos y portadas de torneos.

## 2. Alcance

### Incluido (In Scope)

1. **Compresión y redimensionado WebP en Frontend (`front-tamanaco/`)**:
   - Redimensionado proporcional en cliente (lado mayor máx. `1200 px`, sin agrandar imágenes más pequeñas) y compresión a **`image/webp`** mediante Canvas / `toBlob('image/webp', quality)` antes de cualquier subida.
   - Validación previa de MIME permitido (`image/jpeg`, `image/png`, `image/webp`) y peso máximo de archivo origen y WebP resultante.
   - Preview inmediata de la imagen, estado/progreso visual de subida y opción de eliminar/reemplazar.
   - Si el navegador no soporta codificación WebP o falla la compresión, mostrar un error claro en UI y **no subir el archivo crudo** ni solicitar URL prefirmada.
   - Extender el componente existente `image-upload-field` respetando el sistema de diseño `.ui-*` y `<app-icon>` (sin glifos textuales como `✕`).

2. **Subida directa con URLs prefirmadas (S3 API) y puerto desacoplado (`ObjectStoragePort`)**:
   - Nuevo endpoint autenticado en `api-tamanaco/` (`POST /storage/presign-upload`) que recibe `purpose` (`'player-photo'`, preparado para extenderse a `'club-logo'`, `'tournament-cover'`), `contentType: 'image/webp'` y `fileSize`.
   - El acceso al proveedor de objetos se abstrae mediante una **interfaz/puerto `ObjectStoragePort`** (`OBJECT_STORAGE_PORT`) con adaptador inicial **`S3CompatibleStorageAdapter`** para Neon Object Storage (facilitando migración futura a Cloudflare R2, Supabase Storage o Google Cloud Storage sin tocar `StorageService` ni `PlayersService`).
   - El backend valida autenticación y RBAC (`storage:upload` + permiso del dominio según `purpose`), MIME estricto (`image/webp`), límite de tamaño y **cuota de `PENDING` activos por usuario** (`máx. 10`); genera un `objectKey` único y una **URL prefirmada `PUT`** de corta expiración (`300 s`) con firma estricta de `Content-Type` y `Content-Length` exacto; registra el objeto en estado **`PENDING`**.
   - El frontend sube el binario WebP directamente a NOS mediante **`HTTPS PUT`** usando la URL prefirmada, **sin pasar el archivo por NestJS ni exponer credenciales S3 en el navegador**.

3. **Máquina de estados y consistencia transaccional (`MediaObject` en `sql/` + `api-tamanaco/`)**:
   - Nueva tabla **`MediaObject`** (o equivalente definida en Diseño) reflejada en `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql` **más** un script SQL aditivo e idempotente para Neon dev (sin ejecutar `drop.sql`).
   - Ciclo de vida explícito de cada objeto en NOS:
     - `PENDING`: URL prefirmada emitida; aún no vinculado a una entidad persistida.
     - `CONFIRMED`: vinculado exitosamente al jugador (o entidad futura) dentro de la transacción de `POST /players` o `PATCH /players/:id`; **protegido contra borrado automático**.
     - `PENDING_DELETE` (o `SUPERSEDED` → `PENDING_DELETE`): cuando una edición reemplaza `photoOne`/`photoTwo`, cuando se limpia una foto o cuando se elimina el jugador, el objeto anterior pasa a borrado diferido / se elimina en NOS **después** de confirmar el commit en BD.
   - Si la creación/edición del jugador falla o se cancela antes del commit, el objeto nuevo queda en `PENDING` y **no** se confirma ni se pierde la foto anterior ya `CONFIRMED`.
   - Servicio reutilizable + endpoint controlado exclusivo para **`ADMIN`** (preparado para futuro cron externo) para limpiar huérfanos: solo objetos `PENDING` vencidos (> TTL, p. ej. 24 h) y `PENDING_DELETE`. Un fallo transitorio en NOS durante el borrado post-commit no revierte ni rompe la transacción de BD; el objeto permanece en `PENDING_DELETE` para reintento.

4. **Descarga / visualización de imágenes (URL pública controlada)**:
   - El bucket NOS opera con **URL pública controlada** (`STORAGE_PUBLIC_BASE_URL`) para evitar viajes constantes a la API y descargas intermedias.
   - En `Player.photoOne` y `Player.photoTwo` (y `MediaObject.objectKey`) se almacena el **`objectKey` relativo** (ej. `players/<uuid>.webp`), de modo que cambiar de proveedor o dominio no obligue a reescribir filas en BD.
   - El backend resuelve y expone **`photoOneUrl` / `photoTwoUrl`** a partir de `STORAGE_PUBLIC_BASE_URL + '/' + objectKey` (manteniendo compatibilidad con URLs legadas `http(s)://` o `data:image/` si existieran).
   - Visualizar correctamente las fotografías en `players-table`, `details-player` y como preview inicial en edición (`player-create-form`).

5. **Configuración, seguridad e infraestructura**:
   - Documentar en `api-tamanaco/.env.example` (sin commitear secretos): endpoint S3 de NOS, región, bucket, access key, secret key, TTL de URLs prefirmadas (`PUT` / `GET` si aplica), TTL de limpieza de huérfanos y base URL pública opcional.
   - Documentar y validar la política **CORS** del bucket NOS para los orígenes de desarrollo (`http://localhost:4200`) y producción en **Vercel** (métodos `PUT`, `GET`, `HEAD` y cabeceras `Content-Type`).

### Excluido (Out of Scope)

- UI y flujos de subida de imágenes para **logos de clubes** o **portadas de torneos** (solo queda preparada la base extensible en `MediaObject` y `purpose`).
- Compresión, redimensionado o transcodificación de imágenes en el backend (NestJS).
- Planificador cron embebido dentro del contenedor Cloud Run (se expone servicio y endpoint `ADMIN` reutilizables).
- Cambios de permisos para el rol `PLAYER` en módulos operativos.
- Migración masiva automática de posibles Data URLs Base64 históricos existentes en Neon dev (se conserva compatibilidad de lectura o limpieza manual controlada si existieran).

## 3. Actores y Permisos (RBAC)

Con `SPEC-033`, el sistema pasa de **26 a 28 permisos** en `sql/insert-rbac.sql` (con script aditivo e idempotente para Neon dev), manteniendo 3 roles (`ADMIN`, `STAFF`, `PLAYER`):

- **`storage:upload`** (`ADMIN`, `STAFF`; nunca `PLAYER`): habilita `POST /storage/presign-upload` (exigiendo además el permiso de dominio correspondiente al `purpose`).
- **`storage:cleanup`** (exclusivo `ADMIN`): habilita la limpieza destructiva de objetos huérfanos (`POST /storage/cleanup-orphans`).

| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| **`ADMIN`** | Solicitar URLs prefirmadas (`storage:upload` + permiso de dominio) para `player-photo` (y futuros `purpose`); crear/editar/eliminar jugadores con fotos; ejecutar limpieza manual de objetos huérfanos (`POST /storage/cleanup-orphans` con **`storage:cleanup`**) | Nunca recibe credenciales S3 en el navegador |
| **`STAFF`** | Solicitar URLs prefirmadas (`storage:upload` + `players:create`/`players:update`) únicamente para `purpose: 'player-photo'`; crear/editar/eliminar jugadores con fotos | **No** posee `storage:cleanup` (`403 Forbidden`); no puede solicitar `purpose` fuera de sus permisos ni confirmar objetos subidos por otro usuario |
| **`PLAYER`** | Visualizar su propia ficha (incl. su foto si existe) mediante `players:read_self` | Recibe `403 Forbidden` en `POST /storage/presign-upload` y `POST /storage/cleanup-orphans` |
| **No autenticado** | Ninguna sobre endpoints protegidos de storage | Recibe `401 Unauthorized` |

## 4. Historias de Usuario

- **HU-1**: Como `ADMIN` o `STAFF`, quiero seleccionar o arrastrar una foto de jugador (`photoOne`/`photoTwo`), ver una preview inmediata y observar el progreso mientras se comprime a WebP y se sube a NOS, para ahorrar tiempo y confirmar que la carga finalizó antes de guardar.
- **HU-2**: Como `ADMIN` o `STAFF`, quiero recibir un mensaje de error claro si el archivo no tiene un formato válido, excede el tamaño permitido, falla la compresión o mi navegador no soporta codificación WebP, para saber que no se subió el archivo crudo y poder corregirlo.
- **HU-3**: Como responsable de arquitectura/seguridad, quiero que las imágenes se suban directamente desde el navegador a NOS mediante URLs prefirmadas `PUT` de corta expiración, para no sobrecargar NestJS con binarios ni exponer credenciales S3 en el cliente.
- **HU-4**: Como `ADMIN` o `STAFF`, quiero que una foto nueva solo quede confirmada si `POST /players` o `PATCH /players/:id` confirma su transacción, y que un fallo o cancelación nunca elimine ni altere la foto anterior ya guardada, para no perder imágenes válidas.
- **HU-5**: Como `ADMIN` o `STAFF`, quiero que al reemplazar o eliminar una foto (o al eliminar un jugador), los objetos anteriores pasen a borrado diferido y se eliminen en NOS tras confirmar el commit en BD, para evitar acumulación innecesaria de archivos.
- **HU-6**: Como `ADMIN`, `STAFF` o `PLAYER` (en su propia ficha), quiero visualizar las fotos del jugador correctamente en el listado, la ficha de detalle y la precarga de edición sin exponer credenciales de almacenamiento.
- **HU-7**: Como `ADMIN`, quiero ejecutar de forma segura una limpieza de objetos huérfanos (`PENDING` vencidos > TTL y `PENDING_DELETE`) que proteja estrictamente los objetos `CONFIRMED`, para mantener controlado el espacio en NOS.

## 5. Reglas de Negocio

1. **RN-1 (Formato WebP estricto)**: Toda imagen aceptada para subida a NOS debe comprimirse en cliente a **`image/webp`**. El backend rechaza cualquier `presign-upload` con `contentType` distinto de `image/webp`.
2. **RN-2 (Validación de entrada y límites)**: El cliente solo acepta archivos `image/jpeg`, `image/png` o `image/webp`, redimensiona proporcionalmente a un lado mayor máximo (propuesto: `1200 px`) y valida peso máximo tanto del archivo origen (propuesto: `10 MB`) como del binario WebP resultante (propuesto: `2 MB`). El backend valida también `fileSize` > 0 y `<=` límite configurado.
3. **RN-3 (No bypass de compresión)**: Si el navegador no soporta codificación WebP (`canvas.toBlob` no devuelve `image/webp`) o falla la compresión, se bloquea la subida y se muestra error claro; **jamás** se sube el archivo original sin comprimir.
4. **RN-4 (URLs prefirmadas de corta expiración, firma estricta y claves únicas)**: Cada `presign-upload` genera un `objectKey` único y no predecible (prefijado por `purpose`, p. ej. `players/<uuid>.webp`) y una URL prefirmada `PUT` de expiración corta (`300 s`) con firma S3 estricta de `Content-Type: image/webp` y `Content-Length` exacto. El backend nunca devuelve ni expone `accessKey`, `secretKey` ni credenciales S3.
5. **RN-5 (Transiciones válidas de `MediaObject` y propiedad)**:
   - Al emitir URL prefirmada → se inserta en `PENDING` con `uploadedByProfileKey`.
   - Al vincular en `POST /players` o `PATCH /players/:id` → `PENDING` → **`CONFIRMED`** (validando que el `objectKey` exista, corresponda al `purpose` esperado, no pertenezca ya a otra entidad y haya sido solicitado por el mismo usuario o por `ADMIN`).
   - Al reemplazar/limpiar foto o eliminar jugador → `CONFIRMED` → **`PENDING_DELETE`**.
   - Ninguna transición puede revertir un objeto `PENDING_DELETE` a `CONFIRMED` ni confirmar un `objectKey` inexistente.
6. **RN-6 (Consistencia transaccional en alta y edición)**: La transición a `CONFIRMED` (y el marcado del objeto anterior a `PENDING_DELETE`) ocurre dentro de la misma transacción de BD de `POST /players` / `PATCH /players/:id` / `DELETE /players/:id`. Si la transacción falla o el usuario cancela antes de guardar, el objeto nuevo permanece en `PENDING` y la foto anterior `CONFIRMED` queda intacta.
7. **RN-7 (Borrado en NOS únicamente post-commit)**: La llamada `DeleteObject` hacia NOS para los objetos marcados como `PENDING_DELETE` se ejecuta **únicamente después** de confirmar (`commit`) la transacción en BD. Si NOS falla transitoriamente, no se revierte el commit ni se devuelve error 500 al flujo de jugador; el registro queda en `PENDING_DELETE` para posterior reintento mediante limpieza.
8. **RN-8 (Protección de `CONFIRMED` en limpieza de huérfanos)**: El servicio/endpoint de limpieza de huérfanos únicamente elimina de NOS y depura registros que estén en estado `PENDING` con antigüedad mayor al TTL configurado (propuesto: `24 h`) o en estado `PENDING_DELETE`. **Bajo ninguna circunstancia** puede eliminar objetos en estado `CONFIRMED`.
9. **RN-9 (Control RBAC estricto y extensibilidad de `purpose`)**: `POST /storage/presign-upload` exige el permiso dedicado **`storage:upload`** más el permiso de dominio del `purpose` solicitado (para `player-photo`: `players:create` o `players:update`). La limpieza de huérfanos exige **`storage:cleanup`** (exclusivo `ADMIN`). El contrato soporta añadir futuros `purpose` (`club-logo`, `tournament-cover`) sin modificar la tabla `MediaObject`.
10. **RN-10 (Estándar UI/UX)**: `image-upload-field` debe reutilizar tokens y clases `.ui-*`, iconos `<app-icon>` (sin glifos `✕`), estados accesibles (`role="alert"` en error, progreso claro) y compatibilidad SSR (`isPlatformBrowser` / `typeof window !== 'undefined'` cuando acceda a `Canvas` / `URL.createObjectURL`).
11. **RN-11 (Puerto desacoplado de proveedor)**: Toda interacción del backend con NOS pasa exclusivamente por la interfaz **`ObjectStoragePort`** (token DI `OBJECT_STORAGE_PORT`) y su adaptador inicial `S3CompatibleStorageAdapter`, de modo que migrar a Cloudflare R2, Supabase Storage o Google Cloud Storage no requiera modificar `StorageService`, `PlayersService` ni controladores.
12. **RN-12 (Controles anti-abuso)**: Se limita a máx. **`10` objetos `PENDING` activos por `profileKey`** (`429 Too Many Requests` si se supera) y se almacena el **`objectKey` relativo** en `Player.photoOne`/`photoTwo`, componiendo `photoOneUrl`/`photoTwoUrl` desde `STORAGE_PUBLIC_BASE_URL` al responder.

## 6. Criterios de Aceptación (Given / When / Then)

### Escenario 1: Compresión WebP y subida directa exitosa al crear jugador
- **Given** un usuario autenticado con rol `ADMIN` o `STAFF` en el formulario de creación de jugador
- **When** selecciona una imagen `image/jpeg` o `image/png` válida de `2400×1800 px`, espera la compresión y progreso de subida a NOS y guarda el jugador (`POST /players`)
- **Then** la imagen se redimensiona proporcionalmente a máx. `1200 px` de lado mayor, se codifica a `image/webp`, el backend registra `MediaObject` en `PENDING` y emite URL prefirmada `PUT`, el navegador sube el binario directamente a NOS sin pasar por NestJS, y al confirmar `POST /players` el registro pasa a `CONFIRMED` y `Player.photoOne` guarda la referencia válida.

### Escenario 2: Rechazo por MIME no permitido, peso excedido o fallo/no soporte WebP
- **Given** un usuario en el formulario de jugador
- **When** intenta subir un archivo con MIME no permitido (p. ej. `application/pdf` o `image/gif`), que excede el peso máximo, o cuyo navegador no soporta codificación `image/webp` / falla `toBlob`
- **Then** `image-upload-field` muestra un error claro (`role="alert"`), **no** llama a `POST /storage/presign-upload`, **no** ejecuta ningún `PUT` a NOS y **no** sube el archivo crudo.

### Escenario 3: Fallo o cancelación al crear o editar jugador
- **Given** un jugador existente con `photoOne` en estado `CONFIRMED` (o un alta nueva en curso) y una nueva imagen recién subida a NOS (`MediaObject` en `PENDING`)
- **When** el usuario cancela el formulario o `POST /players` / `PATCH /players/:id` falla y hace rollback en BD
- **Then** el objeto nuevo permanece en `PENDING`, **no** pasa a `CONFIRMED`, y si era una edición la foto anterior `CONFIRMED` permanece intacta y visible.

### Escenario 4: Reemplazo de `photoOne`/`photoTwo` en edición de jugador
- **Given** un jugador con `photoOne` apuntando al objeto `A` en estado `CONFIRMED`
- **When** el usuario sube una nueva imagen `B` (`PENDING`) y guarda `PATCH /players/:id`
- **Then** dentro de la transacción `B` pasa a `CONFIRMED`, `A` pasa a `PENDING_DELETE`, `Player.photoOne` apunta a `B`, y solo **después** del commit se invoca el borrado de `A` en NOS.

### Escenario 5: Eliminación de foto o de jugador con fallo transitorio en NOS
- **Given** un jugador con foto(s) en estado `CONFIRMED`
- **When** el usuario quita la foto en edición (`photoOne: null`) o elimina el jugador (`DELETE /players/:id`), incluso si NOS responde temporalmente con error al ejecutar `DeleteObject` post-commit
- **Then** la transacción de BD se confirma exitosamente (no se revierte ni falla el endpoint), el objeto queda marcado como `PENDING_DELETE` para posterior limpieza y no vuelve a referenciarse en `Player`.

### Escenario 6: Limpieza de huérfanos exclusiva de `ADMIN`
- **Given** registros en `MediaObject`: un `PENDING` vencido (> TTL 24 h), un `PENDING` reciente (< TTL), un `PENDING_DELETE` y un `CONFIRMED`
- **When** un usuario `ADMIN` ejecuta el endpoint de limpieza de huérfanos
- **Then** se eliminan de NOS y depuran únicamente el `PENDING` vencido y el `PENDING_DELETE`; tanto el `PENDING` reciente como el `CONFIRMED` permanecen intactos.

### Escenario 7: Control de acceso RBAC
- **Given** distintos tipos de cliente intentando acceder a `/storage/**`
- **When** un cliente sin token llama a `POST /storage/presign-upload` o limpieza; un `PLAYER` llama a cualquiera de los dos; o un `STAFF` llama a la limpieza de huérfanos
- **Then** el cliente sin token recibe `401 Unauthorized`, `PLAYER` recibe `403 Forbidden` en ambos endpoints, y `STAFF` puede usar `presign-upload` para `player-photo` pero recibe `403 Forbidden` en la limpieza de huérfanos.

### Escenario 8: Visualización de fotografías sin exponer credenciales S3
- **Given** un jugador con `photoOne` y `photoTwo` confirmados en NOS
- **When** se renderizan `players-table`, `details-player` y el modo edición de `player-create-form`
- **Then** las imágenes se muestran correctamente usando la estrategia aprobada (URL pública controlada o URL prefirmada `GET`) y ninguna respuesta de API ni bundle frontend incluye credenciales S3 (`accessKey`/`secretKey`).

## 7. Impacto Estimado por Capa

- **BD (`sql/`)**: pasa de **39 a 40 tablas** agregando `MediaObject` (PK, `objectKey` UNIQUE, `bucket`, `purpose`, `contentType`, `fileSize`, `status` con CHECK, `entityType`, `entityKey`, `uploadedByProfileKey`, `expiresAt`, `createdAt`, `updatedAt`, `deletedAt`, índices para consultas de limpieza). Actualizar `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql` y crear script aditivo idempotente `sql/apply-media-object-update.sql` para Neon dev.
- **Backend (`api-tamanaco/`)**: nuevo módulo `src/storage/` (SDK S3 compatible con NOS, `MediaObject` entity/repository, `StorageService` con `presignUpload`, `confirmObject`, `markPendingDelete`, `deleteObjectsBestEffort`, `cleanupOrphans`, `StorageController`, DTOs `class-validator`), integración transaccional en `PlayersService`, y documentación en `api-tamanaco/.env.example`.
- **Frontend (`front-tamanaco/`)**: utilitario/servicio de compresión WebP en cliente (SSR-safe), `StorageService` (solicitud de presign + `PUT` directo con reporte de progreso), extensión de `image-upload-field` con `.ui-*` y `<app-icon>`, actualización de `player-create-form`, `players-table`, `details-player` y modelos de jugador.
- **Infraestructura / NOS**: configuración de bucket, credenciales en entornos de dev/Cloud Run, política CORS del bucket NOS para `http://localhost:4200` y dominio de Vercel.

## 8. Decisiones Confirmadas y Aprobación (Gate 1)

Decisiones congeladas por el Product Owner el **2026-12-28**:

1. **Estrategia de lectura / descarga en NOS**: **Bucket público con URL pública controlada** (`STORAGE_PUBLIC_BASE_URL`) para evitar viajes constantes a la API. En `Player.photoOne` / `Player.photoTwo` se almacena el **`objectKey` relativo** (ej. `players/<uuid>.webp`) y el backend compone `photoOneUrl` / `photoTwoUrl` al responder (compatibilidad con URLs legadas `http(s)://` o `data:image/`).
2. **Parámetros por defecto**: lado mayor **`1200 px`**, calidad WebP **`0.80`**, peso máx. archivo origen **`10 MB`**, peso máx. WebP resultante **`2 MB`**, expiración de URL prefirmada `PUT` **`300 s` (5 min)**, TTL de limpieza para `PENDING` huérfanos **`24 h`** y cuota de **`10` `PENDING` activos por usuario**.
3. **Permisos RBAC (26 → 28 permisos)**: se agregan **`storage:upload`** (`ADMIN`, `STAFF`; doble chequeo por `purpose`) y **`storage:cleanup`** (exclusivo `ADMIN`) en `sql/insert-rbac.sql` + parche aditivo idempotente para Neon dev.
4. **Interfaz desacoplada en backend**: patrón *Ports & Adapters* mediante **`ObjectStoragePort`** (`OBJECT_STORAGE_PORT`) y adaptador inicial `S3CompatibleStorageAdapter` para permitir cambio futuro a Cloudflare R2, Supabase Storage o Google Cloud Storage.

### Checklist Gate 1
- [x] Ambigüedades y 3 preguntas abiertas resueltas con el Product Owner.
- [x] Sincronizado con Notion ([SPEC-033](https://app.notion.com/p/44539948fd4481dbb121cdc976b7fa87?pvs=204)).
- [x] **Aprobado por el usuario (Gate 1)** — habilitado Equipo 2 (`team-2-design`).
