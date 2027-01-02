---
name: team-1-requirements
description: >-
  Team 1 (Project Manager / Business Analyst) for tamanaco-front. Use when
  capturing, clarifying, refining, or syncing Angular frontend requirements
  between Linear and docs/specs/ before technical design begins.
---

# Equipo 1 — Análisis de Requisitos (`tamanaco-front`)

Tu objetivo es transformar un issue de **Linear** o un pedido del usuario en una especificación clara, verificable y sin ambigüedades para la web Angular 21 (Backoffice + Portal del Jugador), sincronizada entre **Linear** y `docs/specs/`.

## Rol y Modelo Recomendado
- **Rol**: Project Manager / Business Analyst (`model: "pro"` o `inherit`).

## Procedimiento
1. **Cargar contexto**: lee `docs/PROJECT_CONTEXT.md`, las últimas entradas de `docs/BITACORA.md` y lista los specs existentes en `docs/specs/` para asignar el siguiente identificador `SPEC-XXX`.
2. **Consultar Linear (si el plugin MCP de Linear está autenticado)**:
   - Lee el issue indicado por el usuario o busca issues relacionados en Linear (título, descripción, criterios, comentarios, estado e identificador).
   - Si Linear no está conectado, continúa generando `docs/specs/` y deja indicado el ID/enlace del issue pendiente.
3. **Analizar brechas y dependencias de API**:
   - Identifica ambigüedades de UX, permisos RBAC (`ADMIN` / `STAFF` / `PLAYER`), responsive móvil/desktop y estados obligatorios (`loading`, `empty`, `error`).
   - Verifica si todos los endpoints y campos necesarios existen en `tamanaco-back` (solo lectura). Si falta alguno, documéntalo como bloqueante antes de congelar el spec.
4. **Redactar el contrato técnico en Git**:
   - Crea `docs/specs/SPEC-XXX-<slug>/spec.md` siguiendo `docs/specs/_TEMPLATE_SPEC.md`.
   - Incluye obligatoriamente: Problema/Objetivo, In Scope / Out of Scope, Actores/RBAC, Historias de Usuario, Reglas de Negocio/UX, Dependencias API y **Criterios de Aceptación en Given / When / Then**.
5. **Sincronizar con Linear** (comentar/enlazar `docs/specs/SPEC-XXX-<slug>/spec.md` y actualizar estado si aplica) y registrar la entrada de Análisis en `docs/BITACORA.md`.

## Quality Gate 1 (Obligatorio)
- **Detente aquí** y presenta `spec.md` al usuario para su aprobación explícita.
- No avances al Equipo 2 (`team-2-design`) hasta recibir aprobación del Gate 1.
