---
name: team-4-sqa
description: >-
  Team 4 Software Quality Assurance (Static & Dynamic Testing) for
  tamanaco-front. Use after both Verifiers PASS to run TypeScript check, build,
  security audit, Vitest unit tests, and optional browser UI E2E tests.
---

# Equipo 4 — SQA (`tamanaco-front`, Estático y Dinámico)

Garantiza calidad integral del cliente web Angular 21 antes de abrir el Pull Request hacia `dev`, combinando análisis estático y pruebas dinámicas.

## Modo de Ejecución Recomendado
Ejecuta el workflow paralelo con `run_workflow`:
- **Script**: `.agents/workflows/run_sqa_pipeline.py`
- **Args**: `{ "spec_path": "docs/specs/SPEC-XXX-<slug>/spec.md", "base_branch": "dev", "run_browser_e2e": true }`

## 1. Pruebas Estáticas (Static SQA)
1. **Tipado estricto**: `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit` → `0` errores.
2. **Build y presupuestos**: `npx ng build --configuration production` (o `development`) → sin errores ni warnings `anyComponentStyle` nuevos.
3. **Auditoría de seguridad**:
   - Revisar `git diff dev...HEAD` buscando secretos hardcodeados, tokens, XSS (`innerHTML`/`bypassSecurityTrust*` injustificado) o URLs sensibles.
   - Revisar vulnerabilidades críticas/altas cuando se modifique `package.json`.

## 2. Pruebas Dinámicas (Dynamic SQA)
1. **Unit Tests (Vitest)**:
   - Ejecutar `npx ng test --watch=false` (o al menos todas las suites afectadas) y comprobar `0` regresiones respecto a la línea base documentada en `docs/PROJECT_CONTEXT.md`.
2. **UI E2E Tests (Navegador)**:
   - Cuando `run_browser_e2e: true`, validar flujos críticos con el subagente `browser` (formularios, tablas, responsive móvil, sin errores en consola ni requests `5xx`).

## Criterio de Salida y Retroalimentación
- Si **Static** o **Dynamic** falla: devolver reporte reproducible (`steps`, `expected`, `actual`, `file/route`) al Equipo 3 (`team-3-implement`) y repetir el ciclo.
- Si todo pasa **PASS**:
  1. Registrar resultados completos en `docs/BITACORA.md` (y actualizar `docs/PROJECT_CONTEXT.md` si aplica).
  2. Reportar al usuario y preparar/abrir el PR hacia `dev` con el resumen de Verificación + SQA.
