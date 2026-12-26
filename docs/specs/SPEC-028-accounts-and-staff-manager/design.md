# [DESIGN-028] Diseño Técnico — Gestor de Cuentas de Administradores, Staff y Activación de Jugadores (RBAC)

- **Spec asociado**: `docs/specs/SPEC-028-accounts-and-staff-manager/spec.md`
- **Estado**: `Listo para Despliegue` *(Verificación paralela y SQA en verde el 2026-12-26; pendiente Gate 3)*
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0001-rbac-jwt-architecture.md` *(sin nuevo ADR: extiende directamente la arquitectura RBAC + JWT re-hidratado desde BD)*

---

## 1. Arquitectura General y Flujo
El Gestor de Cuentas opera íntegramente sobre el módulo de autenticación existente (`api-tamanaco/src/auth/`) y una nueva feature modular en Angular 21 (`front-tamanaco/src/app/features/accounts/`), sin alterar el esquema de PostgreSQL ni crear nuevos permisos.

Principios de seguridad aplicados:
1. **Doble barrera RBAC (UI + API)**:
   - **Frontend**: `BackofficeSidebar` omite por completo el enlace `Cuentas` cuando `authService.hasPermission('accounts:read')` es `false`. Si un `STAFF` navega directamente a `/backoffice/accounts`, `permissionGuard` lo redirige fuera del módulo.
   - **Backend**: `JwtAuthGuard` y `PermissionsGuard` (registrados como `APP_GUARD`) exigen JWT válido (`401`) y `accounts:read` o `accounts:manage` (`403` para `STAFF` y `PLAYER`) en los 8 endpoints bajo `@Controller('accounts')`.
2. **Re-hidratación inmediata de permisos (`ADR-0001`)**: `JwtAuthGuard` consulta `AuthService.getActiveUserByProfileKey(payload.sub)` en cada petición. Por tanto, si un `ADMIN` elimina una cuenta o revoca un rol `ADMIN`, la invalidación es inmediata en el servidor sin esperar a que expire el JWT.
3. **Auto-modificación controlada (`≥ 2 ADMIN`)**: cuando el `ADMIN` autenticado se edita a sí mismo (correo o roles) o elimina su propia cuenta (siendo permitido porque `adminCount > 1`), el frontend exige confirmación reforzada y ejecuta `authService.refreshSession()` (redirigiendo si perdió `accounts:read`) o `authService.logout()` en auto-eliminación.

```mermaid
sequenceDiagram
    actor User as Usuario (ADMIN / STAFF / PLAYER)
    participant UI as Angular UI (BackofficeSidebar / ManageAccounts)
    participant Auth as AuthService (Front)
    participant Guard as JwtAuthGuard + PermissionsGuard
    participant Ctrl as AccountsController (/accounts/**)
    participant Svc as AccountsService
    participant DB as PostgreSQL (39 tablas)

    Note over User,UI: 1. Aislamiento estricto para STAFF / PLAYER
    User->>UI: Navega a /backoffice/accounts
    UI->>Auth: hasPermission('accounts:read') == false
    UI-->>User: Redirige a /backoffice/players (enlace oculto en Sidebar)
    User->>Ctrl: GET /accounts/profiles (JWT STAFF o PLAYER)
    Ctrl->>Guard: Valida @RequirePermissions('accounts:read')
    Guard-->>User: 403 Forbidden

    Note over User,DB: 2. Alta Admin/Staff o Activación de Jugador (ADMIN)
    User->>UI: Abre modal in-place (AccountActionModal)
    UI->>Ctrl: POST /accounts/profiles (JWT ADMIN)
    Ctrl->>Guard: JwtAuthGuard re-hidrata user + PermissionsGuard OK
    Guard->>Svc: createProfile(dto)
    Svc->>Svc: Rechaza 400 si !playerKey && roleNames incluye PLAYER
    Svc->>DB: QueryRunner TX (Email + Profile + ProfileRole)
    DB-->>Svc: Commit
    Svc-->>UI: 201 Created (AccountProfileDto sin hashPassword)

    Note over User,DB: 3. Edición de correo / reseteo clave / roles / eliminación
    User->>UI: Confirma acción (advertencia reforzada si es propia cuenta)
    UI->>Ctrl: PATCH /email | PATCH /password | PUT /roles | DELETE /:id
    Ctrl->>Svc: Valida anti-lockout (adminCount <= 1 -> 400) y unicidad
    Svc->>DB: QueryRunner TX (preserva Player / limpia Email huérfano)
    DB-->>Svc: Commit
    Svc-->>UI: 200 OK
    UI->>Auth: Si fue auto-edición -> refreshSession() (o logout() si auto-delete)
```

---

## 2. Diseño de Base de Datos (`sql/`)
- **Cambios en `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `sql/insert-*.sql`**: **Ninguno (0 cambios DDL ni de semillas)**.
  - Se mantienen **39 tablas, 56 FKs y 26 permisos RBAC** en `sql/insert-rbac.sql`.
  - Se reutilizan exclusivamente `accounts:read` y `accounts:manage` (asignados únicamente a `ADMIN`).
- **Impacto en entidades TypeORM**: **Ninguno** (`Profile`, `Email`, `Player`, `Role`, `Permission`, `RolePermission` y `ProfileRole` permanecen 1:1 con el DDL).
- **Restricciones y cascadas aprovechadas**:
  - `Profile_Email_UQ`: `UNIQUE (Email_EmailKey)` garantiza 1 correo de acceso exclusivo por `Profile`.
  - `Profile_Player_UQ`: `UNIQUE (Player_profileKey)` garantiza relación 1:1 nullable entre `Profile` y `Player`.
  - `Email_Address_UQ`: `UNIQUE (address)` respalda unicidad de correos (normalizados con `trim().toLowerCase()` en servicio).
  - `ProfileRole_Profile_FK`: `ON DELETE CASCADE` elimina las asignaciones de roles al borrar `Profile`.
  - **Regla de preservación vs limpieza al eliminar `Profile`**:
    - Si `profile.player_profileKey !== null`: se eliminan `ProfileRole` y `Profile`; el `Player`, sus `Email`, `Account`, `Charge`, `Payment` y `Participation` permanecen intactos.
    - Si `profile.player_profileKey === null` y el `Email` vinculado tiene `Player_profileKey === null`: se elimina también ese `Email` huérfano dentro de la misma transacción para liberar la dirección de correo.

---

## 3. Contratos de API Backend (`api-tamanaco/src/auth/`)

Todos los endpoints viven en `@Controller('accounts')`, usan `ParseIntPipe` en `:profileKey`, `ValidationPipe(whitelist: true, forbidNonWhitelisted: true, transform: true)` y los guards globales `JwtAuthGuard` + `PermissionsGuard`.

### 3.1 Tabla de Endpoints
| Método | Ruta | Permiso | Estado | Request DTO / Params | Response (`200`/`201`) | Códigos de Error |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/accounts/profiles` | `accounts:read` | Existente | — | `AccountProfileDto[]` | `401`, `403` |
| `GET` | `/accounts/roles` | `accounts:read` | Existente | — | `RoleWithPermissionsDto[]` | `401`, `403` |
| `GET` | `/accounts/unlinked-players` | `accounts:read` | **Nuevo** | — | `UnlinkedPlayerDto[]` | `401`, `403` |
| `POST` | `/accounts/profiles` | `accounts:manage` | Endurecido | `CreateProfileDto` | `AccountProfileDto` (`201`) | `400`, `401`, `403`, `404`, `409` |
| `PUT` | `/accounts/profiles/:profileKey/roles` | `accounts:manage` | Endurecido | `ParseIntPipe` + `UpdateProfileRolesDto` | `AccountProfileDto` (`200`) | `400`, `401`, `403`, `404` |
| `PATCH` | `/accounts/profiles/:profileKey/email` | `accounts:manage` | **Nuevo** | `ParseIntPipe` + `UpdateProfileEmailDto` | `AccountProfileDto` (`200`) | `400`, `401`, `403`, `404`, `409` |
| `PATCH` | `/accounts/profiles/:profileKey/password` | `accounts:manage` | **Nuevo** | `ParseIntPipe` + `ResetProfilePasswordDto` | `ResetPasswordResponseDto` (`200`) | `400`, `401`, `403`, `404` |
| `DELETE` | `/accounts/profiles/:profileKey` | `accounts:manage` | **Nuevo** | `ParseIntPipe` | `DeleteAccountResponseDto` (`200`) | `400`, `401`, `403`, `404` |

### 3.2 Nuevas Interfaces (`api-tamanaco/src/auth/interfaces/auth.interfaces.ts`)
```ts
export interface UnlinkedPlayerEmailDto {
  emailKey: number;
  address: string;
}

export interface UnlinkedPlayerIdentityDocDto {
  type: string;
  docNumber: string;
}

export interface UnlinkedPlayerDto {
  playerKey: number;
  firstName: string;
  firstLastname: string;
  fullName: string;
  identityDocument: UnlinkedPlayerIdentityDocDto | null;
  emails: UnlinkedPlayerEmailDto[];
}

export interface ResetPasswordResponseDto {
  message: string;
  profileKey: number;
}

export interface DeleteAccountResponseDto {
  message: string;
  profileKey: number;
  preservedPlayerKey: number | null;
}
```

### 3.3 Nuevos DTOs (`class-validator` en `api-tamanaco/src/auth/dto/`)
- **`update-profile-email.dto.ts`**:
  ```ts
  export class UpdateProfileEmailDto {
    @IsEmail()
    @MaxLength(255)
    email!: string;
  }
  ```
- **`reset-profile-password.dto.ts`**:
  ```ts
  export class ResetProfilePasswordDto {
    @IsString()
    @MinLength(8)
    @MaxLength(72)
    password!: string;
  }
  ```
- **`CreateProfileDto`** y **`UpdateProfileRolesDto`**: se reutilizan sin cambios estructurales (ya tienen `class-validator` y `MinLength(8)/MaxLength(72)` en `password`).

### 3.4 Cambios en `AuthRepository` (`api-tamanaco/src/auth/repositories/auth.repository.ts`)
Inyectar `@InjectRepository(Player) private readonly playerRepository: Repository<Player>` (`Player` ya está registrado en `TypeOrmModule.forFeature([Player])` dentro de `AuthModule`) y añadir:
- `findUnlinkedPlayers(): Promise<Player[]>`:
  ```ts
  return this.playerRepository
    .createQueryBuilder('player')
    .leftJoin('player.profile', 'profile')
    .leftJoinAndSelect('player.emails', 'email')
    .leftJoinAndSelect('player.identityDocument', 'identityDocument')
    .where('profile.profileKey IS NULL')
    .orderBy('player.firstLastname', 'ASC')
    .addOrderBy('player.firstName', 'ASC')
    .getMany();
  ```

### 3.5 Reglas de Negocio y Transacciones en `AccountsService`
1. **`listUnlinkedPlayers()`**: mapea cada `Player` sin `Profile` a `UnlinkedPlayerDto` (`fullName = "${firstName} ${firstLastname}".trim()`, `emails` ordenados por `emailKey ASC`, `identityDocument` nullable).
2. **`createProfile(dto)` (endurecimiento)**:
   - Si `!isPlayerAccount && requestedRoleNames.includes('PLAYER')` → lanzar `BadRequestException('El rol PLAYER solo puede asignarse a cuentas vinculadas a un jugador.')`.
   - Mantener intacta la lógica transaccional existente para Admin/Staff sin `playerKey` y activación 1:1 de `Player`.
3. **`updateProfileRoles(profileKey, dto)` (endurecimiento)**:
   - Si `existingProfile.player_profileKey == null && requestedRoleNames.includes('PLAYER')` → lanzar `BadRequestException('El rol PLAYER solo puede asignarse a cuentas vinculadas a un jugador.')`.
   - Mantener el pre-check `if (removingAdmin) { const adminCount = await this.authRepository.countProfilesWithRole('ADMIN'); if (adminCount <= 1) throw new BadRequestException(...); }` **antes** de `createQueryRunner()` para preservar compatibilidad con `accounts.service.spec.ts` y evitar abrir transacciones innecesarias.
4. **`updateProfileEmail(profileKey, dto)` (transacción `QueryRunner`)**:
   - Normalizar `normalizedEmail = dto.email.trim().toLowerCase()`.
   - Buscar `existingProfile` con `authRepository.findProfileById(profileKey)`; si no existe → `NotFoundException`.
   - Si `existingProfile.email?.address.trim().toLowerCase() === normalizedEmail` → devolver `this.toAccountProfile(existingProfile)` (no-op idempotente).
   - Abrir transacción `QueryRunner`:
     - Buscar `conflictEmail` por `LOWER(TRIM(email.address)) = :address` (cargando `profiles`).
     - Si `conflictEmail` existe y `conflictEmail.emailKey !== existingProfile.email_emailKey`:
       - Permitir **solo** si `existingProfile.player_profileKey !== null`, `conflictEmail.Player_profileKey === existingProfile.player_profileKey` y `(!conflictEmail.profiles || conflictEmail.profiles.length === 0)` → en ese caso re-apuntar `profile.email_emailKey = conflictEmail.emailKey`.
       - En cualquier otro caso → `ConflictException('El correo electrónico ya está registrado en otra cuenta o jugador.')`.
     - Si no existe `conflictEmail` → actualizar `email.address = normalizedEmail` sobre `existingProfile.email_emailKey`.
     - Confirmar commit y retornar `this.toAccountProfile(updatedProfile)` sin `hashPassword`.
5. **`resetProfilePassword(profileKey, dto)`**:
   - Verificar existencia con `findProfileById(profileKey)`; si no existe → `NotFoundException`.
   - Generar `hashPassword = await this.authService.hashPassword(dto.password)`.
   - Abrir transacción `QueryRunner` y ejecutar `profileRepo.update({ profileKey }, { hashPassword })`.
   - Confirmar commit y retornar `{ message: 'Contraseña actualizada correctamente.', profileKey }`.
6. **`deleteProfile(profileKey)`**:
   - Buscar `existingProfile` con `findProfileById(profileKey)`; si no existe → `NotFoundException`.
   - Determinar `hasAdminRole = (existingProfile.profileRoles ?? []).some((pr) => pr.role?.roleName === 'ADMIN')`.
   - Si `hasAdminRole`: pre-check `const adminCount = await this.authRepository.countProfilesWithRole('ADMIN'); if (adminCount <= 1) throw new BadRequestException('No se puede eliminar la cuenta del último administrador del sistema.')`.
   - Abrir transacción `QueryRunner`:
     - Eliminar `ProfileRole` por `{ profile_profileKey: profileKey }`.
     - Eliminar `Profile` por `{ profileKey }`.
     - Si `existingProfile.player_profileKey == null && existingProfile.email?.Player_profileKey == null`: eliminar también `Email` por `{ emailKey: existingProfile.email_emailKey }` para liberar la dirección de correo.
     - Si `existingProfile.player_profileKey != null`: **no** tocar `Player`, `Email`, `Account` ni ninguna tabla deportiva/financiera.
     - Confirmar commit y retornar `{ message: 'Cuenta eliminada correctamente.', profileKey, preservedPlayerKey: existingProfile.player_profileKey ?? null }`.

---

## 4. Diseño Frontend (`front-tamanaco/`)

### 4.1 Rutas y Guardias (`src/app/core/app.routes.ts`)
- Agregar dentro de `children` de `path: 'backoffice'`:
  ```ts
  {
    path: 'accounts',
    component: ManageAccounts,
    canActivate: [permissionGuard],
    data: { permissions: ['accounts:read'] },
  },
  ```
- **SSR / Prerender**: `backoffice/**` ya tiene `RenderMode.Client` en `src/app/core/app.routes.server.ts`. No requiere cambios adicionales.

### 4.2 `BackofficeSidebar` (`src/app/shared/ui/sidebars/backoffice-sidebar/backoffice-sidebar.html`)
- Agregar nuevo bloque **estrictamente condicional** tras `Finanzas`:
  ```html
  @if (authService.hasPermission('accounts:read')) {
      <li>
          <button #btnacc type="button" class="dropdown-btn" (click)="toggleSubMenu(sidebar, submenuacc, btnacc)" [class.active-btn]="rlacc.isActive">
              <!-- icono SVG manage_accounts -->
              <span>Cuentas</span>
              <svg ...></svg>
          </button>
          <ul #submenuacc class="sub-menu" routerLinkActive #rlacc="routerLinkActive">
              <div>
                  <li routerLinkActive="active" [routerLinkActiveOptions]="{exact: true}">
                      <a routerLink="/backoffice/accounts" title="Gestor de Cuentas">Gestor de cuentas</a>
                  </li>
              </div>
          </ul>
      </li>
  }
  ```
- Sin `accounts:read`, no se renderiza ningún nodo ni enlace en el DOM para `STAFF`.

### 4.3 `AuthService` (`src/app/features/auth/services/auth.service.ts`)
- Añadir método `refreshSession(): Observable<AuthUser | null>`:
  ```ts
  refreshSession(): Observable<AuthUser | null> {
    if (!this.getToken()) {
      return of(null);
    }
    return this.http.get<AuthUser>(`${environment.apiUrl}/auth/me`).pipe(
      tap((user) => this._currentUser.set(user)),
      catchError(() => {
        this.clearSession();
        return of(null);
      }),
    );
  }
  ```
- Uso tras mutaciones sobre `currentUser.profileKey`:
  - **Auto-edición de correo o roles**: llamar `refreshSession()`; si el usuario ya no tiene `accounts:read`, redirigir a `/backoffice/players` (o `/my-profile` si solo quedó con `PLAYER`, o `/auth/login` si no quedó con ninguno).
  - **Auto-eliminación**: llamar `authService.logout()`.

### 4.4 Modelos y Servicio
- **`src/app/shared/models/account.model.ts`**: interfaces `AccountProfile`, `RolePermissionSummary`, `RoleWithPermissions`, `UnlinkedPlayer`, `UnlinkedPlayerEmail`, `UnlinkedPlayerIdentityDoc`, `CreateProfilePayload`, `UpdateProfileRolesPayload`, `UpdateProfileEmailPayload`, `ResetProfilePasswordPayload`, `ResetPasswordResponse`, `DeleteAccountResponse`.
- **`src/app/features/accounts/services/accounts.service.ts`**: servicio `providedIn: 'root'` usando `inject(HttpClient)` y `${environment.apiUrl}/accounts` con los 8 métodos tipados (`getProfiles`, `getRoles`, `getUnlinkedPlayers`, `createProfile`, `updateProfileRoles`, `updateProfileEmail`, `resetProfilePassword`, `deleteProfile`).

### 4.5 Componentes Modulares (Presupuesto CSS `< 4 kB` warning / `< 8 kB` error)
Identidad visual consistente con `ManageFinances` (fondo gradiente `#ffffff → #f7f7ff`, bordes `#e2e8f0`, `--deep-color: #041162`, `--btn-color: #1c47c6`, marca **`Liga de Tenis Tamanaco`**):

1. **`ManageAccounts` (`src/app/features/accounts/pages/manage-accounts/manage-accounts.{ts,html,css}`)**:
   - Standalone, `inject()`, Signals (`profiles`, `roles`, `unlinkedPlayers`, `activeTab`, `searchQuery`, `roleFilter`, `typeFilter`, `showRolesMatrix`, `isLoading`, `errorMessage`, `successMessage`, `modalState`) y `computed()` (`filteredProfiles`, `filteredUnlinkedPlayers`, `adminCount`, `staffCount`, `linkedPlayersCount`, `isLastAdminProfile(p)`).
   - **Header**: título `Gestión de Cuentas y Accesos`, subtítulo `Administración de cuentas ADMIN, equipo STAFF y activación de jugadores de la Liga de Tenis Tamanaco`, botón **Matriz de roles** (desplegable) y botón primario **+ Nueva cuenta** (visible si `accounts:manage`).
   - **KPIs (5 tarjetas)**: Total cuentas, Administradores, Equipo Staff, Jugadores con acceso, Jugadores sin acceso.
   - **Panel desplegable de Roles y Permisos**: muestra `ADMIN` (26), `STAFF` (15) y `PLAYER` (3) con sus permisos agrupados por módulo.
   - **Barra de 2 pestañas**:
     - **Cuentas activas** (contador): búsqueda por nombre/correo, filtros tipo (`Todos` / `Admin y Staff` / `Jugadores`) y rol (`Todos` / `ADMIN` / `STAFF` / `PLAYER`). Tabla con columna Usuario (`displayName` + badge **`(Tú)`** si `profileKey === currentUser.profileKey` + email + `playerKey` si aplica), Tipo (`Admin/Staff` o `Jugador`), Roles (chips de color), Fecha de creación y Acciones (botones compactos: **Roles**, **Correo**, **Clave**, **Eliminar**). El botón **Eliminar** se deshabilita con tooltip explicativo cuando la cuenta es el último `ADMIN`.
     - **Jugadores sin acceso** (contador): búsqueda por nombre/correo/cédula. Tabla con Nombre, Cédula, Correo(s) y botón **Activar cuenta**.
   - **Estados**: `loading`, `error` (banner con Reintentar), `success` (banner temporal/descartable) y `empty` (mensaje claro cuando la búsqueda/filtro o lista no devuelve resultados).

2. **`AccountActionModal` (`src/app/features/accounts/components/account-action-modal/account-action-modal.{ts,html,css}`)**:
   - Modal in-place accesible (`role="dialog"`, `aria-modal="true"`) con `ReactiveFormsModule` tipado y cierre por botón/backdrop/Escape.
   - Soporta 6 modos discriminados (`'create-staff' | 'activate-player' | 'edit-roles' | 'edit-email' | 'reset-password' | 'delete-account'`):
     - **`create-staff`**: `email` (`Validators.required`, `Validators.email`, `maxLength(255)`), `password` (`8..72`), `confirmPassword` (validador de coincidencia) y checkboxes de rol (`ADMIN`, `STAFF` — excluye `PLAYER` en UI y en API; exige ≥ 1 rol).
     - **`activate-player`**: resumen del jugador seleccionado, selector/campo `email` (precarga el correo único si existe, o permite elegir/ingresar uno si tiene `0` o `> 1` correos), `password` + `confirmPassword`, y checkboxes de rol (`PLAYER` marcado por defecto; opcional combinar con `STAFF`/`ADMIN`).
     - **`edit-roles`**: checkboxes según tipo de cuenta (`ADMIN`/`STAFF` si `playerKey === null`; `PLAYER`/`STAFF`/`ADMIN` si `playerKey !== null`). Si es el último `ADMIN`, bloquea desmarcar `ADMIN` y muestra aviso inline. Si el usuario edita su propia cuenta y se quita `ADMIN` (habiendo ≥ 2 `ADMIN`), muestra banner amarillo de advertencia reforzada antes de confirmar.
     - **`edit-email`**: campo `email` precargado (`Validators.required`, `Validators.email`, `maxLength(255)`), aviso si edita su propia cuenta.
     - **`reset-password`**: `password` (`8..72`) + `confirmPassword` con botón mostrar/ocultar.
     - **`delete-account`**: confirmación explícita de borrado; explica si se liberará el `Email` huérfano (Admin/Staff) o si se preservarán intactos los datos del `Player` (Jugador). Si es la propia cuenta del `ADMIN` (y existen ≥ 2 `ADMIN`), exige marcar una casilla de confirmación reforzada (*"Entiendo que cerraré mi sesión inmediatamente"*).
   - Emite `saved` (con el tipo de acción, perfil afectado y si fue auto-modificación) y `closed`. Mantiene manejo de errores HTTP (`400`/`404`/`409`) dentro del propio modal sin perder los datos escritos.

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)

| Escenario (`spec.md`) | Tipo de Prueba | Archivo / Comando | Validación Esperada |
| :--- | :--- | :--- | :--- |
| **Estáticas globales** | Schema Sync + Builds + Seguridad | `verify-schema-sync.js`, `nest build`, `tsc --noEmit`, `ng build --configuration production` | 39/39 tablas, 56/56 FKs, 0 errores TS/build, CSS `< 8 kB` (`< 4 kB` ideal) |
| **E1: Aislamiento RBAC `STAFF`/`PLAYER` y sin token** | Integración HTTP + Vitest | `api-tamanaco/src/auth/accounts-rbac.integration.spec.ts` + `backoffice-sidebar.spec.ts` + `manage-accounts.spec.ts` | `401` sin token y `403` para `STAFF`/`PLAYER` en los **8** endpoints `/accounts/**`; enlace `Cuentas` oculto para `STAFF` y visible para `ADMIN` |
| **E2: Listado, KPIs y filtros** | Unit Jest + Vitest | `accounts.service.spec.ts` (back y front) + `manage-accounts.spec.ts` | KPIs exactos, filtros por rol/tipo/texto combinados, badge `(Tú)` y 0 exposición de `hashPassword` |
| **E3: Alta `ADMIN`/`STAFF` + rechazo `PLAYER` sin `playerKey` + `409`** | Unit Jest + E2E | `accounts.service.spec.ts` + `test/auth-rbac.e2e-spec.ts` | `201 Created`, `409 Conflict` en duplicado y `400 Bad Request` si `roleNames` incluye `PLAYER` sin `playerKey` |
| **E4: Activación de jugador existente** | Unit Jest + E2E + Vitest | `accounts.service.spec.ts` + `test/auth-rbac.e2e-spec.ts` + `manage-accounts.spec.ts` | `GET /accounts/unlinked-players` devuelve jugador sin cuenta; `POST /accounts/profiles` retorna `201`; duplicado retorna `409` |
| **E5: Cambio de roles y anti-lockout** | Unit Jest + E2E + Vitest | `accounts.service.spec.ts` + `test/auth-rbac.e2e-spec.ts` + `manage-accounts.spec.ts` | `400` último `ADMIN`; `400` rol `PLAYER` sin `playerKey`; `200` con ≥ 2 `ADMIN` y `refreshSession()` en auto-edición |
| **E6: Edición de correo** | Unit Jest + E2E | `accounts.service.spec.ts` + `test/auth-rbac.e2e-spec.ts` | `200 OK` (normalizado minúsculas), no-op mismo correo, `409 Conflict` duplicado, `404` inexistente |
| **E7: Reseteo de contraseña** | Unit Jest + E2E | `accounts.service.spec.ts` + `test/auth-rbac.e2e-spec.ts` | `200 OK` sin `hashPassword`; login exitoso con nueva clave y `401` con la anterior |
| **E8: Eliminación segura** | Unit Jest + E2E | `accounts.service.spec.ts` + `test/auth-rbac.e2e-spec.ts` | `400` último `ADMIN`; `STAFF` borra `Profile` + `Email` huérfano; `PLAYER` borra solo `Profile`/`ProfileRole` y preserva al `Player` (vuelve a `unlinked-players`) |

---

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md`, `ADR-0001` y reglas de cada capa (`AGENTS.md`).
- [x] Contratos BD ↔ TypeORM ↔ API ↔ Angular consistentes (0 cambios DDL).
- [x] División modular frontend (`ManageAccounts` + `AccountActionModal`) garantizando presupuestos CSS `< 8 kB` e identidad `Liga de Tenis Tamanaco`.
- [x] **Aprobado por el usuario (Gate 2)** (2026-12-26).
