# [DESIGN-030] Diseño Técnico — Sistema de Diseño UI/UX, Iconografía (`<app-icon>`), Login Institucional y Auditoría de Vistas

- **Spec asociado**: `docs/specs/SPEC-030-ui-ux-design-system-icons-and-login/spec.md`
- **Estado**: `Listo para Despliegue` *(Verificación paralela y SQA en verde el 2026-12-26; pendiente Gate 3)*
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0007-frontend-design-system-and-inline-lucide-icons.md`

---

## 1. Arquitectura General y Flujo

La arquitectura introduce una **capa global de tokens y utilidades semánticas** en `src/styles.css` y un conjunto compacto de **componentes standalone SSR-safe** en `src/app/shared/ui/` reutilizados transversalmente por todas las features, sin modificar base de datos ni backend.

```mermaid
flowchart TD
    Tokens["src/styles.css\nTokens (4px/8px, 3 radios, colores)\n+ Utilidades .ui-*"]
    subgraph SharedUI["src/app/shared/ui/ (Standalone, Signals, SSR-safe)"]
        Icon["<app-icon>\nicon-registry.ts (@switch SVG Lucide)"]
        Skel["<app-skeleton>\nkpi | table | cards | detail | form"]
        Empty["<app-empty-state>\nicon + mensaje + CTA"]
        Err["<app-error-state>\nrole=alert + Reintentar"]
        Toast["ToastService + <app-toast-container>\naria-live=polite, auto-close"]
    end
    Root["app.html\n<router-outlet /> + <app-toast-container />"]
    AuthLayout["AuthLayout\nauth-header (tamanaco-logo.png) + auth-footer"]
    BOLayout["BackofficeLayout\nbackoffice-sidebar + backoffice-footer"]

    Tokens --> SharedUI
    SharedUI --> Root
    Root --> AuthLayout
    Root --> BOLayout
    AuthLayout --> Login["auth/login (Prerender SSR)"]
    BOLayout --> Accounts["accounts/\nmanage-accounts + modal"]
    BOLayout --> Players["players/\nmanage, table, create, details"]
    BOLayout --> Finances["finances/\nmanage, charges, payments,\nproducts, account-details"]
    BOLayout --> Tournaments["tournaments/\nmanage, workspace, boards"]
    Root --> SelfProfile["player-self-profile\n(/my-profile, Client)"]
```

## 2. Diseño de Base de Datos (`sql/`)
- **Sin cambios.** Se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**.
- **Impacto en entidades TypeORM**: ninguno.

## 3. Contratos de API Backend (`api-tamanaco/`)
- **Sin cambios.** No se crean ni alteran endpoints, DTOs, validaciones, RBAC ni protecciones anti-IDOR.
- El frontend continúa leyendo `Content-Disposition` al descargar PDFs; únicamente se actualizan los nombres **fallback** en cliente cuando dicho encabezado no está presente (`relacion-cuenta-<num>.pdf`).

## 4. Diseño Frontend (`front-tamanaco/`)

### 4.1 Rutas y Compatibilidad SSR
Archivo fuente: `src/app/core/app.routes.ts` y `src/app/core/app.routes.server.ts`.
- **Sin cambios en rutas**:
  - `my-profile`: `RenderMode.Client` (conservado).
  - `backoffice/**` (incluye `:id` y `:accountKey`): `RenderMode.Client` (conservado).
  - `**` (incluye `/auth/login`): `RenderMode.Prerender` (conservado).
- **Reglas SSR obligatorias**:
  - Ningún componente nuevo o rediseñado accede a `window`, `document` o `localStorage` durante renderizado de servidor sin guarda de plataforma (`isPlatformBrowser`).
  - `ToastService` inyecta `PLATFORM_ID` y solo programa `setTimeout` cuando `isPlatformBrowser(this.platformId)` es `true`, evitando timers abiertos durante `ng build` (prerender SSR).
  - En `<app-icon>` no se usa `[innerHTML]` ni `DomSanitizer`; se renderiza SVG declarativo con `@for` + `@switch`.

### 4.2 Tokens CSS Globales y Capa Utilitaria (`front-tamanaco/src/styles.css`)
Reemplaza y amplía los tokens actuales respetando la identidad azul institucional de Tamanaco:

- **Espaciado estricto (múltiplos de `4px`/`8px`)**:
  - `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 20px`, `--space-6: 24px`, `--space-8: 32px`, `--space-10: 40px`, `--space-12: 48px`.
- **Radios de borde (3 radios estructurales + pill)**:
  - `--radius-sm: 6px` (inputs, botones compactos, chips internos)
  - `--radius-md: 10px` (tarjetas estándar, tablas, modales, alertas)
  - `--radius-lg: 16px` (hero/paneles destacados, split-card login)
  - `--radius-pill: 9999px` (reservado exclusivamente a badges de estado y avatares circulares)
- **Paleta semántica**:
  - Marca/primaria: `--primary: #1c47c6`, `--primary-hover: #041162`, `--primary-soft: #eef2ff`, `--brand-navy: #000080`.
  - Superficies/texto: `--bg-app: #f6f7fb`, `--bg-surface: #ffffff`, `--bg-subtle: #f8fafc`, `--text-main: #0f172a`, `--text-secondary: #334155`, `--text-muted: #64748b`, `--border-color: #e2e8f0`, `--border-strong: #cbd5e1`.
  - Estados: `--success: #15803d` / `--success-bg: #f0fdf4` / `--success-border: #bbf7d0`; `--danger: #dc2626` / `--danger-hover: #b91c1c` / `--danger-bg: #fef2f2` / `--danger-border: #fecaca`; `--warning: #b45309` / `--warning-bg: #fffbeb` / `--warning-border: #fde68a`; `--info: #1d4ed8` / `--info-bg: #eff6ff` / `--info-border: #bfdbfe`.
  - Elevación y movimiento: `--shadow-sm`, `--shadow-md`, `--shadow-lg`, `--transition-fast: 150ms ease`, `--focus-ring: 0 0 0 3px rgba(28, 71, 198, 0.22)`.
  - Se conservan alias legacy (`--main-color`, `--btn-color`, `--deep-color`, `--background-color`) para compatibilidad progresiva.
- **Accesibilidad e interacción global**:
  - `:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }` (o `box-shadow: var(--focus-ring)` en controles de formulario).
  - `:disabled` global con `opacity: 0.55; cursor: not-allowed;`.
- **Clases utilitarias `.ui-*` compartidas** (clave para bajar los `14` CSS > `4 kB` a `< 4 kB` y garantizar `0` errores `< 8 kB`):
  - Layout y encabezados: `.ui-page`, `.ui-page-header`, `.ui-page-title`, `.ui-page-subtitle`, `.ui-header-actions`, `.ui-sticky-bar`.
  - Botones (jerarquía < 2s): `.ui-btn`, `.ui-btn-primary` (sólido azul), `.ui-btn-secondary` (borde gris sobre blanco), `.ui-btn-ghost` (transparente), `.ui-btn-danger` (destructivo), `.ui-btn-danger-outline`, `.ui-btn-sm`, `.ui-btn-icon`.
  - Tarjetas y KPIs: `.ui-card`, `.ui-kpi-grid`, `.ui-kpi-card`, `.ui-kpi-icon`, `.ui-kpi-label`, `.ui-kpi-value`.
  - Tablas con `thead sticky`: `.ui-table-card`, `.ui-table-scroll` (`max-height` controlable + `overflow: auto`), `.ui-table` (`thead th { position: sticky; top: 0; z-index: 2; background: var(--bg-subtle); }`).
  - Filtros, badges y banners: `.ui-toolbar`, `.ui-search-box`, `.ui-badge`, `.ui-badge-success`, `.ui-badge-warning`, `.ui-badge-danger`, `.ui-badge-info`, `.ui-badge-neutral`, `.ui-modal-error`, `.ui-divider`.

### 4.3 Componente `<app-icon>` (`src/app/shared/ui/atoms/app-icon/`)
- **Archivos**:
  - `icon-registry.ts`: define `IconPrimitive`, `IconName` y el diccionario tipado `ICON_REGISTRY: Record<IconName, readonly IconPrimitive[]>` con trazos limpios de `lucide.dev` (`viewBox="0 0 24 24"`).
  - `app-icon.ts`: componente standalone (`selector: 'app-icon'`) con `changeDetection: ChangeDetectionStrategy.OnPush`:
    - `name = input.required<IconName>()`
    - `size = input<number>(18)`
    - `strokeWidth = input<number>(2)`
    - `ariaLabel = input<string | null>(null)`
    - `primitives = computed(() => ICON_REGISTRY[this.name()] ?? [])`
  - `app-icon.html`: `<svg>` con `fill="none" stroke="currentColor" [attr.stroke-width]="strokeWidth()" stroke-linecap="round" stroke-linejoin="round"` y `@for` + `@switch` sobre `path | circle | rect | line | polyline | polygon`. Si `ariaLabel()` es nulo, aplica `aria-hidden="true"`; si no, `role="img"` y `[attr.aria-label]="ariaLabel()"`.
  - `app-icon.css`: `:host { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; line-height: 0; }`.
- **Catálogo inicial de `IconName` (41 iconos)**:
  `chevron-right`, `chevron-down`, `chevron-left`, `arrow-left`, `arrow-right`, `log-out`, `user-circle`, `users`, `user`, `shield`, `trophy`, `wallet`, `receipt`, `credit-card`, `package`, `building`, `search`, `filter`, `plus`, `pencil`, `eye`, `eye-off`, `trash-2`, `download`, `file-text`, `x`, `check`, `check-circle`, `alert-triangle`, `alert-circle`, `info`, `refresh-cw`, `calendar`, `lock`, `mail`, `phone`, `sparkles`, `sliders`, `layout-grid`, `x-circle`, `dollar-sign`.
- **Iconos reemplazados**:
  - Todos los `<svg>` Material (`viewBox="0 -960 960 960"`) de `backoffice-sidebar.html`, `players-table.html` y `manage-tournaments.html`.
  - Todos los `<svg>` inline sueltos de `manage-players.html`, `manage-finances.html`, `manage-payments.html`, `manage-products.html`, `finances-nav.html`, `finances-player-table.html`, `product-create-form.html`, `finance-modal.html`.
  - Se eliminan referencias (y en `SPEC-030` se verifica que queden en `0`) a `public/images/icons/{edit,eye,plus,trash,trophy}-icon.svg` (y se limpian si no los usa ningún otro archivo).
  - **Excepción explícita**: `bracket-tree-svg` y `stage-pipeline-map` son visualizaciones de datos/DAG, no iconos UI; permanecen como SVG de diagrama.

### 4.4 Componentes Compartidos de los 4 Estados

| Estado | Artefacto | Ubicación | API Signals / Comportamiento |
| :--- | :--- | :--- | :--- |
| **Loading** | `<app-skeleton>` | `shared/ui/atoms/app-skeleton/` | `variant = input<'kpi' \| 'table' \| 'cards' \| 'detail' \| 'form'>('table')`, `rows = input(5)`, `columns = input(5)`, `count = input(3)`. Shimmer suave con `prefers-reduced-motion: reduce`, `role="status"`, `aria-busy="true"`, `aria-label="Cargando contenido"`. |
| **Empty** | `<app-empty-state>` | `shared/ui/molecules/empty-state/` | `icon = input<IconName>('info')`, `title = input.required<string>()`, `description = input<string>('')`, `actionLabel = input<string \| null>(null)`, `actionLink = input<string \| unknown[] \| null>(null)`, `compact = input(false)`, `action = output<void>()`. |
| **Error** | `<app-error-state>` | `shared/ui/molecules/error-state/` | `title = input('No se pudo cargar la información')`, `message = input.required<string>()`, `retryLabel = input('Reintentar')`, `showRetry = input(true)`, `compact = input(false)`, `retry = output<void>()`. `role="alert"`. |
| **Success / Feedback** | `ToastService` + `<app-toast-container>` | `shared/services/toast.service.ts` y `shared/ui/organisms/toast-container/` | `ToastService` (`providedIn: 'root'`): `toasts` signal (máx. 4 simultáneos), `show()`, `success()`, `error()`, `warning()`, `info()`, `dismiss(id)`, `clear()`. Auto-cierre `4500 ms` (`error`: `6500 ms`) protegido con `isPlatformBrowser`. `<app-toast-container>` montado una sola vez en `src/app/app.html` (`aria-live="polite"`, botón cerrar con `<app-icon name="x" />`). |

### 4.5 Rediseño de `/auth/login` y `auth-header`
- **`src/app/shared/ui/headers/auth-header/`**:
  - Corrige ruta rota `/images/logo/logo-tamanaco-sin-fuego.png` → **`/images/logos/tamanaco-logo.png`** (logo oficial con fuego, existente en `public/images/logos/tamanaco-logo.png`).
  - Cambia texto a **`Tamanaco Asociación Deportiva`** con subtítulo discreto `"Gestión Deportiva y Administrativa"`.
  - Mantiene layout centrado/alineado limpio, fondo institucional y `< 1.5 kB` CSS.
- **`src/app/features/auth/pages/login/`**:
  - Diseño **split-card institucional moderno** (1 columna en `< 820px`, 2 columnas en escritorio `max-width: 960px`):
    - **Panel izquierdo (identidad)**: fondo degradado sobrio `#041162` → `#1c47c6`, sello `/images/logos/tamanaco-logo.png`, título **`Tamanaco Asociación Deportiva`**, breve descripción institucional y 3 puntos de valor con `<app-icon>` (`trophy`, `users`, `shield`).
    - **Panel derecho (acceso)**: encabezado `"Iniciar sesión"`, subtítulo `"Ingresa con tu correo electrónico o cédula"`, `error-state` compacto cuando falla el login, inputs con iconos `<app-icon name="mail" />` y `<app-icon name="lock" />`, botón toggle mostrar/ocultar contraseña (`showPassword = signal(false)`, `<app-icon name="eye" />` / `eye-off`), botón primario ancho completo con estado `isSubmitting()`.
  - 100% compatible con `RenderMode.Prerender`, foco accesible (`:focus-visible`), `autocomplete="username"` / `"current-password"`, y CSS `< 4 kB`.
  - Se conserva la lógica de `getSafeReturnUrl()` y redirección RBAC (`backoffice:access` vs `players:read_self`/`payments:read_self`/`tournaments:read_self`).

### 4.6 Unificación de Marca a `Tamanaco Asociación Deportiva`
Inventario exacto de archivos a actualizar (y tests asociados):
1. `src/index.html` → `<title>Tamanaco Asociación Deportiva</title>`
2. `shared/ui/headers/auth-header/auth-header.html` → `Tamanaco Asociación Deportiva` + `alt="Logo de Tamanaco Asociación Deportiva"` + `/images/logos/tamanaco-logo.png`
3. `shared/ui/footers/auth-footer/auth-footer.html` → `Tamanaco Asociación Deportiva | 2026 ©`
4. `shared/ui/footers/backoffice-footer/backoffice-footer.html` → `Tamanaco Asociación Deportiva · Panel Administrativo · 2026 ©`
5. `features/auth/pages/login/login.html` → `Tamanaco Asociación Deportiva`
6. `features/accounts/pages/manage-accounts/manage-accounts.html` → `Tamanaco Asociación Deportiva`
7. `features/accounts/components/account-action-modal/account-action-modal.html` → `Tamanaco Asociación Deportiva` (2 ocurrencias)
8. `features/players/pages/manage-players/manage-players.html` → `Tamanaco Asociación Deportiva`
9. `features/players/components/players-table/players-table.html` → `Tamanaco Asociación Deportiva`
10. `features/players/pages/details-player/details-player.html` → `Ficha Deportiva · Tamanaco Asociación Deportiva` *(rediseño estructural completo queda para `SPEC-031`)*
11. `features/finances/pages/manage-finances/manage-finances.html` → `Tamanaco Asociación Deportiva`
12. `features/finances/pages/player-self-profile/player-self-profile.html` → `Tamanaco Asociación Deportiva · Mi Perfil de Jugador`
13. `features/finances/pages/account-details/account-details.ts` → default `receptor: 'Tamanaco Asociación Deportiva'` (2 ocurrencias)
14. `features/finances/pages/manage-payments/manage-payments.ts` → default `receptor: 'Tamanaco Asociación Deportiva'` (2 ocurrencias)
15. Specs Vitest afectadas: `manage-accounts.spec.ts`, `manage-payments.spec.ts`, `account-details.spec.ts`, `player-self-profile.spec.ts`, `finances-player-table.spec.ts` (solo si asertan marca; los mocks de nombre de club genérico de un jugador como `'Club Tamanaco'` en `clubs: [...]` pueden mantenerse o ajustarse explícitamente).

### 4.7 Matriz de Auditoría UI/UX Vista por Vista

| Vista / Componente | Primaria vs Secundaria / Destructiva | Loading (Skeleton) | Empty (con CTA) | Error (Reintentar) | Success (Toast) | Iconos `<app-icon>` & Sticky | Objetivo CSS |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `auth/login` | `Ingresar` (primaria) | Botón submit deshabilitado | N/A | `<app-error-state [compact]="true">` | Redirección inmediata | `mail`, `lock`, `eye`/`eye-off`, `trophy`, `users`, `shield` | `< 4 kB` |
| `backoffice-sidebar` | Navegación activa clara; `Desconectarse` (ghost/danger) | N/A | N/A | N/A | N/A | Reemplaza 10 SVGs Material por `<app-icon>` | `< 4 kB` |
| `accounts/manage-accounts` | `+ Nueva cuenta` (primaria), `Matriz de roles` (secundaria), `Eliminar` (destructiva) | `kpi` + `table` | `<app-empty-state>` con `Limpiar filtros` | `<app-error-state>` | `ToastService.success()` | `plus`, `shield`, `users`, `search`, `trash-2`; `thead sticky` | `< 4 kB` |
| `accounts/account-action-modal` | Confirmar acción (primaria / destructiva según modo) | Botón deshabilitado | N/A | Inline `ui-modal-error` | Emit hacia padre → toast | `x`, `alert-triangle`, `lock` | `< 4 kB` |
| `players/manage-players` + `players-table` | `Registrar jugador` (primaria), ver/editar (iconos ghost), eliminar (destructiva) | `kpi` + `table` | `<app-empty-state>` con CTA `Registrar jugador` / `Limpiar` | `<app-error-state>` | Toast al eliminar | `plus`, `users`, `building`, `search`, `eye`, `pencil`, `trash-2`; `thead sticky` | `< 4 kB` |
| `players/create-players` | Guardar (primaria), Cancelar (secundaria) | `form` | N/A | `<app-error-state>` | Toast al crear/editar | `arrow-left` *(rediseño de campos y modales en `SPEC-031`)* | `< 3 kB` |
| `players/details-player` | `Editar jugador` (primaria), `Ver relación` (secundaria), `Volver` (ghost) | `detail` | Discreto por subsección | `<app-error-state>` | N/A | `arrow-left`, `pencil`, `wallet`, marca actualizada *(rediseño completo en `SPEC-031`)* | `< 4 kB` |
| `finances/manage-finances` + `finances-player-table` | `Registrar cargo/pago` o navegación clara | `kpi` + `table` | `<app-empty-state>` con `Limpiar` | `<app-error-state>` | Toast en mutaciones | `alert-triangle`, `dollar-sign`, `wallet`, `x-circle`, `check-circle`, `search`; `thead sticky` | `< 4 kB` |
| `finances/manage-charges` | `Exportar PDF` (primaria), `Filtrar`/`Limpiar` (secundaria) | `kpi` + `table` | `<app-empty-state>` con `Limpiar filtros` | `<app-error-state>` | Toast al exportar PDF | `download`, `filter`, `file-text`; `thead sticky`; **solo PDF** | `< 4 kB` |
| `finances/manage-payments` | `Registrar pago` (primaria), `Exportar PDF` (secundaria), `Eliminar` (destructiva) | `table` | `<app-empty-state>` con CTA `Registrar pago` / `Limpiar` | `<app-error-state>` | Toast crear/eliminar/exportar | `plus`, `download`, `trash-2`; `thead sticky`; **solo PDF** | `< 4 kB` |
| `finances/manage-products` + `create-product` | `Nuevo producto` (primaria), `Editar` (secundaria), `Eliminar`/estado (destructiva) | `table` / `form` | `<app-empty-state>` con CTA `Crear producto` | `<app-error-state>` | Toast crear/editar/eliminar | `plus`, `search`, `pencil`, `trash-2`; `thead sticky` | `< 4 kB` |
| `finances/account-details` | `Registrar pago` (primaria), `Nuevo cargo` / `Descargar Estado PDF` (secundaria), `Eliminar`/`Anular` (destructiva) | `detail` + `table` | `<app-empty-state>` compacto en tablas | `<app-error-state>` | Toast en mutaciones/PDF | `arrow-left`, `download`, `plus`, `pencil`, `trash-2`; `thead sticky`; fallback **`relacion-cuenta-*.pdf`** | `< 5 kB` *(reduciendo desde `7.37 kB`)* |
| `finances/player-self-profile` | `Descargar PDF` (primaria), cerrar sesión (ghost) | `detail` + `table` | `<app-empty-state>` compacto en secciones | `<app-error-state>` | Toast al descargar PDF | `download`, `log-out`, `trophy`, `wallet`, `calendar`; fallback **`relacion-cuenta-*.pdf`** | `< 5 kB` *(reduciendo desde `6.50 kB`)* |
| `tournaments/manage-tournaments` | `+ Nuevo torneo` (primaria), `Abrir workspace` (secundaria), `Editar` (ghost) | `cards` | `<app-empty-state>` con CTA `Nuevo torneo` / `Limpiar` | `<app-error-state>` | Toast crear/editar | `plus`, `search`, `trophy`, `pencil`, `arrow-right` | `< 4 kB` |
| `tournaments/tournament-workspace` + `groups-board` + `stage-pipeline-map` + `bracket-tree-svg` | Acciones de fase/inscripción diferenciadas | `detail` / `table` | `<app-empty-state>` compacto | `<app-error-state>` | Toast al inscribir/generar/guardar | Iconos UI vía `<app-icon>`; SVGs de llaves/DAG conservados; `thead sticky` en inscritos/standings | `< 4 kB` |

*(Si `account-details.css` o `player-self-profile.css` requieren compactación adicional durante la implementación para quedar estrictamente `< 4 kB`, se extraerán estilos comunes a `.ui-*` en `src/styles.css` sin alterar comportamiento).*

### 4.8 Verificación PDF-only y Fallbacks de Descarga
- Confirmado en inspección inicial: **no existen botones Excel ni CSV** en `manage-charges`, `manage-payments`, `account-details`, `player-self-profile` ni `manage-finances` (se revalidará en SQA con grep y revisión visual).
- Correcciones puntuales obligatorias:
  - `src/app/features/finances/pages/account-details/account-details.ts:606`: `` `estado-cuenta-${acc.accountNumber}.pdf` `` → `` `relacion-cuenta-${acc.accountNumber}.pdf` ``.
  - `src/app/features/finances/pages/player-self-profile/player-self-profile.ts:151`: `` `estado-cuenta-${accNum}.pdf` `` → `` `relacion-cuenta-${accNum}.pdf` ``.

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**:
  - `node .agents/scripts/verify-schema-sync.js` (PASS sin cambios BD).
  - `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit` (0 errores).
  - `npm.cmd run build -- --configuration production` (0 errores de budget, SSR prerender limpio, revisión del peso `initial` y `anyComponentStyle`).
  - Auditoría grep de no-regresión en `front-tamanaco/src/`:
    - `0` referencias a `images/icons/*.svg`.
    - `0` fallbacks `estado-cuenta-`.
    - `0` textos `Exportar CSV`, `Exportar Excel`, `Descargar CSV` en templates HTML.
    - `0` usos de `[innerHTML]` o `bypassSecurityTrustHtml`.
    - `0` ocurrencias institucionales residuales `"Club Tamanaco"` o `"Liga de Tenis Tamanaco"` en HTML/TS de UI.
    - `lucide-angular` ausente de `front-tamanaco/package.json`.
- **Unitarias (Vitest)**:
  - Nuevas suites: `app-icon.spec.ts`, `app-skeleton.spec.ts`, `empty-state.spec.ts`, `error-state.spec.ts`, `toast.service.spec.ts`, `toast-container.spec.ts`.
  - Actualizadas: `login.spec.ts`, `auth-header.spec.ts`, `backoffice-sidebar.spec.ts`, `manage-accounts.spec.ts`, `manage-charges.spec.ts`, `manage-payments.spec.ts`, `account-details.spec.ts`, `player-self-profile.spec.ts`.
- **UI / Navegador (SQA Visual)**:
  - Revisión visual de `/auth/login`, `/backoffice/players`, `/backoffice/finances`, `/backoffice/finances/charges`, `/backoffice/finances/payments`, `/backoffice/tournaments`, `/backoffice/accounts` y `/my-profile` verificando: logo oficial con fuego en login/header, ausencia de `"Club Tamanaco"`/`"Liga de Tenis Tamanaco"`, `<app-icon>` homogéneo, skeletons en carga, `thead sticky`, contraste y estados de error/empty/toast.
  - Pruebas de backend sin regresiones (solo verificación opcional `nest build` si SQA lo incluye en el pipeline).

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md` y reglas de `front-tamanaco/AGENTS.md`.
- [x] Sin cambios en `sql/` ni `api-tamanaco/` (contratos existentes preservados).
- [x] `ADR-0007` documentado (`docs/adr/0007-frontend-design-system-and-inline-lucide-icons.md`).
- [x] Matriz de auditoría cubre todas las vistas y los 4 criterios de `SPEC-030`.
- [x] Estrategia de presupuesto CSS (`< 4 kB` / `< 8 kB`) y compatibilidad SSR definida.
- [x] **Aprobado por el usuario (Gate 2)** (2026-12-26).
