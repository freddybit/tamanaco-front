# [SPEC-028] Gestor de Cuentas de Administradores, Staff y Activación de Jugadores (RBAC)

- **Estado**: `Listo para Despliegue` *(Verificación paralela y SQA en verde el 2026-12-26; pendiente Gate 3)*
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd4481c38142c374619175d1?pvs=204
- **Rama objetivo**: `feature/SPEC-028-accounts-and-staff-manager`

---

## 1. Problema y Objetivo
La API base de cuentas (`SPEC-014` en `api-tamanaco/src/auth/controllers/accounts.controller.ts`) permite únicamente listar perfiles y roles, crear cuentas y reemplazar roles, pero:
- No existe ninguna pantalla en el backoffice de **`Liga de Tenis Tamanaco`** para que un **`ADMIN`** cree o administre otras cuentas de **`ADMIN`**, equipo **`STAFF`** o active cuentas de jugadores (`PLAYER`).
- Faltan operaciones esenciales de mantenimiento sobre cuentas existentes: listado de jugadores pendientes de activación, edición de correo de acceso, reseteo de contraseña y eliminación de cuenta (con protección anti-lockout).
- Actualmente `POST /accounts/profiles` no bloquea explícitamente asignar el rol `PLAYER` a una cuenta sin `playerKey` vinculado.

El objetivo de `SPEC-028` es entregar el **Gestor de Cuentas** completo (Backend + Frontend), **estrictamente aislado para `ADMIN`** mediante los permisos existentes `accounts:read` y `accounts:manage` (sin cambios DDL en BD), de modo que `STAFF` y `PLAYER` no tengan visibilidad ni acceso alguno al módulo.

## 2. Alcance
### Incluido (In Scope)
- **Backend (`api-tamanaco/src/auth/`)**:
  - **Mantener y endurecer endpoints existentes bajo `@Controller('accounts')`**:
    - `GET /accounts/profiles` (`accounts:read`): lista cuentas existentes con correo, tipo (Admin/Staff vs Jugador), roles, permisos efectivos, `displayName` derivado, fecha de creación y resumen de `Player` vinculado (sin exponer nunca `hashPassword`).
    - `GET /accounts/roles` (`accounts:read`): lista roles y sus permisos asociados.
    - `POST /accounts/profiles` (`accounts:manage`): crea cuentas de **`ADMIN`**/**`STAFF`** sin `playerKey` o activa cuentas de jugadores existentes (`playerKey` presente). Endurecer validación: rechazar con `400 Bad Request` si se intenta asignar el rol `PLAYER` a una cuenta sin `playerKey`.
    - `PUT /accounts/profiles/:profileKey/roles` (`accounts:manage`): reemplaza roles de forma transaccional, manteniendo la protección anti-lockout (`400 Bad Request` si dejaría al sistema sin ningún `ADMIN`, `adminCount <= 1`) y rechazando con `400 Bad Request` el rol `PLAYER` en cuentas sin `playerKey`.
  - **Nuevos endpoints bajo `@Controller('accounts')`**:
    - `GET /accounts/unlinked-players` (`accounts:read`): lista jugadores registrados (`Player`) que aún no tienen `Profile`, incluyendo sus correos registrados y documento de identidad (`IdentityDocument`) para facilitar su activación.
    - `PATCH /accounts/profiles/:profileKey/email` (`accounts:manage`): actualiza el correo de acceso del `Profile`, validando formato `@IsEmail()`, normalizando a minúsculas/trim y garantizando unicidad global (`409 Conflict` si ya pertenece a otra cuenta o jugador).
    - `PATCH /accounts/profiles/:profileKey/password` (`accounts:manage`): resetea la contraseña de una cuenta (`8..72` caracteres, hash `bcryptjs`), sin exponer jamás el hash.
    - `DELETE /accounts/profiles/:profileKey` (`accounts:manage`): elimina físicamente el `Profile` (y sus `ProfileRole` en cascada) con protección anti-lockout (`400 Bad Request` si es el último `ADMIN` activo del sistema). Si `player_profileKey` no es nulo, conserva intacto al `Player` y todos sus correos, finanzas, torneos y partidos; si `player_profileKey` es nulo y el `Email` asociado tiene `Player_profileKey IS NULL`, elimina también ese `Email` huérfano dentro de la misma transacción.
  - **Pruebas RBAC y de servicio**:
    - Pruebas unitarias en `accounts.service.spec.ts` (incluyendo los nuevos casos de endurecimiento, edición de correo, reseteo de clave, listado de jugadores sin cuenta y eliminación segura).
    - Pruebas de integración HTTP / E2E verificando `401 Unauthorized` sin token y `403 Forbidden` estricto para `STAFF` y `PLAYER` en **todos** los endpoints `/accounts/**` (existentes y nuevos).
- **Frontend (`front-tamanaco/`)**:
  - Nueva feature de gestión de cuentas bajo `/backoffice/accounts` (`RenderMode.Client`, ya cubierto por `backoffice/**`), protegida con `permissionGuard` y `data: { permissions: ['accounts:read'] }`.
  - **`BackofficeSidebar`**: agregar sección **`Cuentas`** (o **`Cuentas y Accesos`**) estrictamente condicionada a `@if (authService.hasPermission('accounts:read'))`, completamente invisible para `STAFF`.
  - Vista principal **`ManageAccounts`** (componente standalone Angular 21 con Signals, `ReactiveFormsModule`, modales in-place consistentes con el backoffice, presupuesto CSS `< 8 kB` e identidad oficial **`Liga de Tenis Tamanaco`**):
    - **KPIs resumen**: Total cuentas, Administradores, Staff, Jugadores con acceso y Jugadores pendientes de activar.
    - **Pestaña 1 — Cuentas activas**:
      - Búsqueda por nombre/correo, filtro por rol (`Todos` / `ADMIN` / `STAFF` / `PLAYER`) y filtro por tipo (`Todos` / `Admin y Staff` / `Jugadores`).
      - Indicador visual **`(Tú)`** para la sesión actual, resumen de roles/permisos, y acciones in-place (condicionadas a `accounts:manage`): **Crear cuenta Admin/Staff**, **Editar roles**, **Cambiar correo**, **Resetear contraseña** y **Eliminar cuenta**.
    - **Pestaña 2 — Jugadores sin acceso**:
      - Búsqueda por nombre/correo/cédula y botón **Activar cuenta**, que abre modal in-place para activar el `Profile` vía `POST /accounts/profiles` con `playerKey` (correo precargado/editable si tiene múltiples o 0 correos, contraseña segura y roles por defecto `['PLAYER']`).
    - **Advertencia reforzada en auto-modificación**: si existen ≥ 2 `ADMIN` y el usuario autenticado se remueve su propio rol `ADMIN` o elimina su propia cuenta, mostrar confirmación explícita reforzada; al completarse, refrescar sesión / cerrar sesión o redirigir fuera de `/backoffice/accounts`.
  - Pruebas Vitest para `BackofficeSidebar` (oculto para `STAFF`, visible para `ADMIN`), servicio `AccountsService` frontend y componente `ManageAccounts`.

### Excluido (Out of Scope)
- Cambios DDL en `sql/` (se mantienen **39 tablas, 56 FKs y 26 permisos RBAC** en `sql/insert-rbac.sql`).
- Creación, edición o eliminación dinámica de `Role` o `Permission` desde la UI.
- Desactivación lógica (`isActive` en `Profile`).
- Cambio de contraseña propio desde el perfil del usuario (`/auth/password`) o recuperación de contraseña por correo electrónico (SMTP).
- Columna explícita `displayName` en `Profile` (se mantiene la derivación actual).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | Acceso completo a `/backoffice/accounts` y a todos los endpoints `/accounts/**` (`accounts:read` y `accounts:manage`): listar cuentas/roles/jugadores sin cuenta, crear `ADMIN`/`STAFF`, activar `PLAYER`, cambiar roles, editar correo, resetear contraseña y eliminar cuentas | No puede remover el rol `ADMIN` ni eliminar la cuenta cuando sea el último `ADMIN` activo del sistema (`adminCount <= 1`). No puede asignar rol `PLAYER` a una cuenta sin `playerKey`. |
| `STAFF` | Ninguna sobre este módulo | No ve enlace en `BackofficeSidebar`, `permissionGuard` redirige fuera de `/backoffice/accounts/**`, y el backend devuelve `403 Forbidden` en todos los endpoints `/accounts/**`. |
| `PLAYER` | Ninguna sobre este módulo | Sin acceso al backoffice; el backend devuelve `403 Forbidden` en todos los endpoints `/accounts/**`. |
| No autenticado | Ninguna | El backend devuelve `401 Unauthorized` en todos los endpoints `/accounts/**`. |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN`, quiero ver todas las cuentas activas filtrando por rol, tipo y texto, para auditar quién tiene acceso a la plataforma de **`Liga de Tenis Tamanaco`**.
- **HU-2**: Como `ADMIN`, quiero crear nuevas cuentas de `ADMIN` y `STAFF` con correo único y contraseña segura, para delegar la operación del backoffice sin registrarlos como jugadores.
- **HU-3**: Como `ADMIN`, quiero ver la lista de jugadores existentes sin acceso y activar su cuenta `PLAYER` desde una pestaña dedicada, para habilitarles el ingreso a `/my-profile`.
- **HU-4**: Como `ADMIN`, quiero editar los roles de una cuenta existente sin riesgo de dejar a la liga sin ningún administrador activo.
- **HU-5**: Como `ADMIN`, quiero actualizar el correo de acceso o resetear la contraseña de una cuenta existente, para resolver cambios de correo u olvidos de clave.
- **HU-6**: Como `ADMIN`, quiero eliminar cuentas obsoletas (de `ADMIN`/`STAFF` o acceso de jugador) sabiendo que los datos deportivos y financieros del jugador nunca se pierden y que no puedo eliminar al último `ADMIN`.
- **HU-7**: Como `STAFF` o `PLAYER`, no debo ver opciones del Gestor de Cuentas ni poder acceder a sus rutas web o endpoints API.

## 5. Reglas de Negocio
1. **RN-1 (Aislamiento estricto por RBAC)**: Se reutilizan exclusivamente los permisos existentes `accounts:read` y `accounts:manage` (asignados solo a `ADMIN`). Todo endpoint `/accounts/**` exige JWT válido (`401`) y el permiso correspondiente (`403` para `STAFF` y `PLAYER`). En Frontend, `BackofficeSidebar` oculta el módulo sin `accounts:read` y `/backoffice/accounts/**` usa `permissionGuard` con `accounts:read`.
2. **RN-2 (Cero cambios DDL)**: Se conservan intactas las 39 tablas, 56 FKs y 26 permisos en `sql/insert-rbac.sql`. `displayName` se mantiene derivado (`Player.firstName + firstLastname` si tiene jugador; parte local del correo antes de `@` si es cuenta Admin/Staff).
3. **RN-3 (Regla de roles por tipo de cuenta)**: Una cuenta sin `playerKey` (`ADMIN`/`STAFF`) **no** puede recibir el rol `PLAYER` (ni en `POST /accounts/profiles` ni en `PUT /accounts/profiles/:profileKey/roles` → `400 Bad Request`). Las cuentas vinculadas a un `Player` sí pueden tener `PLAYER` (por defecto al activar) y opcionalmente combinarse con `STAFF` o `ADMIN`.
4. **RN-4 (Activación 1:1 de jugadores existentes)**: Al activar un `Player` (`POST /accounts/profiles` con `playerKey`), si el jugador no existe → `404 Not Found`; si ya tiene `Profile` → `409 Conflict`; si el correo indicado ya pertenece a otro `Player` o `Profile` → `409 Conflict`. Si se omite `email` y el jugador tiene exactamente 1 correo sin `Profile`, se reutiliza automáticamente; si tiene 0 o más de 1 y no se indicó correo → `400 Bad Request`.
5. **RN-5 (Protección anti-lockout — último `ADMIN`)**: Tanto `PUT /accounts/profiles/:profileKey/roles` (cuando remueve `ADMIN`) como `DELETE /accounts/profiles/:profileKey` (cuando el perfil posee rol `ADMIN`) verifican el número total de perfiles con rol `ADMIN`. Si `adminCount <= 1`, la operación se rechaza con `400 Bad Request`. Si existen ≥ 2 `ADMIN` y el usuario autenticado se modifica o elimina a sí mismo, el backend lo permite y la UI exige advertencia reforzada y refresca/cierra sesión o redirige fuera de `/backoffice/accounts`.
6. **RN-6 (Edición de correo de acceso único)**: `PATCH /accounts/profiles/:profileKey/email` valida formato `@IsEmail()`, normaliza (`trim().toLowerCase()`), verifica que el perfil exista (`404 Not Found`) y que el nuevo correo no esté en uso por ningún otro registro en `Email` (`409 Conflict`).
7. **RN-7 (Reseteo seguro de contraseña sin exposición de hashes)**: `PATCH /accounts/profiles/:profileKey/password` valida longitud `8..72` caracteres, almacena el hash con `bcryptjs` y nunca devuelve `hashPassword` en ninguna respuesta API.
8. **RN-8 (Preservación de `Player` y limpieza de `Email` huérfano al eliminar)**: Al eliminar un `Profile` en transacción:
   - Se eliminan sus filas `ProfileRole` y el `Profile`.
   - Si `player_profileKey` no es nulo, **no** se elimina ni altera el `Player`, ni su `Email`, ni sus registros financieros o deportivos.
   - Si `player_profileKey` es nulo y el `Email` vinculado tiene `Player_profileKey IS NULL`, se elimina también dicho `Email` huérfano para liberar la dirección de correo.
9. **RN-9 (Identidad visual y calidad UI)**: Toda la interfaz utiliza la denominación oficial **`Liga de Tenis Tamanaco`** (no `Club Tamanaco`), componentes standalone Angular 21 con Signals, `ReactiveFormsModule`, modales in-place consistentes con el backoffice y presupuestos CSS `< 8 kB`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Aislamiento estricto RBAC (`STAFF` y `PLAYER`)
- **Given** un usuario autenticado con rol `STAFF` o `PLAYER`, o un cliente sin token.
- **When** intenta navegar a `/backoffice/accounts` o invoca cualquiera de los endpoints bajo `/accounts/**` (`GET /accounts/profiles`, `GET /accounts/roles`, `GET /accounts/unlinked-players`, `POST /accounts/profiles`, `PUT /accounts/profiles/:id/roles`, `PATCH /accounts/profiles/:id/email`, `PATCH /accounts/profiles/:id/password`, `DELETE /accounts/profiles/:id`).
- **Then** sin token responde `401 Unauthorized`; `STAFF` y `PLAYER` reciben `403 Forbidden` en todos los endpoints; en Frontend `STAFF` no ve el enlace `Cuentas` en `BackofficeSidebar` y `permissionGuard` lo redirige fuera de `/backoffice/accounts`.

### Escenario 2: Listado de cuentas y filtros en el Gestor
- **Given** un `ADMIN` autenticado en `/backoffice/accounts`.
- **When** carga la pestaña **Cuentas activas** y combina búsqueda por texto con filtro por rol (`STAFF`) o tipo (`Admin y Staff`).
- **Then** ve las KPIs actualizadas, la lista filtrada con su indicador `(Tú)` en su propia fila y sin exponer `hashPassword`.

### Escenario 3: Creación de cuenta `ADMIN`/`STAFF` y validación de rol/duplicado
- **Given** un `ADMIN` con permiso `accounts:manage`.
- **When** crea una cuenta sin `playerKey` con correo nuevo y rol `STAFF` (o `ADMIN`).
- **Then** responde `201 Created`, el nuevo usuario puede iniciar sesión en `POST /auth/login`; si el correo ya existe responde `409 Conflict`; y si se intenta asignar el rol `PLAYER` sin `playerKey` responde `400 Bad Request`.

### Escenario 4: Activación de cuenta de un jugador existente (`PLAYER`)
- **Given** un jugador existente en la pestaña **Jugadores sin acceso** (`GET /accounts/unlinked-players`).
- **When** el `ADMIN` pulsa **Activar cuenta**, ingresa contraseña segura y confirma.
- **Then** `POST /accounts/profiles` responde `201 Created`, el jugador desaparece de **Jugadores sin acceso**, aparece en **Cuentas activas** con rol `PLAYER` y puede autenticarse; un segundo intento sobre el mismo jugador devuelve `409 Conflict`.

### Escenario 5: Actualización de roles y protección anti-lockout
- **Given** existen cuentas activas y solo queda un `ADMIN` en el sistema.
- **When** el `ADMIN` intenta remover su propio rol `ADMIN` (`PUT /accounts/profiles/:id/roles` con `['STAFF']`).
- **Then** responde `400 Bad Request` impidiendo el lockout; si existen ≥ 2 `ADMIN`, la operación se permite (`200 OK`) y si afectó al usuario autenticado, la UI refresca/cierra sesión o redirige fuera de `/backoffice/accounts`.

### Escenario 6: Edición de correo electrónico de una cuenta
- **Given** un `ADMIN` editando el correo de una cuenta existente desde el modal in-place.
- **When** envía un correo válido y disponible en `PATCH /accounts/profiles/:id/email`.
- **Then** responde `200 OK`, el correo se actualiza en minúsculas y el usuario debe iniciar sesión con el nuevo correo; si el correo ya está registrado por otra cuenta/jugador, responde `409 Conflict`.

### Escenario 7: Reseteo de contraseña
- **Given** un `ADMIN` usando la acción **Resetear contraseña** sobre una cuenta existente.
- **When** envía una contraseña válida (`8..72` caracteres) en `PATCH /accounts/profiles/:id/password`.
- **Then** responde `200 OK` (sin exponer `hashPassword`) y el usuario puede iniciar sesión con la nueva contraseña (la anterior deja de funcionar).

### Escenario 8: Eliminación segura de cuenta (anti-lockout, preservación de `Player` y limpieza de `Email`)
- **Given** existen un único `ADMIN`, un segundo `STAFF` (sin jugador) y un `PLAYER` con cuenta activa.
- **When** el `ADMIN` intenta eliminar al último `ADMIN`, luego elimina la cuenta `STAFF` y finalmente elimina la cuenta del `PLAYER`.
- **Then** eliminar al último `ADMIN` responde `400 Bad Request`; eliminar la cuenta `STAFF` borra `Profile`, `ProfileRole` y su `Email` huérfano (`Player_profileKey IS NULL`) dejando el correo libre para reutilización; y eliminar la cuenta del `PLAYER` borra únicamente `Profile` y `ProfileRole`, preservando intacto al `Player` (que vuelve a aparecer en **Jugadores sin acceso**).

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios DDL ni de semillas (se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**).
- **Backend (`api-tamanaco/`)**:
  - `src/auth/controllers/accounts.controller.ts` (4 nuevos endpoints + RBAC intacto).
  - `src/auth/services/accounts.service.ts` (nuevas operaciones, endurecimiento de rol `PLAYER` sin `playerKey`, anti-lockout en eliminación, preservación de `Player` y limpieza de `Email` huérfano).
  - `src/auth/repositories/auth.repository.ts` (consulta de jugadores sin `Profile`, verificación de correo disponible y helpers transaccionales).
  - `src/auth/dto/` (nuevos DTOs `UpdateProfileEmailDto` y `ResetProfilePasswordDto` con `class-validator`).
  - `src/auth/interfaces/auth.interfaces.ts` (tipo `UnlinkedPlayerDto`).
  - `src/auth/services/accounts.service.spec.ts`, nueva suite de integración HTTP RBAC y actualización de `test/auth-rbac.e2e-spec.ts`.
- **Frontend (`front-tamanaco/`)**:
  - `src/app/shared/models/accounts.model.ts` (o ampliación en `shared/models/`).
  - `src/app/features/accounts/` (servicio `AccountsService`, página `ManageAccounts` con KPIs, 2 pestañas y modales in-place, tests Vitest).
  - `src/app/core/app.routes.ts` (ruta `/backoffice/accounts` con `permissionGuard` y `data: { permissions: ['accounts:read'] }`).
  - `src/app/shared/ui/sidebars/backoffice-sidebar/` (enlace `Cuentas` visible solo con `accounts:read` + actualización de `backoffice-sidebar.spec.ts`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (activación de jugadores `PLAYER` incluida; reseteo de contraseña + edición de correo + eliminación física sin cambios DDL; anti-lockout solo cuando sea el último `ADMIN`; `displayName` derivado sin cambios DDL; aislamiento estricto RBAC y branding `Liga de Tenis Tamanaco`).
- [x] Sincronizado con Notion (https://app.notion.com/p/44239948fd4481c38142c374619175d1?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)** (2026-12-26).
