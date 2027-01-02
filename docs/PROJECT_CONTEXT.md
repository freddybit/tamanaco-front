# Contexto del Proyecto — Tamanaco Tennis Frontend (`tamanaco-front`)

> **Documento vivo**: lectura obligatoria para todos los equipos de agentes al iniciar cualquier tarea. Actualizar siempre que cambie la arquitectura, los módulos, las rutas, el sistema de diseño o la deuda técnica.

## 1. Resumen del Producto
Cliente web en **Angular 21** para **Tamanaco Tennis Management**. Provee:
- **Backoffice Administrativo (`ADMIN` / `STAFF`)**: gestión de cuentas RBAC, jugadores, catálogos (clubes/categorías/rankings), torneos (fases DAG, llaves vectoriales SVG, tablas, reemplazos, disputas, resumen PNG `9:16` y exportaciones PDF) y finanzas (cargos, pagos multi-divisa, estados de cuenta y reportes PDF).
- **Portal del Jugador (`PLAYER`)**: Mis Torneos, Explorar Torneos, Resultados Pendientes (autorregistro, confirmación y disputas), Directorio Público, Ficha Deportiva con historial y rachas, Flyers `9:16` propios, Mi Estado de Cuenta (solo lectura) y Mi Perfil/Seguridad.

Este repositorio es un **consumidor estricto** de la API REST en `tamanaco-back` (repositorio separado). La app móvil nativa para jugadores vive en `tamanaco-app` (Flutter/Dart).

## 2. Stack Tecnológico y Estructura del Repositorio
| Capa | Ubicación | Tecnología | Estado |
| :--- | :--- | :--- | :--- |
| **Aplicación Web** | `src/` + `public/` (raíz) | Angular 21 (standalone, signals, SSR configurado, TanStack Table) | Operativo en 7 features |
| **Sistema de Diseño** | `src/styles.css` + `src/app/shared/ui/` | Tokens CSS `.ui-*`, `<app-icon>` (iconos Lucide inline SSR-safe), `<app-skeleton>`, `<app-empty-state>`, `<app-error-state>`, `ToastService` | `SPEC-030` + responsive móvil + *bottom-sheet* modales |
| **Pruebas** | `src/**/*.spec.ts` | Vitest (`ng test`) | Línea base: **75/77 suites / 201/203 tests** (2 fallos preexistentes `app.spec.ts`, `players-table.spec.ts`) |
| **Orquestación Agentes** | `.agents/` + `AGENTS.md` | 5 equipos SDLC + `run_workflow` (Python) + Linear/GitHub | Configurado para `tamanaco-front` |
| **CI/CD & Hosting** | `.github/workflows/ci.yml` + `vercel.json` | GitHub Actions + Vercel (HTTP headers + CSP) | Configurado en la raíz |

## 3. Estado Actual de Módulos (`src/app/features/`)
* `auth/` (`SPEC-013`, `SPEC-014`, `SPEC-038`): login split-card por correo o cédula, `AuthService` con `refreshSession()` y `applyAuthResponse()`, sesión resiliente (preserva token en errores `0`/`5xx` y limpia solo en `401`/`403`), `authGuard`, `guestGuard`, `permissionGuard`, `playerSelfGuard`, `authInterceptor`.
* `accounts/` (`SPEC-028`): gestor de cuentas RBAC (`/backoffice/accounts`, `RenderMode.Client`, `permissionGuard('accounts:read')`), `ManageAccounts` + `AccountActionModal` (6 modos in-place).
* `players/` (`SPEC-031`, `SPEC-041`, `TAM-4..6`, `TAM-17`): listado con 3 KPIs por sexo y búsqueda normalizada de cédula (`TAM-1`), formulario con ubicación opcional, manejo inline de `409 Conflict` (teléfono/documento/correo duplicados), selector obligatorio de **Categoría Tamanaco** (`GET /tamanaco-categories` ordenado por `weight`, precarga en edición y estados `loading`/`error` con reintento — `TAM-17`), `FormArray` multi-categoría con `rankingPoints` y `lastUpdate` validados, `CatalogCreateModal` (`ADMIN`), ficha `details-player` con Categoría Tamanaco (nombre, descripción y `Nivel <weight>`), puntos, fecha de verificación (fallback `—`), efectividad `%`, racha actual/mejor e historial `app-player-match-history`.
* `tournaments/` (`SPEC-019..022`, `SPEC-034..037`, `SPEC-040`, `SPEC-041`, `TAM-7`, `TAM-8`, `TAM-13`, `TAM-19`): `ManageTournaments` (selector de rama `MALE`/`FEMALE`/`MIXED`, badges de rama y disputas), `AdminPendingMatches` (`/backoffice/tournaments/pending-matches`, vista global con filtro por torneo, estados pendientes/por confirmar/en disputa y edición directa vía `MatchResultModal`), `TournamentWorkspace` (eyebrow con rama), `InscriptionModal` (filtro por rama `TAM-7` + filtros opcionales inclusivos de edad mínima/máxima con exclusión/aviso de jugadores sin fecha de nacimiento `TAM-8`), `StagePipelineMap`, `StageWizardModal`, `GroupsBoard`, `GlobalStandingsTable`, `BracketTreeSvg` (exportación PDF e inspección `allowInspect`), `MatchResultModal` (pestañas independientes **Programación** con `MatchScheduleTab` — selector XOR `Sede`/`Club`, cancha filtrada, fecha/hora, estado de confirmación, contadores y reprogramación `SLOT_1`/`SLOT_2`/`CLUB` — y **Resultado** — `TAM-19`), `DeleteTournamentModal`, `ReplaceParticipantModal`, `ParticipantStatsModal`, `TournamentDisputesBoard`, `MatchFlyerModal` (`9:16` 1080×1920 Canvas nativo) y `TournamentSummaryModal` (`9:16` Canvas nativo).
* `finances/` (`SPEC-016..018`, `SPEC-023..027`, `SPEC-029`, `TAM-15`): cuentas corrientes, pestaña **Libro Diario** cronológica en `AccountDetails` (`GET /finances/accounts/:accountKey/statement`), cargos, pagos multi-divisa (`USD`/`VES`/`EUR`), productos y descargas PDF vía `shared/utils/download-blob.util.ts` (`finances-nav` retirado).
* `player-portal/` (`SPEC-039`, `SPEC-040`, `SPEC-041`, `TAM-9`, `TAM-19`): rutas `/portal/**` (`RenderMode.Client`), `PlayerLayout` + `PlayerSidebar` (selector bidireccional `Vista administrador` ↔ `Vista de jugador`, barra inferior móvil de 4 iconos, badge de resultados pendientes), `portal-tournaments`, `portal-tournament-detail` (colores dinámicos + flyers propios directos + modal `app-match-detail-modal` + sede/cancha/fecha/hora y confirmación/rechazo de horario dentro de 24 h en *Mis Partidos* — `TAM-19`), `portal-pending-results` (pestañas **Por jugar** con filtro por torneo, tarjeta destacada, sede/cancha/fecha/hora y confirmación/rechazo de horario — `TAM-19` — + **Resultados** con confirmaciones/enviados/en disputa alineadas con `tamanaco-app/lib/features/matches/`, `PlayerMatchReportModal` segmentado con límites `1..5` sets y exclusión mutua TB/STB, `PlayerMatchReviewModal` con validaciones cliente de contramarcador), `portal-directory`, `portal-player-detail`, `portal-account` (solo lectura, 0 PDF) y `portal-profile` (datos deportivos, fotos WebP NOS, correo/contraseña, baja lógica).
* `legal/` (`SPEC-038`): páginas públicas prerenderizadas `/legal/privacidad` y `/legal/terminos`, SEO/OG/Twitter, `manifest.webmanifest`, `robots.txt` (`Disallow: /portal/`) y `TamanacoTitleStrategy`.

### Utilidades transversales (`src/app/shared/`)
* `utils/webp-image-compressor.ts` + `StorageUploadService` (`HttpBackend` sin JWT al `PUT` directo en NOS, progreso `0..100%`).
* `utils/download-blob.util.ts` (descarga autenticada de PDFs).
* `ui/sidebars/`: `backoffice-sidebar` y `player-sidebar` (desktop colapsable + móvil `.mob-header`/drawer + `.mob-bottom-nav` de 4 iconos).

## 4. Gobernanza, Git y Entornos
* **Ramas**: `feature/<ID>-<slug>` desde `dev` → PR hacia `dev` → promoción controlada a `main`.
* **Requisitos**: Híbrido **Linear** (issues) + **`docs/specs/<ID>-<slug>/spec.md`** (contrato técnico en Git).
  * **Equipo Linear**: `Tamanaco` (`TAM`, ID: `5d214ba3-c5ab-4d33-94d2-b1f405dfd5f3`).
  * **Proyectos**: `MVP enero 2027` (`P-TAM-1`, ID: `401936b7-bed5-40e9-bb36-fe69c05ceeb8`) y `Mejoras post-lanzamiento` (`P-TAM-2`, ID: `1e4646b3-1f15-4827-94ad-d24e1de399bc`).
  * **Etiqueta de este repo**: `Capa/Repo › web` (leer issues creados por el usuario o por agentes en `TAM`).
* **Quality Gates humanos**: Gate 1 (Requisitos), Gate 2 (Diseño), Gate 3 (Despliegue).
* **Despliegue**: GitHub Actions (CI) + Vercel (`vercel.json`, salida `dist/front-tamanaco/browser`).

## 5. Deuda Técnica y Advertencias Conocidas (Frontend)
1. **Línea base Vitest**: 2 fallos preexistentes en scaffolds CLI no tocados (`app.spec.ts`, `players-table.spec.ts`).
2. **Deuda menor registrada de `SPEC-030..041`**:
   - `SPEC-041`: `tournament-summary-renderer.util.ts` puede aplicar `wrapText(..., 1)` al subtítulo de categoría/fechas y encabezado de fase del partido más cerrado; `tournament-summary-modal.ts` puede cancelar HTTP en vuelo al reabrir rápido y mostrar avatares/logo en la vista HTML.
   - `SPEC-040`: incluir propuestas `PENDING_CONFIRMATION` en el aviso preventivo de `MatchResultModal`; evitar doble fetch tras `resolve()` en `TournamentDisputesBoard`. (Resueltos en `TAM-9`: validaciones cliente de contramarcador en `PlayerMatchReviewModal`, exclusión mutua TB/STB en `PlayerMatchReportModal`/`PlayerMatchReviewModal` y soporte `superTieBreak` en `formatSetSummary()`.)
   - `SPEC-039`: `portal-tournament-detail` puede reutilizar `GlobalStandingsTable` con `[portalMode]="true"`, suscribirse a `paramMap` y sumar `role="tab"`/`aria-selected`; `portal-profile` puede pasar ubicación a cascada País/Estado/Ciudad y validaciones inline; crear `PortalFooter` propio (reutiliza `<backoffice-footer>`); iniciales en fallo de imagen en `portal-directory`/`portal-player-detail`.
   - `SPEC-038`: icono PWA cuadrado `512×512` real en `manifest.webmanifest`; CSP sin `'unsafe-inline'` (nonce/hash futuro).
   - `SPEC-034..037`: `stage-pipeline-map.css` cerca del presupuesto `4.00 kB`; `tournaments.service.ts` usa `Observable<any>` en algunos mutadores; `match-result-modal` mantiene `FormsModule`; `BracketTreeSvg` sin *drag-to-pan*; cancelar HTTP en vuelo en `GlobalStandingsTable`/`ParticipantStatsModal`/`DeleteTournamentModal`.
   - `SPEC-030/031`: `account-action-modal.html` pendiente de migrar a `<app-icon>`/`.ui-*`; signals redundantes tras `ToastService`; guarda `typeof window !== 'undefined'` para `confirm()` en `finances/`; `OnPush` y `aria-describedby` en vistas de jugadores.
3. **Prerenderizado SSR**: rutas con parámetros `:id` y rutas privadas usan `RenderMode.Client` en `src/app/core/app.routes.server.ts`.
