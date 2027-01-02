# [SPEC-XXX] Título del Requerimiento

- **Estado**: `Borrador` | `Pendiente Gate 1` | `Aprobado` | `En Implementación` | `Completado`
- **Fecha**: YYYY-MM-DD
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Issue Linear**: `<ID y URL del issue en Linear>`
- **Rama objetivo**: `feature/SPEC-XXX-slug`

---

## 1. Problema y Objetivo
Describe qué necesidad de UX o negocio del Club Tamanaco resuelve esta funcionalidad en la web y el valor esperado.

## 2. Alcance
### Incluido (In Scope)
- ...

### Excluido (Out of Scope)
- ...

## 3. Actores y Permisos (RBAC en UI)
| Rol | Vistas / Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| ADMIN | ... | ... |
| STAFF | ... | ... |
| PLAYER | ... | ... |

## 4. Historias de Usuario
- **HU-1**: Como `<rol>`, quiero `<acción>`, para `<beneficio>`.

## 5. Reglas de Negocio y UX
1. **RN-1**: ...
2. **RN-2**: ...

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Flujo principal exitoso
- **Given** ...
- **When** ...
- **Then** ...

### Escenario 2: Validación / Error esperado
- **Given** ...
- **When** ...
- **Then** ...

## 7. Impacto y Dependencias
- **Frontend (`src/`)**: rutas, páginas, modales, servicios y modelos impactados.
- **Dependencias de API (`tamanaco-back`)**: confirmar que todos los endpoints y campos requeridos existen (si falta alguno, detenerse y escalar).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [ ] Todas las ambigüedades resueltas con el Product Owner.
- [ ] Sincronizado con el issue en Linear.
- [ ] **Aprobado por el usuario (Gate 1)**.
