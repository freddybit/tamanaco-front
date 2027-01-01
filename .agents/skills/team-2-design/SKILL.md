---
name: team-2-design
description: >-
  Team 2 (Frontend Architect & UI Specifier) for tamanaco-front. Use after Gate
  1 approval to produce Angular 21 technical design docs, routing/RenderMode,
  state/signals design, component hierarchy, and ADRs.
---

# Equipo 2 — Diseño y Arquitectura (`tamanaco-front`)

Convierte un `spec.md` aprobado (Gate 1) en un diseño técnico completo para Angular 21 (standalone, signals, SSR-safe) antes de escribir código.

## Roles y Modelo Recomendado
- **Frontend Architect / UI Specifier** (`model: "pro"` o `inherit`).

## Procedimiento
1. **Leer contexto y spec aprobado**:
   - Lee `docs/PROJECT_CONTEXT.md`, `docs/specs/SPEC-XXX-<slug>/spec.md` y `AGENTS.md`.
   - Inspecciona las rutas en `src/app/core/app.routes.ts` / `app.routes.server.ts`, los modelos en `src/app/shared/models/` y los componentes `.ui-*` en `src/styles.css` y `src/app/shared/ui/`.
2. **Diseño de Contratos y Modelos**:
   - Mapea 1:1 cada modelo TypeScript y servicio HTTP con los DTOs reales de `tamanaco-back` (solo lectura). Nunca inventes campos no soportados por la API.
3. **Diseño de Rutas, Estado y Componentes (`src/app/`)**:
   - Define rutas (especificando `RenderMode` en `app.routes.server.ts` si llevan `:id` o requieren cliente).
   - Define guards (`authGuard`, `permissionGuard`, `playerSelfGuard`, `guestGuard`).
   - Define componentes standalone con signals (`input`, `output`, `computed`), formularios reactivos tipados, estados obligatorios (`loading`, `empty`, `error`), accesibilidad, responsive móvil (`≤ 768px`, *bottom-sheet* en modales cuando aplique) y presupuesto CSS `< 4.00 kB`.
4. **Estrategia de Pruebas**:
   - Mapea cada escenario *Given/When/Then* del `spec.md` a tests Vitest y flujos E2E en navegador para el Equipo 4.
5. **Documentar entregables**:
   - Crea `docs/specs/SPEC-XXX-<slug>/design.md` siguiendo `docs/specs/_TEMPLATE_DESIGN.md`.
   - Si hay una decisión arquitectónica relevante, crea un ADR en `docs/adr/NNNN-<slug>.md` usando `docs/adr/_TEMPLATE_ADR.md`.
   - Registra el avance en `docs/BITACORA.md`.

## Quality Gate 2 (Obligatorio)
- **Detente aquí** y presenta `design.md` (y ADRs si existen) al usuario para su aprobación explícita.
- No edites código hasta que el Gate 2 esté aprobado.
