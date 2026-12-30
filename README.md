# Tamanaco Tennis Management

Plataforma integral **full-stack** para la gestión deportiva y administrativa del **Club Tamanaco**: administración de jugadores, categorías y rankings, motor multi-fase de torneos (Singles y Dobles), autorregistro de resultados con doble confirmación, estadísticas y rachas en tiempo real, finanzas multi-divisa y portal dedicado para jugadores.

---

## Ecosistema y arquitectura

Este monorepo aloja el **backend centralizado**, la **aplicación web** y la **definición SQL** del sistema. La lógica de negocio, validaciones y control de acceso (RBAC / Anti-IDOR) viven en la API REST en NestJS, permitiendo que tanto la web como futuros clientes (como la app móvil en Flutter) consuman una única fuente de verdad.

```text
┌─────────────────────────────┐     ┌─────────────────────────────┐
│   Web App (Angular 21)      │     │   Mobile App (Flutter)      │
│   Admin / Staff / Player    │     │   Cliente dedicado (aparte) │
└──────────────┬──────────────┘     └──────────────┬──────────────┘
               │                                   │
               └─────────────────┬─────────────────┘
                                 ▼
               ┌───────────────────────────────────┐
               │   REST API (NestJS 11 + TypeORM)  │
               │   RBAC · Anti-IDOR · Ledger · DAG │
               └─────────┬─────────────────┬───────┘
                         │                 │
                         ▼                 ▼
            ┌────────────────────┐ ┌────────────────────┐
            │ PostgreSQL (Neon)  │ │ Object Storage S3  │
            │ 41 tablas · 61 FKs │ │ WebP optimizado    │
            └────────────────────┘ └────────────────────┘
```

### Estructura del repositorio

| Ruta | Descripción |
| :--- | :--- |
| `api-tamanaco/` | API REST en **NestJS 11**, **TypeORM** (`synchronize: false`) y **PostgreSQL**. |
| `front-tamanaco/` | Aplicación web en **Angular 21** (standalone, signals, CSS puro, SSR configurado). |
| `sql/` | Fuente única de verdad del esquema (`create.sql`, `alter.sql`, `drop.sql`), semillas y scripts aditivos/backfill. |
| `docs/` | Contexto vivo (`PROJECT_CONTEXT.md`), bitácora (`BITACORA.md`), especificaciones (`specs/`), ADRs (`adr/`) y guías de despliegue. |
| `.agents/` | Flujo SDLC estructurado, scripts de verificación (`verify-schema-sync.js`, `init-test-db.js`) y automatizaciones de QA. |
| `.github/workflows/` | Pipeline CI en GitHub Actions (build, sincronización DDL↔ORM, type-check y pruebas). |

---

## Módulos y funcionalidades principales

### Gestión de Torneos y Partidos (Backoffice)
- **Motor multi-fase DAG:** Round-Robin (1 o 2 vueltas), Eliminación Directa (con *byes* óptimos y 3er puesto), Doble Eliminación/Consolación y Suizo, con validación anti-ciclos y modos `AUTO`, `SEMI_MANUAL` y `MANUAL`.
- **Tablas y llaves dinámicas:** posiciones por grupo, Tabla General consolidada, matriz cruzada, reemplazo/intercambio flexible de participantes y progresión automática de ganadores.
- **Identidad visual por torneo:** logo, portada, patrocinante y paleta dinámica de 3 colores aplicada a vistas web, PDFs y tarjetas gráficas.
- **Exportaciones institucionales en PDF:** tablas de posiciones y cuadros eliminatorios vectoriales (`pdfkit`), incluyendo paginación para llaves grandes.
- **Flyers y Resumen Automático (`9:16`, `1080×1920` PNG):** generación en el cliente con HTML5 Canvas nativo (sin dependencias externas) para partidos y tarjeta de cierre del torneo (campeón, finalista, partido más cerrado y totales).
- **Supremacía administrativa y disputas:** bandeja `Disputas (N)` comparando ambas versiones lado a lado; `ADMIN`/`STAFF` siempre conservan autoridad para registrar o sobrescribir cualquier resultado.

### Portal del Jugador (Autoservicio)
- **Layout dedicado y responsive:** sidebar lateral colapsable en escritorio y navegación móvil optimizada (header fijo + drawer + barra inferior).
- **Perfil y seguridad:** edición y baja lógica del perfil propio, cambio de correo y contraseña con validaciones y verificación de clave actual.
- **Torneos en dos vistas:** *Mis Torneos* y *Explorar Torneos*, con lectura de inscritos, estadísticas, grupos, matriz cruzada, Tabla General y llaves.
- **Autorregistro de resultados con doble confirmación:** propuesta de marcador (`COMPLETED`, `WALKOVER`, `RETIRED`), edición/cancelación previa, confirmación por el rival (Singles o 1 integrante en Dobles) o apertura de disputa con motivo obligatorio.
- **Flyers propios:** descarga directa en PNG `9:16` únicamente de partidos propios elegibles.
- **Directorio público e historial:** búsqueda de otros jugadores en solo lectura (ocultando datos sensibles/financieros), historial de partidos finalizados, estadísticas unificadas y **rachas de victorias** (actual y mejor histórica).
- **Estado de cuenta (solo lectura):** consulta estricta de movimientos, cargos y pagos propios con aislamiento Anti-IDOR.

### Finanzas y Cuentas Corrientes
- **Libro mayor transaccional (`FinancesLedgerService`):** bloqueos ordenados de cuentas y aritmética exacta en centavos, con soporte de cargos automáticos por inscripción (`100%` Singles / `50/50` Dobles).
- **Pagos multi-divisa:** captura en `USD`, `VES` y `EUR` con tasa de cambio a 4 decimales y conversión autoritativa en servidor a `USD`.
- **Reportes PDF:** relación de cuenta y reportes de cargos/pagos exclusivamente en PDF.

### Seguridad, RBAC y Almacenamiento
- **Autenticación JWT y RBAC granular:** 3 roles (`ADMIN`, `STAFF`, `PLAYER`) y **33 permisos** con guards globales (`JwtAuthGuard` + `PermissionsGuard`).
- **Endurecimiento:** `helmet`, `ThrottlerGuard`, `bcryptjs` (factor 12), `ValidationPipe` estricto (`whitelist` + `forbidNonWhitelisted`), TLS hacia PostgreSQL y aislamiento Anti-IDOR en todos los endpoints de autoservicio.
- **Almacenamiento desacoplado (NOS / S3):** patrón *Ports & Adapters* con URLs prefirmadas, compresión WebP en cliente y ciclo de vida transaccional (`PENDING` → `CONFIRMED` → `PENDING_DELETE`).

---

## Stack tecnológico

- **Base de datos:** PostgreSQL (Neon en desarrollo/producción, Docker Postgres 16 para pruebas) — **41 tablas y 61 FKs** con esquema gestionado desde `sql/`.
- **Backend (`api-tamanaco`):** NestJS 11, TypeScript, TypeORM, `pg`, `class-validator`, `bcryptjs`, `@nestjs/jwt`, `helmet`, `@nestjs/throttler`, `pdfkit`, AWS SDK S3.
- **Frontend (`front-tamanaco`):** Angular 21 (standalone + signals + SSR), TypeScript, CSS puro con variables y tokens propios, HTML5 Canvas nativo (flyers y resumen).
- **Testing y calidad:** Jest + Supertest (backend), Vitest (frontend), script `verify-schema-sync.js` (paridad DDL ↔ TypeORM) y GitHub Actions CI.
- **Despliegue objetivo:** Google Cloud Run (`api-tamanaco`), Vercel (`front-tamanaco`) y Neon PostgreSQL.

---

## Configuración e instalación local

### Requisitos previos
- **Node.js** 22+ y `npm`
- **PostgreSQL** (local, Docker o rama de desarrollo en [Neon](https://neon.tech))

### 1. Clonar el repositorio

```bash
git clone https://github.com/freddybit/tamanaco-tennis-management.git
cd tamanaco-tennis-management
```

### 2. Preparar la base de datos (`sql/`)

Para una base de datos **nueva / limpia**, ejecuta en orden:
1. `sql/drop.sql` *(solo si la BD es desechable o de pruebas — **nunca** en producción)*
2. `sql/create.sql`
3. `sql/alter.sql`
4. Semillas: `sql/insert-place.sql`, `sql/insert-status.sql`, `sql/insert-match-statuses.sql`, `sql/insert-payment-methods.sql`, `sql/insert-rbac.sql`

> Para bases de datos con información existente en desarrollo/producción, utiliza los scripts aditivos e idempotentes en `sql/apply-*.sql` y `sql/backfill-player-stats.sql`.

También puedes levantar una base de datos de pruebas aislada con Docker:

```bash
docker compose -f docker-compose.test.yml up -d
```

### 3. Configurar y ejecutar el Backend (`api-tamanaco/`)

```bash
cd api-tamanaco
npm install
cp .env.example .env
```

Edita `api-tamanaco/.env` con tus valores reales (ver `api-tamanaco/.env.example`):
- `DATABASE_URL` — cadena de conexión a PostgreSQL
- `PORT` — puerto HTTP (por defecto `3000`)
- `JWT_SECRET` / `JWT_EXPIRES_IN` — configuración de tokens JWT
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — bootstrap idempotente opcional del administrador inicial
- `STORAGE_*` — configuración del bucket S3-compatible / Neon Object Storage (opcional para desarrollo sin subidas)

Iniciar en modo desarrollo:

```bash
npm run start:dev
```

### 4. Configurar y ejecutar el Frontend (`front-tamanaco/`)

En otra terminal:

```bash
cd front-tamanaco
npm install
npm start
```

> En Windows PowerShell, si `npm.ps1` está restringido por política de ejecución, utiliza `npm.cmd`.

---

## Verificación y pruebas

```bash
# 1. Paridad 1:1 entre DDL (sql/) y entidades TypeORM
node .agents/scripts/verify-schema-sync.js

# 2. Backend: build y suite unitaria/integración (Jest)
cd api-tamanaco
npm run build
npm test

# 3. Frontend: type-check, build de producción y Vitest
cd ../front-tamanaco
npx tsc -p tsconfig.app.json --noEmit
npm run build
npm test -- --watch=false
```

Estado verificado en el último release (`SPEC-041`):
- **Schema sync:** `41/41` tablas, `61/61` FKs, `0` errores.
- **Backend (Jest):** `50/50` suites, `274/274` tests en verde.
- **Frontend (`ng build` + Vitest):** build de producción limpio (`0` warnings `anyComponentStyle`) y `75/77` suites (`201/203` tests; solo 2 scaffolds CLI preexistentes).

---

## Gobernanza, documentación y flujo de trabajo

- **Ramas:** `feature/<ID>-<slug>` desde `dev` → Pull Request hacia `dev` → promoción controlada a `main`.
- **Documentación clave:**
  - [Contexto del proyecto](docs/PROJECT_CONTEXT.md)
  - [Bitácora de cambios](docs/BITACORA.md)
  - [Especificaciones (`docs/specs/`)](docs/specs/) y [ADRs (`docs/adr/`)](docs/adr/)
  - [Guía de despliegue Cloud Run + Vercel](docs/DEPLOY_CLOUD_RUN_VERCEL.md)
  - [Guía de pruebas RBAC](docs/TESTING_RBAC_GUIDE.md)

## Filosofía de desarrollo

Proyecto desarrollado de forma iterativa bajo disciplina de ingeniería:
- **Especificación → Diseño (ADRs) → Implementación → Verificación independiente → SQA → Despliegue** con Quality Gates explícitos antes de cada fase crítica.
- **Asistido por IA con criterio de ingeniería propio:** las herramientas de IA aceleran la ejecución, pruebas y documentación, mientras que la arquitectura del sistema, el modelado relacional, las reglas de negocio y las decisiones de seguridad se definen y auditan bajo control propio.
