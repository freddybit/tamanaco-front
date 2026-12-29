# [DESIGN-038] Diseño Técnico — Metadatos de Aplicación, Páginas Legales y Endurecimiento de Seguridad

- **Spec asociado**: `docs/specs/SPEC-038-app-metadata-legal-pages-and-security-hardening/spec.md`
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-29
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: N/A (sin cambios estructurales de BD ni de arquitectura de sesión)

---

## 1. Arquitectura General y Flujo

Diseño de defensa en profundidad en **4 capas** sin modificar el esquema SQL ni la estrategia de autenticación JWT actual:

```mermaid
flowchart LR
    U["Navegador / Crawler / PWA"] --> V["Vercel Edge\n(Headers + CSP + robots.txt + manifest)"]
    V --> FE["Angular 21\n(TitleStrategy, /legal/*, AuthService resiliente)"]
    FE --> CR["Google Cloud Run\n(trust proxy=1 -> helmet -> json 1mb\n-> ThrottlerGuard -> ValidationPipe\n-> JwtAuthGuard -> PermissionsGuard)"]
    CR --> PG["Neon PostgreSQL\n(TLS rejectUnauthorized: true\nProfile.hashPassword select: false)"]
    CR --> NOS["Neon Object Storage\n(GET /storage/media CONFIRMED)"]
```

---

## 2. Diseño de Base de Datos (`sql/`)
- **Cambios en `sql/create.sql`**: Ninguno (`0` tablas/columnas nuevas; **40 tablas** intactas).
- **Cambios en `sql/alter.sql`**: Ninguno (**57 FKs** intactas).
- **Cambios en `sql/drop.sql` / `sql/insert-*.sql`**: Ninguno (**28 permisos RBAC** intactos).
- **Impacto en entidades TypeORM**:
  - `api-tamanaco/src/shared/entities/profile.entity.ts`: marcar `hashPassword` con `select: false`:
    ```ts
    @Column({ name: 'hashpassword', type: 'text', select: false })
    hashPassword!: string;
    ```
  - 100% compatible con `node .agents/scripts/verify-schema-sync.js`.

---

## 3. Contratos y Cambios Backend (`api-tamanaco/`)

### 3.1 Dependencias (`api-tamanaco/package.json`)
- **Instalar**: `helmet`, `@nestjs/throttler`.
- **Eliminar**: `mysql2` (dependencia sin uso en el proyecto).

### 3.2 Bootstrap y Cabeceras (`api-tamanaco/src/main.ts`)
- Tipar `app` como `NestExpressApplication` (`NestFactory.create<NestExpressApplication>(AppModule)`).
- `app.set('trust proxy', 1)` para obtener la IP real (`X-Forwarded-For`) detrás de Google Cloud Run.
- `app.disable('x-powered-by')`.
- `app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))` para permitir que Vercel consuma imágenes/blobs de `/storage/media` y PDFs sin bloqueo CORP.
- `app.use(express.json({ limit: '1mb' }))` y `app.use(express.urlencoded({ extended: true, limit: '1mb' }))`.
- Mantener `enableCors(...)` y `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.

### 3.3 Rate Limiting (`app.module.ts`, `auth.controller.ts`, `app.controller.ts`)
- Registrar `ThrottlerModule.forRootAsync()` en `AppModule` leyendo de `ConfigService`:
  - `ttl`: `THROTTLE_TTL_MS` (default `60000` ms).
  - `limit`: `THROTTLE_GLOBAL_LIMIT` (default `120` req/min por IP).
- Registrar `{ provide: APP_GUARD, useClass: ThrottlerGuard }` en `AppModule`.
- Decorar `AppController.health()` con `@SkipThrottle()` para no bloquear healthchecks de Cloud Run.
- Decorar `AuthController.login()` con:
  ```ts
  @Throttle({
    default: {
      ttl: 60_000,
      limit: Number(process.env.THROTTLE_LOGIN_LIMIT) || 8,
    },
  })
  ```
  - En producción (sin env override): **8 intentos/min por IP**.
  - En el job E2E de CI (`auth-rbac.e2e-spec.ts`), pasar `THROTTLE_LOGIN_LIMIT: 100` para evitar falsos `429` entre tests consecutivos, mientras el nuevo integration spec prueba `429` estrictamente con límite `8`.

### 3.4 TLS Estricto PostgreSQL (`api-tamanaco/src/app.module.ts`)
```ts
const rejectUnauthorized =
  (configService.get<string>('DB_SSL_REJECT_UNAUTHORIZED') ?? 'true')
    .trim()
    .toLowerCase() !== 'false';
// En TypeORM options:
ssl: isLocal ? false : { rejectUnauthorized },
```
- Conexiones locales (`localhost` / `127.0.0.1`) mantienen `ssl: false`.
- Conexiones remotas (Neon dev/prod) verifican certificado TLS por defecto (`rejectUnauthorized: true`).

### 3.5 Autenticación y `Profile.hashPassword`
| Archivo | Cambio exacto |
| :--- | :--- |
| `src/auth/dto/login.dto.ts` | Agregar `@MaxLength(255)` a `identifier` y `@MaxLength(72)` a `password` (evita DoS de CPU en `bcryptjs`). |
| `src/auth/services/auth.service.ts` | Cambiar `BCRYPT_SALT_ROUNDS` de `10` a `12` (los hashes existentes de 10 rondas siguen validando normalmente con `bcrypt.compare`). |
| `src/auth/repositories/auth.repository.ts` | Agregar `.addSelect('profile.hashPassword')` **únicamente** en `findProfileByEmail()` y `findProfilesByDocNumber()`. `findProfileById()` y `findAllProfiles()` no cargan `hashPassword`. |

### 3.6 Validación Estricta de DTOs (`shared/dto/` y `players/dto/`)
| Archivo | Cambio exacto |
| :--- | :--- |
| `src/shared/dto/create-place.dto.ts` | Migrar de `interface` a `class`: `@IsString() @IsNotEmpty() @MaxLength(50) type!`, `@IsString() @IsNotEmpty() @MaxLength(100) name!`, `@IsOptional() @Type(() => Number) @IsInt() @Min(1) place_placeKey?: number \| null`. |
| `src/shared/controllers/place.controller.ts` | Cambiar `import type { CreatePlaceDto }` por `import { CreatePlaceDto }` para que `ValidationPipe` disponga de metadata en runtime. |
| `src/shared/dto/create-player-club.dto.ts` | Migrar de `interface` a `class`: `@Type(() => Number) @IsInt() @Min(1)` en `Player_profileKey` y `Club_clubKey`. |
| `src/shared/dto/create-verification.dto.ts` | Migrar de `interface` a `class`: `@Type(() => Date) @IsDate() verificationDate!`, `@Type(() => Number) @IsInt() @Min(1) Player_profileKey!`. |
| `src/players/dto/create-player.dto.ts` | Agregar `@MaxLength(500)` y `@Matches` seguro (`SAFE_MEDIA_REF_REGEX`) en `photoOne` y `photoTwo` rechazando `javascript:`, `vbscript:`, `data:text/html` y `//`; permite claves NOS (`players/...`), rutas `/images/...`, `https://...` y `data:image/...` legados. |

*(Permisos RBAC y contratos de respuesta existentes permanecen intactos.)*

---

## 4. Diseño Frontend (`front-tamanaco/`) y CI

### 4.1 Metadatos, SEO y PWA
- **`src/index.html`**:
  - `<meta name="description" content="Plataforma oficial de Tamanaco Asociación Deportiva para gestión de torneos de tenis, rankings, cuadros, flyers y relaciones de cuenta.">`
  - `<meta name="theme-color" content="#041162">`
  - `<meta name="author" content="Tamanaco Asociación Deportiva">`
  - `<link rel="canonical" href="https://tamanaco-tennis-management.vercel.app/">`
  - `<link rel="manifest" href="/manifest.webmanifest">`
  - **Open Graph**: `og:type=website`, `og:site_name=Tamanaco Asociación Deportiva`, `og:locale=es_VE`, `og:url=https://tamanaco-tennis-management.vercel.app/`, `og:title`, `og:description`, `og:image=https://tamanaco-tennis-management.vercel.app/images/logos/tamanaco-logo.png`.
  - **Twitter Card**: `twitter:card=summary_large_image`, `twitter:title`, `twitter:description`, `twitter:image`.
- **`public/manifest.webmanifest`**: `name`, `short_name: "Tamanaco"`, `lang: "es-VE"`, `start_url: "/"`, `display: "standalone"`, `theme_color: "#041162"`, `background_color: "#0B132B"`, iconos `/images/logos/tamanaco-favicon.png` (192×192) y `/images/logos/tamanaco-logo.png` (512×512).
- **`public/robots.txt`**:
  ```txt
  User-agent: *
  Allow: /
  Allow: /legal/
  Disallow: /backoffice/
  Disallow: /my-profile
  ```
- **Títulos dinámicos por ruta**:
  - Nuevo `src/app/core/tamanaco-title.strategy.ts` extendiendo `TitleStrategy`: formatea `<title>` como `${routeTitle} · Tamanaco Asociación Deportiva` (fallback: `Tamanaco Asociación Deportiva`).
  - Registrar `{ provide: TitleStrategy, useClass: TamanacoTitleStrategy }` en `src/app/core/app.config.ts`.
  - Asignar `title` descriptivo en cada ruta de `src/app/core/app.routes.ts`.

### 4.2 Cabeceras HTTP y CSP (`front-tamanaco/vercel.json`)
Aplicar bloque `headers` a `source: "/(.*)"`:

| Cabecera | Valor |
| :--- | :--- |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https://*.aws.neon.tech https://api-tamanaco-206025045124.us-east5.run.app; connect-src 'self' https://api-tamanaco-206025045124.us-east5.run.app https://*.aws.neon.tech; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'` |

*(Nota: `'unsafe-inline'` en `style-src` y `script-src` mantiene compatibilidad con Angular SSR/hidratación y estilos dinámicos `color-mix()`/`[style]`. `blob:` y `data:` permiten PDFs `pdfkit`, compresión WebP y exportación Canvas PNG 9:16.)*

### 4.3 Páginas Legales (`src/app/features/legal/`)
- **Rutas** (bajo `AuthLayout`, lazy-loaded, prerenderizadas automáticamente por `**` → `RenderMode.Prerender` en `app.routes.server.ts`):
  - `/legal/privacidad` → `PrivacyPolicy` (`title: 'Política de Privacidad'`).
  - `/legal/terminos` → `TermsOfUse` (`title: 'Términos y Condiciones'`).
- **Estilo y UX**: standalone components reutilizando tokens `.ui-*` + `<app-icon>`, hoja de estilo compartida compacta (`< 2.5 kB`), enlace de navegación cruzada (Privacidad ↔ Términos), botón `Volver al inicio de sesión`, y contenido estructurado:
  - Responsable: **Tamanaco Asociación Deportiva** (Venezuela).
  - Contacto oficial: `mailto:tamanaco.ven@gmail.com`.
  - Datos tratados (identificación, contacto, ubicación opcional, fotos en Neon Object Storage y flyers 9:16, historial deportivo y finanzas).
  - Proveedores/encargados: **Neon**, **Google Cloud Run**, **Vercel**.
  - Almacenamiento local: solo `localStorage` (`tamanaco_access_token`), sin cookies de rastreo ni publicidad.
  - Imagen deportiva y menores de edad: autorización de padres/representantes legales (referencia LOPNNA).
  - Derechos ARCO: acceso, rectificación, actualización y solicitud de eliminación vía `tamanaco.ven@gmail.com`.
- **Enlaces añadidos en**:
  - `auth-footer.html` (Privacidad · Términos).
  - `backoffice-footer.html` (Privacidad · Términos).
  - `login.html` (aviso compacto bajo el formulario enlazando ambas páginas).
  - `player-self-profile.html` (pie discreto reutilizando clases existentes — **sin editar `player-self-profile.css`**).

### 4.4 Resiliencia de Sesión (`front-tamanaco/src/app/features/auth/services/auth.service.ts`)
- Helper privado `isAuthRejection(err: unknown): boolean`: retorna `true` solo si `err` es `HttpErrorResponse` (o posee `.status`) con `status === 401 || status === 403`.
- En `ensureSession()` y `refreshSession()`:
  - Si `isAuthRejection(err)` → `this.clearSession()` (y `return of(false)` / `of(null)`).
  - Si `status === 0` o `status >= 500` → conservar token local (no cerrar sesión por fallo transitorio).

### 4.5 CI (`.github/workflows/ci.yml`)
- Agregar `THROTTLE_LOGIN_LIMIT: 100` en el paso E2E de `backend-and-schema`.
- Agregar paso `Security dependency audit` (`npm audit --omit=dev --audit-level=high`, `continue-on-error: true`) tanto en `backend-and-schema` como en `frontend-check`.

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)

| Escenario (`spec.md`) | Prueba automatizada |
| :--- | :--- |
| **Esc. 1** — Metadatos, OG, PWA y títulos dinámicos | Nuevo `tamanaco-title.strategy.spec.ts` + inspección de `index.html`, `manifest.webmanifest`, `robots.txt` y prerender SSR (`ng build`). |
| **Esc. 2** — Páginas legales públicas + enlaces | Nuevos `privacy-policy.spec.ts` y `terms-of-use.spec.ts` verificando `tamanaco.ven@gmail.com`, **Tamanaco Asociación Deportiva**, Neon/Cloud Run/Vercel, `localStorage`, flyers y menores/LOPNNA. |
| **Esc. 3** — Rate limiting `429` + `password > 72` | Nuevo `api-tamanaco/src/auth/security-hardening.integration.spec.ts`: `POST /auth/login` con `password` de 73 chars → `400`; ráfaga de 9 intentos → `429`; `GET /health` sin throttle. |
| **Esc. 4** — `helmet`, sin `X-Powered-By`, CSP `vercel.json` | Verificación en `security-hardening.integration.spec.ts` + validación estática de JSON y cabeceras en `front-tamanaco/vercel.json`. |
| **Esc. 5** — `CreatePlaceDto` y `photoOne`/`photoTwo` | Tests en `security-hardening.integration.spec.ts`: `POST /place` vacío/extra → `400`; `CreatePlayerDto` con `javascript:alert(1)` o `> 500` chars → `400`. |
| **Esc. 6** — `Profile.hashPassword` `select: false` + bcrypt 12 | Test unitario en `auth.service.spec.ts` (verifica prefijo `$2b$12$` o `$2a$12$` y compatibilidad con hash de 10 rondas) + `auth.repository` query inspection. |
| **Esc. 7** — Sesión resiliente ante `5xx`/red | Ampliar `front-tamanaco/src/app/features/auth/services/auth.service.spec.ts`: `500` y `status: 0` conservan `AUTH_TOKEN_KEY`; `401`/`403` lo limpian. |

---

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md` y reglas de cada capa (`AGENTS.md`).
- [x] Contratos BD (`0` DDL) ↔ TypeORM (`select: false`) ↔ API (`helmet`/`throttler`/DTOs) ↔ Angular (`TitleStrategy`, `/legal/*`, CSP, sesión resiliente) consistentes.
- [x] **Aprobado por el usuario (Gate 2)**.
