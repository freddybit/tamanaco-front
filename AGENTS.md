# Reglas del Repositorio — Tamanaco Tennis Frontend (`tamanaco-front`)

Este repositorio contiene **únicamente el cliente web en Angular 21** (Backoffice Admin/Staff + Portal del Jugador) de **Tamanaco Tennis Management**.

---

## 1. Regla de oro: consumidor estricto de la API (`tamanaco-back`)
- **NO modifiques, crees ni sugieras ejecutar cambios** dentro del backend (`tamanaco-back`, NestJS, TypeORM, PostgreSQL, `sql/`, Cloud Run) ni en el cliente móvil (`tamanaco-app`).
- Si una pantalla o flujo necesita un endpoint nuevo, un campo adicional en un DTO o un cambio en reglas de negocio:
  1. **No inventes campos ni simules contratos falsos** como solución definitiva.
  2. Documenta exactamente qué endpoint/campo/error falta (método, ruta, payload esperado y caso de uso).
  3. Detente e indícaselo al usuario para que lo implemente primero en `tamanaco-back`.

## 2. Memoria Persistente
- **Lectura obligatoria al iniciar cualquier tarea**: lee [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) y las últimas entradas de [docs/BITACORA.md](docs/BITACORA.md) para trabajar con el estado real del proyecto.
- **Cierre obligatorio (Definition of Done)**: ninguna fase ni feature se cierra sin agregar una entrada en [docs/BITACORA.md](docs/BITACORA.md) (y actualizar [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) si cambió arquitectura, módulos, rutas, design system o deuda técnica).

## 3. Flujo de Trabajo de los 5 Equipos y Quality Gates
1. **Equipo 1 — Análisis (`team-1-requirements`)**: Linear (issues) ↔ `docs/specs/<ID>-<slug>/spec.md`. **GATE 1 humano obligatorio.**
2. **Equipo 2 — Diseño (`team-2-design`)**: `docs/specs/<ID>-<slug>/design.md` + ADRs en `docs/adr/`. **GATE 2 humano obligatorio.**
3. **Equipo 3 — Implementación + Verificadores (`team-3-implement` / `team-3-verify`)**: implementación en `src/` + auditoría paralela solo-lectura (`frontend-architecture`, `frontend-contracts-ui`). Itera automáticamente hasta `PASS`.
4. **Equipo 4 — SQA (`team-4-sqa`)**: pruebas estáticas (`tsc`, `ng build`, seguridad) y dinámicas (Vitest + E2E navegador). Itera automáticamente con Equipo 3 hasta pasar verde.
5. **Equipo 5 — Despliegue (`team-5-deploy`)**: checklist de release, CI/CD y Vercel/Cloudflare. **GATE 3 humano obligatorio.**

## 4. Arquitectura y Convenciones — Angular 21 (`src/`)
- **Standalone components** siempre (sin `NgModule`).
- **Estado reactivo con Signals** (`signal`, `computed`, `input`, `output`) y `inject()` en lugar de inyección por constructor.
- **Estructura por features**:
  - `src/app/features/<dominio>/{pages,components,services}/`
  - `src/app/shared/ui/{atoms,molecules,organisms,layouts,headers,footers,sidebars}/`
  - `src/app/shared/{models,services,utils}/`
- **Formularios**: `ReactiveFormsModule` tipado (`FormGroup`, `FormControl`, `FormArray`) con `Validators` acordes a la nulabilidad y formato del backend (`tamanaco-back`).
- **Alineación con la API**: todo modelo/payload en `src/app/shared/models/` debe coincidir con los DTOs reales de `tamanaco-back`.
- **Seguridad SSR / Cliente**: nunca usar imports de servidor (`express`, `fs`, etc.) dentro de componentes de navegador (cuidado con auto-imports como `Router` desde `express` en lugar de `@angular/router`). Importar explícitamente directivas/pipes usados en templates (ej. `FlexRenderDirective` con TanStack Table).
- **Sistema de diseño**: reutilizar tokens `.ui-*` de `src/styles.css`, `<app-icon>`, `<app-skeleton>`, `<app-empty-state>`, `<app-error-state>` y `ToastService`. Respetar el presupuesto `anyComponentStyle < 4.00 kB`.

## 5. Gobernanza Git y Validación Obligatoria
- Crea siempre una rama por feature desde `dev`: `feature/<ID>-<slug>` (o `fix/<ID>-<slug>`).
- **Prohibido** hacer push o merge directo a `main` o `dev`; todo entra por Pull Request hacia `dev`.
- Usa **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
- Nunca commitees secretos ni archivos de entorno con credenciales.
- Para ejecutar builds en Windows PowerShell donde `npm.ps1` esté restringido, invoca directamente `node ./node_modules/...`, `npm.cmd` o `npx.cmd`.
- Antes de cerrar cambios en `tamanaco-front`:
  1. `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit` (`0` errores).
  2. `ng build --configuration development` (o `production`) sin nuevos errores ni warnings `anyComponentStyle`.
  3. Tests Vitest afectados (`npx ng test --watch=false --include=...`) en verde.
