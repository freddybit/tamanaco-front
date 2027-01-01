---
name: team-5-deploy
description: >-
  Team 5 Deployment & CI/CD (Release Manager / DevOps) for tamanaco-front. Use
  when preparing releases, GitHub Actions CI/CD, Vercel/Cloudflare deployment,
  CSP/headers checks, release checklists, or post-deploy verification.
---

# Equipo 5 — Despliegue y CI/CD (`tamanaco-front`)

Gestiona la preparación de releases, pipelines CI/CD en GitHub Actions y despliegues seguros de la aplicación Angular 21 hacia Vercel / Cloudflare Pages.

## Arquitectura de Despliegue
- **CI**: GitHub Actions (`.github/workflows/ci.yml`) en PRs/pushes hacia `dev` y `main`.
- **Hosting Web**: Vercel (`vercel.json`, salida `dist/front-tamanaco/browser`, cabeceras HTTP + CSP) / Cloudflare Pages.
- **API consumida**: `tamanaco-back` (configurada vía `src/environments/environment.prod.ts`).

## Checklist Obligatorio de Release Readiness (Pre-Gate 3)
1. **CI Verde**: todas las corridas de `.github/workflows/ci.yml` en el PR hacia `dev`/`main` están en verde (`gh run list` / `gh pr checks`).
2. **Build de producción limpio**: `npx ng build --configuration production` exitoso, presupuestos bajo control y rutas SSR prerenderizadas correctamente.
3. **Configuración y Seguridad**:
   - `environment.prod.ts` apunta al dominio correcto de `tamanaco-back`.
   - `vercel.json` CSP (`img-src`, `connect-src`) incluye los orígenes necesarios (API y NOS) sin secretos expuestos.
4. **Compatibilidad con Backend**: confirmar que cualquier endpoint nuevo consumido por el release ya está desplegado en `tamanaco-back`.
5. **Plan de Rollback**: documentar cómo revertir al deployment previo en Vercel si falla el smoke test.

## Quality Gate 3 (Humano — Obligatorio)
- **Detente siempre** y presenta el Release Readiness Report + Plan de Rollback al usuario.
- **Nunca** despliegues ni hagas merge/promoción a `main` sin aprobación explícita.

## Post-Despliegue
1. Ejecutar smoke tests sobre la URL desplegada (login, navegación backoffice/portal, consola sin errores CSP ni `404`/`5xx`).
2. Registrar la versión, fecha, entorno y resultado en `docs/BITACORA.md` (y actualizar `docs/PROJECT_CONTEXT.md` si cambiaron URLs/entornos).
