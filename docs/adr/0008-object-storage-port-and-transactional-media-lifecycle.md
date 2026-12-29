# ADR-0008: Puerto Desacoplado `ObjectStoragePort` y Ciclo de Vida Transaccional de Medios

- **Fecha**: 2026-12-28
- **Estado**: `Aceptado`
- **Contexto / Spec**: [SPEC-033](file:///c:/Users/PC/Documents/GitHub/tamanaco-tennis-management/docs/specs/SPEC-033-neon-object-storage-webp-uploads/spec.md)

## Contexto

El sistema Tamanaco Tennis Management almacenaba las fotografías de jugadores (`Player.photoOne` y `Player.photoTwo`) como Data URLs Base64 directamente en PostgreSQL. Al migrar a **Neon Object Storage (NOS, API compatible con S3)** según [02-contenedores-tamanaco.drawio](../diagrams/02-contenedores-tamanaco.drawio), surgen cuatro decisiones arquitectónicas clave:

1. Evitar el acoplamiento fuerte del backend (`api-tamanaco/`) a un proveedor específico (hoy NOS; mañana potencialmente Cloudflare R2, Supabase Storage o Google Cloud Storage).
2. Equilibrar rendimiento de lectura, costo de API y facilidad de migración de dominio al servir imágenes.
3. Garantizar consistencia entre PostgreSQL y el almacenamiento de objetos externo (evitando perder fotos válidas en rollbacks o dejar archivos huérfanos indefinidamente).
4. Minimizar el riesgo de seguridad y abuso sobre un servicio externo con credenciales de escritura/borrado.

## Opciones Consideradas

### 1. Conexión con el proveedor de objetos
- **Opción A**: Usar `S3Client` (`@aws-sdk/client-s3`) directamente dentro de `StorageService`.
  - *Desventaja*: acopla el dominio al SDK de AWS; migrar a GCS o a un SDK nativo exige modificar servicios y pruebas de negocio.
- **Opción B (elegida)**: Patrón **Ports & Adapters** con una interfaz agnóstica **`ObjectStoragePort`** (token DI `OBJECT_STORAGE_PORT`) y adaptador inicial **`S3CompatibleStorageAdapter`**.

### 2. Lectura y valor almacenado en BD
- **Opción A**: Bucket privado + URLs prefirmadas `GET` generadas por la API en cada lectura.
  - *Desventaja*: añade latencia y tráfico constante hacia la API, rompe la caché HTTP estable en navegador y dificulta tablas con múltiples fotos.
- **Opción B**: Bucket público guardando la URL absoluta completa en `Player.photoOne`/`photoTwo`.
  - *Desventaja*: acopla los registros en BD al dominio del proveedor; cambiar de bucket/CDN exige `UPDATE` masivo en producción.
- **Opción C (elegida)**: **Bucket público con URL pública controlada** (`STORAGE_PUBLIC_BASE_URL`) + almacenamiento del **`objectKey` relativo** (ej. `players/<uuid>.webp`) en `Player.photoOne`/`photoTwo` y `MediaObject.objectKey`, resolviendo `photoOneUrl`/`photoTwoUrl` en el backend.

### 3. Consistencia BD ↔ Storage externo
- **Opción A**: Borrar o subir imágenes dentro de la transacción de BD o antes del `commit`.
  - *Desventaja*: si la transacción hace rollback, la foto anterior ya borrada se pierde definitivamente.
- **Opción B (elegida)**: Máquina de estados en tabla **`MediaObject`** (`PENDING` → `CONFIRMED` → `PENDING_DELETE`): confirmación y marcado de borrado ocurren dentro de la transacción de BD; el `DeleteObject` físico en NOS se ejecuta **únicamente post-commit** en modo *best-effort*, con limpieza posterior vía endpoint `ADMIN`.

### 4. Permisos RBAC y controles anti-abuso
- **Opción A**: Reutilizar `players:create`/`players:update` y `accounts:manage`.
  - *Desventaja*: mezcla gestión de cuentas con borrado destructivo en un servicio externo.
- **Opción B (elegida)**: Agregar **2 permisos dedicados** (`storage:upload` para `ADMIN`/`STAFF` + verificación del permiso de dominio del `purpose`, y `storage:cleanup` exclusivo de `ADMIN`), pasando de 26 a **28 permisos**. Además, aplicar firma S3 estricta (`ContentType` + `ContentLength`), cuota de `10` `PENDING` activos por `profileKey` y verificación de `uploadedByProfileKey` al confirmar.

## Decisión

Se adopta la combinación de las opciones **1B + 2C + 3B + 4B**:

1. Toda operación de storage en `api-tamanaco/` depende exclusivamente de `ObjectStoragePort` (`OBJECT_STORAGE_PORT`), registrado con `S3CompatibleStorageAdapter` en `StorageModule`.
2. Se persiste siempre el `objectKey` relativo y se entrega al frontend `photoOneUrl` / `photoTwoUrl` (con compatibilidad de lectura para URLs legadas `http(s)://` o `data:image/`).
3. `MediaObject` gobierna el ciclo de vida transaccional y protege los objetos `CONFIRMED` frente a la limpieza automática.
4. `storage:upload` y `storage:cleanup` aíslan las capacidades de subida y borrado en el servicio externo.

## Consecuencias

- **Positivas**:
  - Cambiar entre NOS, Cloudflare R2 o Supabase (S3) requiere solo variables de entorno; migrar a GCS u otro proveedor requiere solo un nuevo adaptador implementando `ObjectStoragePort`.
  - Las descargas de imágenes van directo del bucket público al navegador con caché HTTP estable y sin viajes extra a NestJS.
  - Rollbacks o cancelaciones jamás borran una foto `CONFIRMED`; fallos transitorios de NOS no rompen mutaciones de jugadores.
  - Menor superficie de ataque gracias al mínimo privilegio, firmas estrictas de subida y cuotas de `PENDING`.
- **Negativas / Trade-offs**:
  - Añade 1 tabla (`MediaObject`), 1 FK (`MediaObject_Profile_FK`) y 2 permisos RBAC (28 en total).
  - Requiere ejecutar periódicamente (manual o mediante cron futuro) el endpoint `POST /storage/cleanup-orphans` para depurar `PENDING` vencidos y `PENDING_DELETE` que hayan fallado post-commit.
  - El bucket público expone las fotos de jugadores a quien conozca la URL no predecible (`UUID v4`).
- **Acciones requeridas**:
  - Actualizar `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `sql/insert-rbac.sql` y crear script aditivo idempotente `sql/apply-media-object-update.sql`.
  - Instalar `@aws-sdk/client-s3` y `@aws-sdk/s3-request-presigner` en `api-tamanaco/`.
  - Configurar variables `STORAGE_*` y política CORS en el bucket NOS (dev + Vercel).
