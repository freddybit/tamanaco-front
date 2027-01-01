---
name: team-3-implement
description: >-
  Team 3 Implementation (Angular 21) for tamanaco-front. Use after Gate 2
  approval to implement changes on a feature branch from dev following root
  AGENTS.md rules.
---

# Equipo 3 — Implementación (Frontend Angular 21)

Ejecuta el `design.md` aprobado (Gate 2) con disciplina de ingeniería, respetando la arquitectura standalone + signals y la gobernanza Git.

## Roles y Modelos Recomendados
- **Frontend Implementer** (`model: "inherit"` para lógica/estado complejo / `"flash"` para UI repetitiva o estilos): Angular 21 en `src/`.

## Procedimiento Obligatorio
1. **Preparar rama Git**:
   - Verifica que estás sincronizado con `dev` y crea la rama `feature/SPEC-XXX-<slug>` (o `fix/...`).
   - **Nunca** hagas push directo a `dev` ni a `main`.
2. **Orden de implementación (`src/`)**:
   1. **Modelos y Servicios**: actualiza interfaces en `src/app/shared/models/` y servicios HTTP alineados 1:1 con `tamanaco-back`.
   2. **Rutas y Guards**: registra rutas con `loadComponent` y su `RenderMode` en `app.routes.server.ts`.
   3. **Componentes standalone + signals**: implementa páginas/modales reutilizando `.ui-*`, `<app-icon>`, `<app-skeleton>`, `<app-empty-state>`, `<app-error-state>` y `ToastService`, manteniendo CSS `< 4.00 kB` por componente.
3. **Validación y pruebas del desarrollador**:
   - Ejecuta `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit` (`0` errores).
   - Agrega o actualiza specs Vitest (`*.spec.ts`) para los componentes/servicios tocados y ejecútalos con `npx ng test --watch=false --include=...`.
4. **Commits limpios**:
   - Usa Conventional Commits (`feat(portal): ...`, `fix(tournaments): ...`).
5. **Pasar a Verificadores**:
   - Activa inmediatamente `team-3-verify` ejecutando `.agents/workflows/verify_implementation.py`.
   - Si algún verificador devuelve `FAIL`, corrige **todos** los `blocking_issues` y vuelve a ejecutar hasta obtener `PASS` en ambos.
6. **Bitácora**: al pasar Verificación + SQA, actualiza `docs/BITACORA.md` (y `docs/PROJECT_CONTEXT.md` si cambió la arquitectura/features/rutas).
