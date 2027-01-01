---
name: team-3-verify
description: >-
  Team 3 Read-Only Verifiers (Architecture & Contracts/UI) for tamanaco-front.
  Use after implementation to audit both perspectives independently in parallel
  via run_workflow before SQA.
---

# Equipo 3b — Verificadores Independientes Solo-Lectura (`tamanaco-front`)

Los verificadores **NUNCA editan código**. Su único trabajo es auditar la implementación contra `spec.md`, `design.md` y `AGENTS.md`, emitiendo un veredicto estructurado (`PASS` o `FAIL`).

## Modo de Ejecución Recomendado
Ejecuta el workflow paralelo con `run_workflow`:
- **Script**: `.agents/workflows/verify_implementation.py`
- **Args**: `{ "spec_path": "docs/specs/SPEC-XXX-<slug>/spec.md", "design_path": "docs/specs/SPEC-XXX-<slug>/design.md", "base_branch": "dev" }`
- **Modelo**: `"pro"` para ambos verificadores; con tope `with_budget`.

## Checklist por Verificador

### 1. `frontend-architecture` (Solo-Lectura)
- `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit` pasa con `0` errores.
- Componentes standalone + signals (`input`, `output`, `computed`, `inject()`), sin `NgModule`.
- Sin imports de servidor (`express`, `fs`, etc.) en código de cliente/SSR-unsafe.
- Rutas con `:id` o privadas correctamente declaradas en `app.routes.server.ts` y protegidas con guards.
- Sin warnings nuevos `anyComponentStyle` (`> 4.00 kB`) ni `NG8xxx`.

### 2. `frontend-contracts-ui` (Solo-Lectura)
- Modelos TypeScript y payloads alineados 1:1 con los DTOs reales de `tamanaco-back` (sin campos inventados).
- Formularios reactivos validan los mismos obligatorios/formatos que la API.
- Estados obligatorios (`loading`, `empty`, `error`), RBAC en UI (ocultar acciones sin permiso), accesibilidad básica (`aria-*`, contraste, focus) y diseño responsive (`≤ 768px`).
- Cumplimiento fiel de los criterios de `spec.md` y `design.md`.

## Contrato de Veredicto
Cada verificador debe devolver estrictamente:
```json
{
  "verifier": "frontend-architecture | frontend-contracts-ui",
  "status": "PASS | FAIL",
  "blocking_issues": ["[archivo:linea] descripción accionable"],
  "warnings": ["observaciones no bloqueantes"]
}
```
Si alguno retorna `FAIL`, el ciclo regresa automáticamente a `team-3-implement` (máx. 3 rondas) antes de pasar a `team-4-sqa`.
