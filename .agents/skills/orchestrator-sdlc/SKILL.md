---
name: orchestrator-sdlc
description: >-
  Master SDLC coordinator for tamanaco-front (Angular 21 Web App). Use when the
  user wants to run a frontend feature, bugfix, or initiative end-to-end across
  the 5 agent teams (Requirements, Design, Implementation + Verification, SQA,
  Deploy), enforcing Quality Gates, Linear/Git specs, and
  BITACORA/PROJECT_CONTEXT logs.
---

# Orquestador SDLC — Tamanaco Tennis Frontend (`tamanaco-front`)

Coordina los 5 equipos de agentes respetando los Quality Gates humanos, la memoria persistente y la regla de consumidor estricto de `tamanaco-back`.

## Regla de Inicio Obligatoria
1. Lee [docs/PROJECT_CONTEXT.md](../../../docs/PROJECT_CONTEXT.md) y las últimas entradas de [docs/BITACORA.md](../../../docs/BITACORA.md).
2. Identifica en qué fase se encuentra el requerimiento y qué `SPEC-XXX` aplica.

## Mapa de Equipos y Gates
| Fase | Skill / Workflow | Gate / Modo |
| :--- | :--- | :--- |
| **1. Análisis** | `team-1-requirements` | **GATE 1 humano obligatorio** antes de pasar a Diseño |
| **2. Diseño** | `team-2-design` | **GATE 2 humano obligatorio** antes de tocar código |
| **3. Implementación** | `team-3-implement` | Autónomo en rama `feature/<ID>-<slug>` desde `dev` |
| **3b. Verificación** | `team-3-verify` + `.agents/workflows/verify_implementation.py` | Autónomo: 2 verificadores solo-lectura en paralelo (`frontend-architecture`, `frontend-contracts-ui`) hasta `PASS` (máx. 3 rondas) |
| **4. SQA** | `team-4-sqa` + `.agents/workflows/run_sqa_pipeline.py` | Autónomo: Estático + Dinámico (Vitest + Browser E2E); si falla devuelve a Equipo 3 |
| **5. Despliegue** | `team-5-deploy` | **GATE 3 humano obligatorio** antes de desplegar o promover a `main` |

## Reglas de Coordinación
1. **No saltes Gates**: nunca inicies Diseño sin aprobación del `spec.md`, ni Implementación sin aprobación del `design.md`, ni Despliegue sin aprobación explícita.
2. **Prohibido tocar el backend**: si falta un endpoint o campo en `tamanaco-back`, documéntalo y detente para que el usuario lo resuelva en el repo backend.
3. **Ciclo autónomo Fases 3 ↔ 4**: una vez aprobado Gate 2, ejecuta Implementación → `run_workflow` (`verify_implementation.py`) → `run_workflow` (`run_sqa_pipeline.py`). Si hay hallazgos bloqueantes, corrige y re-ejecuta hasta verde antes de reportar al usuario.
4. **Cierre obligatorio (Definition of Done)**:
   - Actualiza [docs/BITACORA.md](../../../docs/BITACORA.md) con el resumen de cambios, decisiones y resultados de Verificación/SQA.
   - Actualiza [docs/PROJECT_CONTEXT.md](../../../docs/PROJECT_CONTEXT.md) si se añadieron/modificaron features, rutas, componentes compartidos o deuda técnica.
   - Prepara o abre el PR desde `feature/<ID>-<slug>` hacia `dev` (nunca push directo a `dev` ni `main`).
