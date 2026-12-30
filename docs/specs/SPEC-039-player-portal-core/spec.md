# [SPEC-039] Portal del Jugador (Core): Layout, Perfil, Directorio, Estado de Cuenta y Torneos

- **Estado**: `Aprobado`
- **Fecha**: 2026-12-29
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44639948fd4481d9b16ff578df2224e1?pvs=204
- **Rama objetivo**: `feature/SPEC-039-player-portal-core`
- **Spec complementaria posterior**: `SPEC-040` (Autorregistro de resultados de partidos propios, doble confirmación por rival y bandeja de disputas)

---

## 1. Problema y Objetivo
Actualmente, los usuarios con rol `PLAYER` cuentan únicamente con una vista monolítica (`/my-profile`, componente `player-self-profile`) que carece de navegación lateral, no permite gestionar su propio perfil ni credenciales, no ofrece un directorio deportivo para consultar a otros jugadores y mezcla la información de cuenta corriente con los torneos propios en pestañas. Además, no permite explorar torneos en los que el jugador no participa y mantiene habilitadas descargas PDF que el negocio desea desactivar temporalmente para este rol.

El objetivo de **`SPEC-039`** es construir el **Portal del Jugador (Core)** sobre un layout dedicado (`PlayerLayout` + `PlayerSidebar`) con la misma ergonomía visual y responsive que el backoffice administrativo, entregando:
1. Navegación dedicada desktop/móvil para jugadores (`≥ 769px` sidebar colapsable; `≤ 768px` header fijo con drawer hamburguesa + barra inferior de 4 iconos).
2. Autogestión segura del propio perfil deportivo (ver, editar y **baja lógica**) y de credenciales de acceso (correo y contraseña).
3. Directorio deportivo público (solo lectura, con proyección controlada) **estrictamente separado** del gestor de cuentas/perfiles RBAC (`/accounts/**`, bloqueado por completo para `PLAYER`).
4. Estado de cuenta financiero estrictamente de **solo lectura** (sin PDFs, sin registro de pagos/cargos, sin catálogo de productos base y con aislamiento Anti-IDOR).
5. Dos vistas separadas de Torneos (**Mis Torneos** y **Explorar Torneos**) con detalle completo de solo lectura (inscritos sanitizados, estadísticas, tablas, llaves y partidos propios), **sin exportación PDF** en esta iteración.

## 2. Alcance
### Incluido (In Scope)
1. **Layout y Navegación del Portal (`PlayerLayout` + `PlayerSidebar`)**
   - Desktop/Tablet (`≥ 769px`): sidebar lateral colapsable (`248px`/`64px`) con logo de **Tamanaco Asociación Deportiva**, nombre y rol del jugador, botón **Desconectarse** y secciones claras.
   - Teléfono (`≤ 768px`): header fijo superior (`.mob-header`, `58px`) + menú hamburguesa con drawer lateral + barra inferior fija (`.mob-bottom-nav`, `58px + safe-area-inset-bottom`) con **4 iconos rápidos**:
     1. **Mis Torneos** (`trophy`)
     2. **Explorar Torneos** (`compass` / `layout-grid`)
     3. **Directorio de Jugadores** (`users`)
     4. **Mi Estado de Cuenta** (`wallet`)
     *(Mi Perfil, Seguridad de Cuenta y Cerrar sesión residen en el drawer hamburguesa y el sidebar).*
   - Reutilización del sistema de diseño global en `front-tamanaco/src/styles.css` (escala `<h1>`, KPIs en 2 columnas con última impar a ancho completo, `.ui-tabs` uniformes, modales *bottom-sheet*, `anyComponentStyle < 4.00 kB`).
   - Redirección de `/my-profile` hacia el nuevo portal (`/portal/**`) preservando compatibilidad de enlaces previos y actualización de `robots.txt` para excluir `/portal/`.

2. **Mi Perfil y Seguridad de Cuenta**
   - **Ver y editar su propio perfil deportivo**: nombre completo (primer/segundo nombre y apellido), fecha de nacimiento, sexo, documento de identidad (`type`/`docNumber`), ubicación (`Place`), teléfonos de contacto, fotografías (`photoOne`/`photoTwo` WebP vía Neon Object Storage acotadas al propio jugador) y clubes afiliados (`PlayerClub`).
   - **Categorías de tenis y ranking**: estrictamente de **solo lectura** (gestionados únicamente por `ADMIN`/`STAFF`).
   - **Cambio de correo electrónico de acceso y contraseña**: exige validar la **contraseña actual** (`bcryptjs`), valida formato y unicidad del nuevo correo (`409` si ya existe) y aplica longitud de contraseña `8..72` caracteres (con hash `bcrypt` factor `12`).
   - **Baja lógica (eliminar mi perfil)**: diálogo de confirmación explícita que exige contraseña actual y advierte la revocación del acceso. Marca al jugador/perfil como inactivo (`isActive = false` / `deletedAt`), bloquea futuros inicios de sesión, oculta al jugador del directorio público y **preserva íntegramente el historial financiero (`Account`, `Charge`, `Payment`) y deportivo (`Participation`, `Match`, `Set`, `Double`, `Stats`)**, evitando disparar los `ON DELETE CASCADE` actuales de `sql/alter.sql`.

3. **Directorio Deportivo Público (solo lectura) vs. Bloqueo de Perfiles RBAC**
   - Búsqueda y listado de jugadores activos en el club.
   - Ficha deportiva pública de **solo lectura** (sin botones de editar/borrar) exponiendo **únicamente**:
     - Nombre completo y fotografía(s).
     - Sexo y **edad calculada** (derivada de la fecha de nacimiento en servidor, sin exponer necesariamente la fecha exacta si se prefiere; ver RN-6).
     - **Documento de identidad** (`type`/`docNumber`).
     - Clubes afiliados.
     - Categorías de tenis y ranking.
     - Estadísticas deportivas (`Stats`).
   - **Ocultamiento estricto** (en payload API y en UI) de: correo electrónico, teléfonos, dirección/ubicación privada, credenciales, roles/permisos RBAC y toda información financiera (saldos, morosidad, cargos, pagos).
   - **Bloqueo total (`403 Forbidden`)** de `/accounts/**` y de cualquier gestión o lectura de cuentas/perfiles RBAC (`Profile`, `Role`, `Permission`) para `PLAYER`.

4. **Mi Estado de Cuenta (Finanzas — estrictamente solo lectura propia)**
   - Visualización de resumen/KPIs de cuenta propia, movimientos cronológicos, cargos y pagos aplicados con filtros de fecha/período.
   - **Prohibiciones estrictas (UI y Backend)**:
     - **Sin exportación PDF** (`GET /finances/my-account/statement/export` restringido, rechazando a `PLAYER` con `403`).
     - **Sin registrar pagos ni generar/editar/anular cargos**.
     - **Sin acceso al catálogo de productos base** (`/products`).
     - **Anti-IDOR absoluto**: identidad derivada exclusivamente desde `@CurrentUser()` (imposible consultar estados de cuenta, cargos o pagos de otros jugadores manipulando rutas, IDs o query params).

5. **Torneos en Dos Vistas Separadas (solo lectura, sin PDF)**
   - **Vista 1 — Mis Torneos**: torneos en los que el jugador participa actualmente o ha participado (Singles o Dobles).
   - **Vista 2 — Explorar Torneos (Otros Torneos)**: ventana/sección separada con los torneos en los que el jugador **NO** participa.
   - Detalle solo lectura de cualquier torneo (en ambas vistas) permitiendo ver:
     - Jugadores/parejas inscritos (**sanitizados**: sin morosidad, sin estado financiero, sin correo/teléfono).
     - Estadísticas generales del torneo y por participante.
     - Tablas de posiciones (por grupo y Tabla General).
     - Fases y árbol de eliminación directa (llaves).
     - Sus propios partidos resaltados/listados (cuando el jugador participa en el torneo).
   - **Exportación PDF de torneos deshabilitada** para `PLAYER` en esta iteración (ocultar botones PDF en el portal y rechazar con `403` los endpoints `/tournaments/my-tournaments/.../export` para `PLAYER`).

### Excluido (Out of Scope)
- **Autorregistro de resultados de partidos propios, doble confirmación por rival y bandeja/resolución de disputas por `ADMIN`/`STAFF`** → se aborda en **`SPEC-040`**.
- Inscripción o retiro autónomo de torneos por parte del jugador.
- Exportaciones PDF para `PLAYER` (ni en Estado de Cuenta ni en Torneos).
- Pagos en línea o pasarelas de pago.
- Eliminación física (`DELETE FROM Player`) desde el portal del jugador.

## 3. Actores y Permisos (RBAC)
Se mantienen los 3 roles (`ADMIN`, `STAFF`, `PLAYER`). Para `SPEC-039` se proponen permisos granulares adicionales para `PLAYER` (nombres definitivos y detalle de asignación en `design.md` / `sql/insert-rbac.sql`):

| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| **`PLAYER`** | `players:read_self`, `players:update_self` (nuevo), `players:delete_self` (nuevo, baja lógica), `players:read_directory` (nuevo, ficha pública sanitizada), `payments:read_self` (solo lectura, **sin PDF**), `tournaments:read_self`, `tournaments:read_portal` (nuevo, Mis Torneos + Explorar Torneos en solo lectura, **sin PDF**), lectura de catálogos necesarios (`clubs`, `place`) y `storage:upload` acotado estrictamente a su propia foto (`player-photo`). | **Bloqueo total (`403`)** a `/backoffice/**`, `/accounts/**`, `GET /players` administrativo, `POST/PATCH/DELETE /players/:id`, `/products`, `/charges`, `/payments`, exportación PDF de cuenta y de torneos, cuentas de terceros y cualquier mutación de torneos/partidos/categorías/ranking. |
| **`STAFF`** | Mismos permisos actuales en backoffice + visualización normal de jugadores activos (y estado inactivo si aplica para operación). | Sin acceso a `/accounts/**` ni limpieza de storage. |
| **`ADMIN`** | Control total actual + visibilidad de jugadores dados de baja lógica para auditoría contable/deportiva. | Sin cambios a protecciones anti-lockout. |

## 4. Historias de Usuario
- **HU-1**: Como `PLAYER`, quiero navegar por un portal dedicado con sidebar colapsable en desktop y menú hamburguesa + barra inferior de 4 iconos en teléfono, para acceder cómodamente a todas mis secciones.
- **HU-2**: Como `PLAYER`, quiero ver, editar y dar de baja lógica mi propio perfil deportivo (incluyendo datos personales, teléfonos, ubicación, fotos y clubes), sin perder la integridad histórica del club ni poder alterar mis categorías o ranking.
- **HU-3**: Como `PLAYER`, quiero cambiar mi correo electrónico de acceso y mi contraseña validando mi contraseña actual, para mantener mi cuenta segura.
- **HU-4**: Como `PLAYER`, quiero buscar otros jugadores y ver únicamente su ficha deportiva pública (incluyendo documento de identidad y edad calculada, sin correo/teléfono/finanzas/cuentas RBAC), para conocer a mis rivales y compañeros.
- **HU-5**: Como `PLAYER`, quiero consultar exclusivamente mi propio estado de cuenta en solo lectura (KPIs, movimientos, cargos y pagos), sin acceso a PDFs, productos base ni cuentas de terceros.
- **HU-6**: Como `PLAYER`, quiero ver **Mis Torneos** en una sección y **Explorar Torneos** (en los que no participo) en otra sección aparte, entrando al detalle solo lectura de cualquiera de ellos sin ver datos financieros ajenos ni botones de PDF.
- **HU-7**: Como `PLAYER`, dentro del detalle de un torneo en el que participo, quiero consultar inscritos, estadísticas, tablas de grupo, Tabla General, llaves y mis propios partidos.
- **HU-8**: Como `ADMIN`, quiero que el borrado de perfil por un jugador preserve sus cargos, pagos, participaciones y resultados históricos, y que la app impida el acceso de `PLAYER` a `/accounts/**` y PDFs.

## 5. Reglas de Negocio
1. **RN-1 (Anti-IDOR estricto)**: Todos los endpoints de autoservicio (`/players/me`, `/auth/me/email`, `/auth/me/password`, `/finances/my-account/**`, `/tournaments/my-tournaments/**`) derivan `playerKey`/`profileKey` **exclusivamente** de `@CurrentUser()` en el JWT; se rechazan o ignoran parámetros de identidad enviados por cliente (`forbidNonWhitelisted: true`).
2. **RN-2 (Baja lógica, nunca `DELETE` físico)**: Al dar de baja su propio perfil, el backend marca el registro como inactivo (`isActive = false` / `deletedAt = NOW()` en `Player` y/o `Profile`), revoca el acceso al sistema (`POST /auth/login` y endpoints protegidos rechazan la cuenta con `401`/`403` y mensaje claro) y lo excluye del directorio público, conservando intactos `Account`, `Charge`, `Payment`, `Participation`, `Double`, `Match`, `Set` y `Stats`.
3. **RN-3 (Confirmación de baja y cambios de credenciales)**: Tanto `DELETE /players/me` (baja lógica) como `PATCH /auth/me/email` y `PATCH /auth/me/password` exigen verificar la **contraseña actual** con `bcryptjs`.
4. **RN-4 (Unicidad y seguridad de credenciales)**: El nuevo correo debe pasar validación de formato (`@IsEmail`, `@MaxLength(255)`) y ser único (conflicto `409` si pertenece a otro usuario). La nueva contraseña debe tener entre `8` y `72` caracteres y almacenarse con `BCRYPT_SALT_ROUNDS = 12`.
5. **RN-5 (Campos editables vs. solo lectura en perfil propio)**: `PATCH /players/me` acepta únicamente datos personales, documento, ubicación (`place_placeKey`), teléfonos, fotografías (`photoOne`/`photoTwo`) y clubes afiliados (`clubs`). Cualquier intento de enviar `tennisCategories`, `ranking`, `account`, `roles` o `status` es rechazado (`400 Bad Request`).
6. **RN-6 (Proyección estricta del Directorio Público)**: `GET /players/directory` y `GET /players/directory/:id` solo devuelven jugadores **activos** e incluyen exclusivamente: `profileKey`, nombre completo, `photoOneUrl`, `photoTwoUrl`, `sex`, `age` (edad calculada en años cumplidos), `identityDocument` (`type`, `docNumber`), `clubs`, `tennisCategories` (con ranking/categoría) y `stats`. **Nunca** exponen `emails`, `phones`, `account`, `delinquencyStatus`, `roles`, `permissions` ni `profile`.
7. **RN-7 (Bloqueo total de `/accounts/**` y cuentas RBAC)**: Ningún usuario con rol `PLAYER` puede leer ni modificar `/accounts/**`, `Role` o `Permission` (`403 Forbidden` en backend y rutas ocultas/protegidas en frontend).
8. **RN-8 (Estado de cuenta estrictamente solo lectura)**: `PLAYER` solo consulta `GET /finances/my-account` y `GET /finances/my-account/statement`. Quedan bloqueados con `403 Forbidden`: `GET /finances/my-account/statement/export`, `/products/**`, `/charges/**`, `/payments/**`, `/finances/accounts/**` y `/finances/summary`.
9. **RN-9 (Separación de Torneos y detalle sanitizado)**: `Mis Torneos` devuelve únicamente torneos donde el jugador tiene `Participation` (Singles o Dobles). `Explorar Torneos` devuelve únicamente torneos donde el jugador **no** participa. El detalle de portal (`GET /tournaments/portal/:tourKey`) **omite** `delinquencyStatus`, `charges`, `tournamentAmount`, `emails`, `phones` y `docNumber` de otros inscritos (en la lista del torneo solo se expone identidad deportiva básica, mientras el documento de identidad se consulta en la ficha del directorio según RN-6).
10. **RN-10 (Sin exportación PDF para `PLAYER`)**: Todos los botones de exportación PDF permanecen ocultos en el Portal del Jugador y los endpoints PDF (`/finances/my-account/statement/export` y `/tournaments/my-tournaments/:tourKey/.../export`) rechazan solicitudes de usuarios que no posean permiso administrativo (`payments:read` / `tournaments:read` según corresponda).
11. **RN-11 (Subida segura de foto propia)**: Si `PLAYER` solicita firma en `POST /storage/presign-upload`, solo se permite `purpose = 'player-photo'` (nunca `tournament-*`).
12. **RN-12 (Presupuesto UI y diseño consistente)**: Todo el frontend del portal reutiliza `src/styles.css` (`--text-*`, `.ui-*`, `.ui-kpi-grid`, `.ui-tabs`, modales *bottom-sheet*) y mantiene `anyComponentStyle < 4.00 kB` con `0` warnings en `ng build --configuration production`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Navegación del Portal (`PlayerLayout` + `PlayerSidebar`) en desktop y móvil
- **Given** un usuario autenticado únicamente con rol `PLAYER`.
- **When** inicia sesión y accede al sistema (o navega a `/my-profile`).
- **Then** es redirigido a `/portal/**` dentro de `PlayerLayout`: en desktop (`≥ 769px`) ve el sidebar colapsable con el logo Tamanaco y las secciones del portal; en móvil (`≤ 768px`) ve `.mob-header` con botón hamburguesa (drawer) y `.mob-bottom-nav` con los **4 iconos** (`Mis Torneos`, `Explorar Torneos`, `Directorio de Jugadores`, `Mi Estado de Cuenta`); y si intenta abrir `/backoffice/**`, es redirigido o rechazado.

### Escenario 2: Ver y editar perfil propio (sin poder alterar categoría/ranking)
- **Given** un `PLAYER` autenticado en `/portal/profile`.
- **When** actualiza su teléfono, ubicación, foto WebP y clubes afiliados y guarda los cambios.
- **Then** el backend persiste los cambios exclusivamente en su propio `playerKey` y retorna `200 OK`; sus categorías y ranking permanecen de solo lectura en la UI, y si envía campos prohibidos (`tennisCategories` o `roles`) vía HTTP, el backend responde `400 Bad Request`.

### Escenario 3: Cambio de correo y contraseña con validación de contraseña actual
- **Given** un `PLAYER` autenticado en la sección de seguridad de `/portal/profile`.
- **When** ingresa una contraseña actual incorrecta para cambiar su correo o contraseña.
- **Then** el backend rechaza con `401`/`400` y no modifica datos; cuando la contraseña actual es correcta, el correo es único y la nueva contraseña tiene `8..72` caracteres, persiste el cambio (`bcrypt` factor `12`) y el nuevo login funciona con las nuevas credenciales.

### Escenario 4: Baja lógica del perfil propio preservando historial
- **Given** un `PLAYER` con historial financiero (cargos/pagos) y participaciones previas en torneos.
- **When** confirma la baja lógica de su perfil introduciendo su contraseña actual.
- **Then** el jugador y su cuenta quedan inactivos (`isActive = false` / `deletedAt`), su sesión se cierra, futuros intentos de `POST /auth/login` fallan, desaparece del directorio público, y sus registros en `Account`, `Charge`, `Payment`, `Participation`, `Match`, `Set` y `Stats` **permanecen intactos** en PostgreSQL.

### Escenario 5: Directorio público de jugadores y bloqueo total de `/accounts/**`
- **Given** un `PLAYER` autenticado en `/portal/players`.
- **When** busca a otro jugador activo y abre su ficha pública.
- **Then** visualiza nombre, foto(s), sexo, edad calculada, documento de identidad (`type`/`docNumber`), clubes, categorías/ranking y estadísticas deportivas, **sin** ver correo, teléfono, saldo ni morosidad; y si intenta consumir `GET /accounts/profiles` o navegar a `/backoffice/accounts`, recibe `403 Forbidden`.

### Escenario 6: Mi Estado de Cuenta (solo lectura, sin PDF, sin productos, Anti-IDOR)
- **Given** un `PLAYER` autenticado en `/portal/account`.
- **When** consulta su resumen financiero, movimientos, cargos y pagos.
- **Then** visualiza únicamente sus propios datos sin botones de PDF, pago ni cargo; además, llamadas directas a `GET /finances/my-account/statement/export`, `GET /products`, `GET /charges`, `GET /payments`, `GET /finances/accounts/:otroId` o `GET /finances/my-account?playerKey=999` responden `403` o `400`.

### Escenario 7: Mis Torneos vs. Explorar Torneos (solo lectura, sin PDF)
- **Given** un `PLAYER` inscrito únicamente en el Torneo A (existiendo además el Torneo B donde no participa).
- **When** abre `/portal/my-tournaments` y `/portal/tournaments`, e ingresa al detalle de ambos.
- **Then** `Mis Torneos` lista únicamente el Torneo A y `Explorar Torneos` lista únicamente el Torneo B; en ambos detalles ve inscritos sanitizados (sin morosidad ni datos de contacto), estadísticas, tablas por grupo, Tabla General y llaves (y sus propios partidos en el Torneo A), **sin botones PDF**; y llamadas directas a `/tournaments/my-tournaments/:tourKey/.../export` responden `403 Forbidden`.

### Escenario 8: Aislamiento Anti-IDOR y validación de `storage:upload`
- **Given** un `PLAYER` autenticado intentando manipular el sistema vía HTTP.
- **When** llama a `POST /storage/presign-upload` con `purpose: 'tournament-banner'` o intenta `PATCH /players/:otroId`.
- **Then** el backend rechaza ambas solicitudes con `403 Forbidden` sin emitir URLs prefirmadas ni modificar registros ajenos.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**:
  - `sql/create.sql`, `sql/alter.sql`, `sql/insert-rbac.sql` + script aditivo idempotente (ej. `sql/apply-player-portal-update.sql`): columnas de baja lógica (`isActive` / `deletedAt`) en `Player` y/o `Profile`, e inserción de nuevos permisos RBAC para `PLAYER`.
  - Mantener `0` cambios destructivos sobre tablas financieras/torneos.
- **Backend (`api-tamanaco/`)**:
  - `auth/`: endpoints `PATCH /auth/me/email` y `PATCH /auth/me/password`, validación de estado activo en `login()` / `JwtStrategy` / `getMe()`.
  - `players/`: endpoints `GET/PATCH/DELETE /players/me` (autoservicio + baja lógica transaccional) y `GET /players/directory` + `GET /players/directory/:id` (proyección pública sanitizada), filtro de jugadores activos.
  - `payments/`: restringir `GET /finances/my-account/statement/export` a `payments:read` (bloquear `PLAYER`).
  - `tournaments/`: endpoints de portal `GET /tournaments/portal/explore`, `GET /tournaments/portal/:tourKey` (detalle sanitizado + inscritos sin morosidad + partidos propios si aplica), y restringir endpoints PDF de `/my-tournaments/.../export` para `PLAYER`.
  - `storage/`: acotar `purpose` permitido a `'player-photo'` cuando el usuario solo posee permiso de autoservicio.
- **Frontend (`front-tamanaco/`)**:
  - Nuevos componentes `PlayerLayout` y `PlayerSidebar` en `src/app/shared/ui/` (siguiendo el diseño y responsive de `BackofficeLayout`/`BackofficeSidebar`).
  - Nueva feature `src/app/features/player-portal/` con páginas: `portal-profile`, `portal-directory`, `portal-player-detail`, `portal-account`, `portal-my-tournaments`, `portal-explore-tournaments`, `portal-tournament-detail`.
  - Actualización de `app.routes.ts` (`/portal/**` + redirect `/my-profile`), `robots.txt` y `login` redirect para `PLAYER`.
  - Reutilización de `BracketTreeSvg`, `GlobalStandingsTable`, `ParticipantStatsModal`, `ImageUploadField`, `AppIcon` y utilidades `.ui-*` de `src/styles.css`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
Decisiones cerradas con el Product Owner:
- [x] Separación del épico en **`SPEC-039`** (Portal del Jugador — Core) y **`SPEC-040`** (Autorregistro, doble confirmación y disputas).
- [x] Borrado del perfil propio mediante **baja lógica** (preserva historial financiero y deportivo, revoca acceso y oculta del directorio).
- [x] Campos editables: datos personales, contacto, ubicación, fotos y clubes (**categorías y ranking solo lectura**).
- [x] Ficha pública del directorio: nombre, foto(s), sexo, clubes, categorías/ranking, estadísticas, **documento de identidad** y **edad calculada** (sin correo, teléfono, cuentas RBAC ni finanzas).
- [x] Exportación PDF **deshabilitada** para `PLAYER` tanto en **Estado de Cuenta** como en **Torneos** en esta iteración.
- [x] Barra inferior móvil de 4 iconos: **Mis Torneos**, **Explorar Torneos**, **Directorio de Jugadores** y **Mi Estado de Cuenta** (Mi Perfil en drawer/sidebar).
- [x] Sincronizado con Notion (https://app.notion.com/p/44639948fd4481d9b16ff578df2224e1?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)** — aprobado el 2026-12-29 para iniciar Equipo 2 (`team-2-design`).
