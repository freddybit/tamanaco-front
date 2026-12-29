# [SPEC-038] Metadatos de Aplicación, Páginas Legales y Endurecimiento de Seguridad

- **Estado**: `Aprobado`
- **Fecha**: 2026-12-29
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44539948fd4481c8a9d9c2ef90592438?pvs=204
- **Rama objetivo**: `feature/SPEC-038-app-metadata-legal-pages-and-security-hardening`

---

## 1. Problema y Objetivo
La plataforma **Tamanaco Asociación Deportiva** (`https://tamanaco-tennis-management.vercel.app`) ya opera en producción con gestión de jugadores, torneos, finanzas, PDFs institucionales y flyers 9:16, pero presenta tres brechas críticas:

1. **Identidad digital y metadatos incompletos**: al compartir enlaces en WhatsApp/Instagram/X no se muestra vista previa (Open Graph / Twitter Cards), no existe `manifest.webmanifest` para instalación móvil (PWA), no existe `robots.txt` para excluir rutas privadas y todas las pestañas comparten el mismo `<title>`.
2. **Transparencia legal y privacidad**: la aplicación procesa datos personales sensibles (cédula de identidad, correo, teléfono, fotografías en Neon Object Storage utilizadas en cuadros y flyers 9:16, historial deportivo y relaciones de cuenta) sin páginas públicas de **Política de Privacidad** ni **Términos y Condiciones** ni canal de contacto oficial visible (`tamanaco.ven@gmail.com`).
3. **Vulnerabilidades de seguridad reales detectadas en auditoría** (Alta y Media): ausencia de rate limiting en `POST /auth/login` (fuerza bruta por cédula/correo), falta de límite `@MaxLength(72)` en `LoginDto.password`, ausencia de cabeceras HTTP de seguridad (`helmet` en Cloud Run y `headers`/`CSP` en Vercel), `rejectUnauthorized: false` hacia PostgreSQL, DTO `interface` sin validar en `POST /place`, `photoOne`/`photoTwo` sin validación de esquema/longitud, `Profile.hashPassword` sin `select: false`, dependencia `mysql2` sin uso, `BCRYPT_SALT_ROUNDS = 10`, y cierre prematuro de sesión frontend ante errores transitorios `5xx`/red.

El objetivo de **`SPEC-038`** es cerrar los tres frentes en una sola iteración **sin cambios de esquema en BD (`0` DDL)**.

## 2. Alcance
### Incluido (In Scope)
1. **Metadatos, SEO y PWA (`front-tamanaco/`)**
   - Completar `src/index.html` con `<meta name="description">`, `<meta name="theme-color" content="#041162">`, `<meta name="author" content="Tamanaco Asociación Deportiva">`, `<link rel="canonical" href="https://tamanaco-tennis-management.vercel.app/">`, **Open Graph** (`og:type`, `og:site_name`, `og:title`, `og:description`, `og:url`, `og:locale` = `es_VE`, `og:image`) y **Twitter Cards** (`twitter:card` = `summary_large_image`, `twitter:title`, `twitter:description`, `twitter:image`).
   - Crear `public/manifest.webmanifest` (nombre corto/completo, `theme_color`, `background_color`, `display: standalone`, íconos existentes `/images/logos/tamanaco-favicon.png` / `tamanaco-logo.png`, `lang: es-VE`) y referenciarlo en `index.html`.
   - Crear `public/robots.txt` permitiendo `/` y `/legal/` y bloqueando `/backoffice/` y `/my-profile`.
   - Implementar `TitleStrategy` y títulos por ruta en `app.routes.ts` con formato `<Sección> · Tamanaco Asociación Deportiva`.

2. **Aspectos Legales y Privacidad (`front-tamanaco/`)**
   - Crear módulo/vistas públicas standalone bajo `AuthLayout`:
     - `/legal/privacidad` (**Política de Privacidad y Protección de Datos**).
     - `/legal/terminos` (**Términos y Condiciones de Uso**).
   - Contenido institucional en español venezolano:
     - Titular: **Tamanaco Asociación Deportiva** (Venezuela).
     - Contacto oficial: **`tamanaco.ven@gmail.com`**.
     - Inventario transparente de datos tratados: identificación (nombre, cédula), contacto (correo, teléfono), ubicación opcional, fotografías deportivas (almacenadas en Neon Object Storage y utilizadas en fichas, cuadros y flyers 9:16), historial de partidos/torneos y movimientos financieros.
     - Proveedores tecnológicos (encargados de tratamiento): **Neon** (PostgreSQL y Object Storage), **Google Cloud Run** (API backend) y **Vercel** (frontend web).
     - Almacenamiento técnico local: uso exclusivo de `localStorage` para el token de sesión (`tamanaco_access_token`), sin cookies de rastreo ni publicidad de terceros.
     - Cláusula de uso de imagen deportiva (cuadros, resultados y flyers compartibles) y mención explícita de **autorización de representantes legales para menores de edad** (referencia LOPNNA / marco venezolano).
     - Derechos del titular (acceso, rectificación, actualización y solicitud de eliminación vía `tamanaco.ven@gmail.com`).
   - Enlazar ambas páginas desde `auth-footer`, `backoffice-footer`, `login` y `player-self-profile` (con navegación clara de regreso).

3. **Endurecimiento de Seguridad (`api-tamanaco/`, `front-tamanaco/`, `.github/workflows/ci.yml` — 0 cambios DDL)**
   - **Rate Limiting y protección de login**:
     - Instalar `@nestjs/throttler` con tope global razonable (ej. `120` req/min por IP) y límite estricto en `POST /auth/login` (ej. `8` intentos/min por IP).
     - Habilitar `app.set('trust proxy', 1)` en Express (`main.ts`) para leer la IP real detrás del proxy de Google Cloud Run.
     - Añadir `@MaxLength(255)` en `LoginDto.identifier` y `@MaxLength(72)` en `LoginDto.password` (mitiga DoS de CPU en `bcryptjs`).
   - **Cabeceras de seguridad HTTP**:
     - Backend (`main.ts`): instalar `helmet`, deshabilitar `x-powered-by` y fijar límite explícito `express.json({ limit: '1mb' })` / `express.urlencoded({ extended: true, limit: '1mb' })`.
     - Frontend (`vercel.json`): agregar bloque `headers` con `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` y `Content-Security-Policy` compatible con Vercel, `https://api-tamanaco-206025045124.us-east5.run.app`, Neon Object Storage (`https://*.aws.neon.tech`), `blob:`/`data:` (PDFs, WebP y Canvas PNG) y estilos inline de Angular.
   - **TLS estricto hacia PostgreSQL (`app.module.ts`)**:
     - Usar `rejectUnauthorized: true` por defecto en conexiones remotas, permitiendo sobrescribir explícitamente mediante `DB_SSL_REJECT_UNAUTHORIZED=false` solo si un entorno lo requiere.
   - **Validación estricta de DTOs y entidad `Profile`**:
     - Migrar `CreatePlaceDto` (y revisar `CreatePlayerClubDto` / `CreateVerificationDto` en `shared/dto/`) de `interface` a `class` con decoradores `class-validator`.
     - Endurecer `CreatePlayerDto.photoOne` y `photoTwo` con `@MaxLength(500)` y validador de esquema seguro (rechazar `javascript:`, `vbscript:`, `data:text/html`).
     - Marcar `Profile.hashPassword` con `@Column({ ..., select: false })` en TypeORM y usar `.addSelect('profile.hashPassword')` explícitamente solo en los métodos de repositorio utilizados para login.
   - **Higiene de dependencias y resiliencia de sesión**:
     - Eliminar dependencia sin uso `mysql2` de `api-tamanaco/package.json` (`package-lock.json`).
     - Incrementar `BCRYPT_SALT_ROUNDS` de `10` a `12` para nuevos hashes (100% compatible con hashes existentes).
     - En `front-tamanaco/src/app/features/auth/services/auth.service.ts`, hacer que `ensureSession()` y `refreshSession()` limpien la sesión local **únicamente ante `401` o `403`**, preservándola ante fallos transitorios de red o `5xx`.
     - Añadir paso de auditoría `npm audit --audit-level=high` en `.github/workflows/ci.yml` (sin bloquear despliegues por alertas transitivas sin parche o documentando política).

### Excluido (Out of Scope)
- Cambios de esquema en base de datos (`sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, semillas).
- **Revocación inmediata de JWT al cambiar contraseña** (`tokenVersion` / `passwordChangedAt`) — diferido explícitamente por decisión del usuario.
- Migración de JWT de `localStorage` a cookies `HttpOnly` + Refresh Tokens + CSRF — diferido a iteración futura.
- Checkbox obligatorio de aceptación de términos/privacidad persistido en BD.
- Configuración de dominio personalizado propio (se mantiene `https://tamanaco-tennis-management.vercel.app`).

## 3. Actores y Permisos (RBAC)
No se agregan ni modifican permisos RBAC (se mantienen los **28 permisos** y **3 roles** actuales).

| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Visitante (sin sesión) | Acceder a `/auth/login`, `/legal/privacidad`, `/legal/terminos`, `manifest.webmanifest`, `robots.txt`, `GET /health` y `POST /auth/login` (limitado por IP). | Sin acceso a rutas `/backoffice/**`, `/my-profile` ni endpoints privados. |
| `PLAYER` | Mismos permisos actuales + consultar `/legal/*` + cargar medios propios vía `/storage/media`. | Sujeto a rate limit global y Anti-IDOR existente. |
| `STAFF` | Mismos permisos actuales + consultar `/legal/*`. | Sujeto a rate limit global y permisos RBAC existentes. |
| `ADMIN` | Mismos permisos actuales + consultar `/legal/*`. | Sujeto a rate limit global y protecciones anti-lockout existentes. |

## 4. Historias de Usuario
- **HU-1**: Como visitante o jugador que comparte un enlace del sistema en WhatsApp/redes sociales, quiero ver el título, descripción y logo oficial de **Tamanaco Asociación Deportiva**, además de poder instalar la app desde el navegador móvil.
- **HU-2**: Como jugador o representante legal de un menor, quiero consultar fácilmente la **Política de Privacidad** y los **Términos y Condiciones** (con contacto `tamanaco.ven@gmail.com`) sin necesidad de iniciar sesión.
- **HU-3**: Como administrador del sistema, quiero que `POST /auth/login` bloquee intentos masivos de fuerza bruta y rechace contraseñas excesivamente largas para proteger las cuentas y la disponibilidad en Cloud Run.
- **HU-4**: Como administrador de seguridad, quiero cabeceras HTTP de protección (`helmet` en API y `headers`/`CSP` en Vercel) que prevengan *clickjacking*, *MIME sniffing* y reduzcan el impacto de un eventual XSS.
- **HU-5**: Como desarrollador/mantenedor, quiero que todos los DTOs públicos validen estrictamente su entrada (`class-validator`), que `hashPassword` nunca se cargue por defecto en consultas TypeORM y que el servidor no conserve dependencias innecesarias (`mysql2`).
- **HU-6**: Como usuario autenticado, quiero que un microcorte de red o error `5xx` temporal no me cierre la sesión automáticamente en el navegador.

## 5. Reglas de Negocio
1. **RN-1**: `robots.txt` debe impedir la indexación de `/backoffice/` y `/my-profile`, manteniendo accesibles `/` y `/legal/`.
2. **RN-2**: Las rutas `/legal/privacidad` y `/legal/terminos` son estrictamente públicas, solo lectura y renderizables sin sesión (SSR/CSR).
3. **RN-3**: Todo texto legal debe identificar claramente a **Tamanaco Asociación Deportiva**, el correo **`tamanaco.ven@gmail.com`**, los proveedores (**Neon**, **Google Cloud Run**, **Vercel**), el uso de `localStorage` sin cookies de rastreo, y la cláusula de autorización de representantes para menores de edad (referencia LOPNNA).
4. **RN-4**: `POST /auth/login` debe aplicar rate limiting por IP real (`trust proxy = 1`) devolviendo `429 Too Many Requests` al superar el umbral (ej. 8 req/min), sin afectar `GET /health`.
5. **RN-5**: `LoginDto` rechaza con `400 Bad Request` contraseñas mayores a `72` caracteres o identificadores mayores a `255` caracteres.
6. **RN-6**: Las cabeceras CSP en `vercel.json` no deben romper: (a) llamadas `fetch`/`XHR` al API de Cloud Run, (b) carga de imágenes WebP de Neon Object Storage ni `/storage/media`, (c) generación/descarga de PDFs (`blob:`), ni (d) renderizado/descarga de Flyers PNG (`blob:`/`data:`).
7. **RN-7**: `DB_SSL_REJECT_UNAUTHORIZED` por defecto es `true` en conexiones PostgreSQL no locales (`hostname !== localhost/127.0.0.1`).
8. **RN-8**: `Profile.hashPassword` se excluye por defecto (`select: false`); únicamente los métodos de repositorio de autenticación lo solicitan explícitamente mediante `addSelect`.
9. **RN-9**: Los nuevos hashes generados usan `BCRYPT_SALT_ROUNDS = 12`; los usuarios existentes con hashes de `10` rondas siguen iniciando sesión normalmente.
10. **RN-10**: En frontend, `ensureSession()` y `refreshSession()` solo invocan `clearSession()` ante respuestas HTTP `401` o `403`, manteniendo el token local ante errores `0` (red) o `5xx`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Metadatos, Open Graph, PWA y títulos dinámicos
- **Given** un navegador o crawler accede a `https://tamanaco-tennis-management.vercel.app/`
- **When** inspecciona `index.html`, `/manifest.webmanifest`, `/robots.txt` y navega a `/auth/login`, `/legal/privacidad` y `/backoffice/tournaments`
- **Then** existen meta tags `description`, `theme-color: #041162`, `og:title`/`og:description`/`og:image`/`og:url`/`og:locale`, `twitter:card`, `manifest.webmanifest` válido, `robots.txt` bloqueando `/backoffice/` y `/my-profile`, y el `<title>` se actualiza dinámicamente por ruta (`<Sección> · Tamanaco Asociación Deportiva`).

### Escenario 2: Páginas legales públicas y enlaces visibles
- **Given** un visitante sin sesión abre `/auth/login`
- **When** navega a `/legal/privacidad` y `/legal/terminos` desde los enlaces del footer (o directamente por URL)
- **Then** ambas páginas cargan con `200`, sin redirigir al login, muestran **Tamanaco Asociación Deportiva**, **`tamanaco.ven@gmail.com`**, mención a Neon/Cloud Run/Vercel, `localStorage` sin cookies de rastreo, cláusula de imagen en flyers 9:16 y menores de edad/representantes; y los enlaces también están visibles en `backoffice-footer` y `player-self-profile`.

### Escenario 3: Rate limiting y límite de contraseña en `/auth/login`
- **Given** un cliente realiza solicitudes repetidas a `POST /auth/login` desde la misma IP
- **When** supera el umbral configurado por minuto (ej. intento #9) o envía una contraseña de `> 72` caracteres
- **Then** el backend responde `429 Too Many Requests` tras exceder el límite de intentos, y `400 Bad Request` para `password.length > 72` (sin bloquear la CPU en `bcryptjs`).

### Escenario 4: Cabeceras de seguridad en backend (`helmet`) y frontend (`vercel.json`)
- **Given** la API y el frontend están desplegados/ejecutándose
- **When** se inspeccionan las cabeceras de respuesta HTTP de `GET /health` y de `front-tamanaco/vercel.json`
- **Then** la API incluye cabeceras `helmet`, **no** expone `X-Powered-By`, y `vercel.json` declara `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` y `Content-Security-Policy` compatible con Cloud Run, Neon Storage y `blob:`/`data:`.

### Escenario 5: Validación estricta de DTOs (`CreatePlaceDto` y `photoOne`/`photoTwo`)
- **Given** un usuario `ADMIN` o `STAFF` autenticado envía peticiones con payloads inválidos
- **When** hace `POST /place` con campos faltantes o no permitidos, o `POST /players` con `photoOne: "javascript:alert(1)"` o longitud `> 500`
- **Then** el backend responde `400 Bad Request` gracias a `class-validator` + `ValidationPipe(forbidNonWhitelisted: true)`.

### Escenario 6: Exclusión de `hashPassword` por defecto y compatibilidad bcrypt
- **Given** una consulta TypeORM estándar sobre `Profile` sin `addSelect('profile.hashPassword')`
- **When** se consulta el perfil y luego se ejecuta `POST /auth/login` con usuarios creados antes (`10` rondas) y después (`12` rondas)
- **Then** la consulta estándar no retorna `hashPassword`, `POST /auth/login` sigue autenticando correctamente ambos tipos de hash y `hashPassword()` usa factor `12`.

### Escenario 7: Preservación de sesión frontend ante error transitorio
- **Given** un usuario autenticado con JWT válido en `localStorage`
- **When** `GET /auth/me` falla por error de red (`status: 0`) o `500 Internal Server Error`
- **Then** `AuthService` **no** borra el token ni redirige al login; en cambio, si responde `401` o `403`, sí ejecuta `clearSession()`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: **Ninguno** (`0` cambios DDL, `0` semillas; se mantienen **40 tablas, 57 FKs, 28 permisos**).
- **Backend (`api-tamanaco/`)**:
  - `package.json` / `package-lock.json` (`+helmet`, `+@nestjs/throttler`, `-mysql2`).
  - `src/main.ts` (`trust proxy`, `helmet`, `disable('x-powered-by')`, límite body `1mb`).
  - `src/app.module.ts` (`ThrottlerModule` + `APP_GUARD`, `DB_SSL_REJECT_UNAUTHORIZED`).
  - `src/auth/` (`LoginDto`, `AuthController` `@Throttle`, `AuthService` `BCRYPT_SALT_ROUNDS = 12`, `AuthRepository` `.addSelect('profile.hashPassword')`).
  - `src/shared/entities/profile.entity.ts` (`select: false` en `hashPassword`).
  - `src/shared/dto/` (`create-place.dto.ts`, revisar `create-player-club.dto.ts` y `create-verification.dto.ts`).
  - `src/players/dto/create-player.dto.ts` (`photoOne`/`photoTwo` `@MaxLength(500)` + esquema seguro).
- **Frontend (`front-tamanaco/`)**:
  - `src/index.html`, `public/manifest.webmanifest`, `public/robots.txt`, `vercel.json`.
  - `src/app/core/app.routes.ts` y nuevo `TitleStrategy`.
  - `src/app/features/legal/` (`privacy-policy` y `terms-of-use`).
  - `auth-footer`, `backoffice-footer`, `login` y `player-self-profile` (enlaces a `/legal/*`).
  - `src/app/features/auth/services/auth.service.ts` (limpiar sesión solo en `401`/`403`).
- **CI (`.github/workflows/ci.yml`)**: paso de auditoría `npm audit --audit-level=high`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (`tamanaco.ven@gmail.com`, dominio `tamanaco-tennis-management.vercel.app`, 0 DDL, revocación inmediata de JWT diferida).
- [x] Sincronizado con Notion (https://app.notion.com/p/44539948fd4481c8a9d9c2ef90592438?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)**.
