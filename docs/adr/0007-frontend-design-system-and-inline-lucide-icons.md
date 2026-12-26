# ADR-0007: Sistema de Diseño CSS Global y Componente `<app-icon>` con Primitivas SVG Lucide Inline

- **Fecha**: 2026-12-26
- **Estado**: `Aceptado` *(aprobado en Gate 2 de `SPEC-030`, 2026-12-26)*
- **Contexto / Spec**: `docs/specs/SPEC-030-ui-ux-design-system-icons-and-login/`

## Contexto
Antes de salir a producción, la auditoría de `front-tamanaco/` evidenció cuatro problemas arquitectónicos de frontend:
1. **Presupuestos CSS en riesgo (`angular.json`)**: `14` hojas de estilo de componentes superan actualmente el umbral de advertencia `4 kB` de `anyComponentStyle` (ej. `account-details.css` en `7.37 kB`, cerca del error `8 kB`; `player-self-profile.css` en `6.50 kB`; `manage-accounts.css` en `6.30 kB`; `backoffice-sidebar.css` en `4.97 kB`) debido a la duplicación de botones, tarjetas KPI, tablas y estados en cada feature.
2. **Bundle inicial ajustado**: el build de producción parte en `843.26 kB` frente al límite de error `1 MB` de `initial`. Agregar librerías externas pesadas o fuentes de iconos aumentaría innecesariamente el tamaño de descarga.
3. **Iconografía heterogénea**: conviven glifos Material (`viewBox="0 -960 960 960"` rellenos), SVGs inline con distintos `stroke-width` y `5` archivos estáticos en `public/images/icons/*.svg` que no heredan `currentColor`.
4. **Ausencia de primitivas compartidas de estado**: varias vistas duplican textos planos (`"Cargando..."`), banners de error sin acción y avisos de éxito inline sin auto-cierre.

Además, la aplicación utiliza Angular 21 con **SSR** (`RenderMode.Prerender` en `/auth/login`, `RenderMode.Client` en `my-profile` y `backoffice/**`), y las reglas de seguridad prohíben `[innerHTML]` o `bypassSecurityTrustHtml` sobre contenido dinámico.

## Opciones Consideradas
1. **Opción A — Instalar `lucide-angular` y mantener CSS encapsulado por componente**:
   - *Ventajas*: iconos Lucide listos sin mantener el registro manual.
   - *Desventajas*: nueva dependencia npm en Angular 21, incremento adicional sobre el bundle inicial de `843 kB`, riesgo de incompatibilidad menor en SSR/tree-shaking y no resuelve la duplicación CSS (> `4 kB` por componente).
2. **Opción B — Tokens + capa de utilidades semánticas (`.ui-*`) en `src/styles.css` + `<app-icon>` declarativo con registro propio inline + primitivas de 4 estados**:
   - *Ventajas*: **0 dependencias npm**, **0 superficie XSS** (renderizado declarativo con `@for` + `@switch`, sin `[innerHTML]` ni `DomSanitizer`), **100% SSR-safe**, herencia automática de `color` vía `stroke="currentColor"`, impacto mínimo en el bundle inicial y reducción drástica del CSS encapsulado por componente (`< 4 kB`).
   - *Desventajas*: incorporar un nuevo icono no registrado exige añadir sus primitivas en `icon-registry.ts`.

## Decisión
Se elige la **Opción B**:
- Centralizar tokens de espaciado (múltiplos `4px`/`8px`), `3` radios estructurales (`--radius-sm`, `--radius-md`, `--radius-lg`), paleta semántica, foco accesible `:focus-visible` y clases utilitarias reutilizables `.ui-*` en `front-tamanaco/src/styles.css`.
- Crear `<app-icon>` standalone en `src/app/shared/ui/atoms/app-icon/` respaldado por `icon-registry.ts` con primitivas SVG estilo Lucide (`viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="2"`, `stroke-linecap="round"`, `stroke-linejoin="round"`), renderizadas exclusivamente mediante `@for` y `@switch`.
- Crear primitivas compartidas standalone para los 4 estados: `<app-skeleton>`, `<app-empty-state>`, `<app-error-state>` y `ToastService` + `<app-toast-container>` (con `isPlatformBrowser` para timers compatibles con SSR).

## Consecuencias
- **Positivas**:
  - Presupuesto `anyComponentStyle` holgado (`< 4 kB` en la mayoría de componentes, `0` errores `< 8 kB`).
  - Presupuesto `initial` protegido (`0` dependencias externas agregadas).
  - Consistencia geométrica, cromática y de trazos en todo el backoffice, login y portal del jugador.
  - Cero uso de `[innerHTML]`/`DomSanitizer`; cumplimiento estricto de SSR.
- **Negativas / Trade-offs**:
  - El equipo debe mantener `icon-registry.ts` (catálogo tipado `IconName`) cuando una futura feature requiera un icono nuevo.
  - Los cambios en clases globales `.ui-*` requieren verificación visual transversal (cubierta por SQA en `SPEC-030`).
- **Acciones requeridas**:
  - Implementar los tokens `.ui-*`, `<app-icon>` y componentes de estado en `SPEC-030`, reemplazar todos los SVGs sueltos/estáticos y eliminar las referencias a `public/images/icons/*.svg`.
  - Mantener `bracket-tree-svg` y `stage-pipeline-map` como SVGs de visualización de datos (no iconos UI).
