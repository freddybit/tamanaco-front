# [DESIGN-XXX] Diseño Técnico Frontend — Título del Requerimiento

- **Spec asociado**: `docs/specs/SPEC-XXX-slug/spec.md`
- **Estado**: `Borrador` | `Pendiente Gate 2` | `Aprobado`
- **Fecha**: YYYY-MM-DD
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/NNNN-...md` (si aplica)

---

## 1. Arquitectura de Vista y Flujo
Descripción de alto nivel y diagrama Mermaid de navegación o interacción con la API.

```mermaid
sequenceDiagram
    participant User as Usuario
    participant UI as Angular Component (Signals)
    participant Svc as HTTP Service
    participant API as tamanaco-back API
    User->>UI: Acción
    UI->>Svc: Llamada tipada
    Svc->>API: HTTP Request (Bearer JWT)
    API-->>Svc: JSON Response
    Svc-->>UI: Actualiza Signals
```

## 2. Rutas, Guards y RenderMode
| Ruta | Componente | Guard / Permiso | RenderMode |
| :--- | :--- | :--- | :--- |
| `/...` | `FeaturePage` | `permissionGuard('...')` | `Client` / `Prerender` |

## 3. Modelos, Servicios y Componentes (`src/app/`)
- **Modelos (`shared/models/`)**: interfaces alineadas 1:1 con DTOs de `tamanaco-back`.
- **Servicios (`features/<dominio>/services/`)**: endpoints consumidos y manejo de errores HTTP.
- **Componentes standalone**: inputs/outputs, signals, formularios reactivos, estados (`loading`, `empty`, `error`), responsive móvil (`≤ 768px`) y presupuesto CSS `< 4.00 kB`.

## 4. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**: `tsc --noEmit`, `ng build`, auditoría XSS/secretos.
- **Unitarias (Vitest)**: specs de componentes/servicios/guards (`*.spec.ts`).
- **UI E2E**: flujo crítico en navegador (desktop y móvil).

## 5. Checklist de Aprobación (Gate 2)
- [ ] Alineado con `docs/PROJECT_CONTEXT.md` y `AGENTS.md`.
- [ ] Contratos de API verificados contra `tamanaco-back` (sin campos inventados).
- [ ] **Aprobado por el usuario (Gate 2)**.
