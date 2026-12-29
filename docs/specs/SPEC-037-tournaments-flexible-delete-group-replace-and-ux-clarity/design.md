# [DESIGN-037] Diseño Técnico — Eliminación Libre de Torneos y Fases, Reemplazo Flexible en Grupos y UX Autoexplicativa

- **Spec asociado**: `docs/specs/SPEC-037-tournaments-flexible-delete-group-replace-and-ux-clarity/spec.md`
- **Estado**: `Aprobado (Gate 2 aprobado el 2026-12-29)`
- **Fecha**: 2026-12-29
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0002-payments-ledger-allocations-and-delinquency.md`, `docs/adr/0003-tournaments-dag-engine-and-bracket-architecture.md`, `docs/adr/0007-frontend-design-system-and-inline-lucide-icons.md`, `docs/adr/0008-object-storage-port-and-transactional-media-lifecycle.md` *(no se requiere un nuevo ADR)*
- **Rama objetivo (post Gate 2)**: `feature/SPEC-037-tournaments-flexible-delete-group-replace-and-ux-clarity` *(desde `dev` `68fd84e`)*

---

## 1. Arquitectura General y Flujo

`SPEC-037` resuelve los 4 requerimientos aprobados en Gate 1 reutilizando el 100% del esquema PostgreSQL existente (**0 cambios DDL**, **0 nuevos permisos RBAC**):

1. **Eliminación libre de torneos con decisión financiera del administrador**:
   - Nuevo endpoint de pre-chequeo `GET /tournaments/:id/delete-impact` (`tournaments:delete`) que informa al modal cuántos sub-elementos serán eliminados (`fases`, `partidos`, `partidos jugados`, `inscripciones`, `cargos`, `pagos aplicados`).
   - `DELETE /tournaments/:id?paymentHandling=KEEP_CREDIT|REVERSE_APPLIED_PAYMENTS` elimina cualquier torneo en cualquier estado, bloqueando `Account`s ordenadas (`accountKey ASC`), aplicando la opción elegida por el administrador, recalculando saldos y morosidad con `FinancesLedgerService.recalculateAccountAndPlayerStatus()`, y limpiando imágenes NOS solo post-commit.
2. **Eliminación libre de fases (incluso con partidos jugados)**:
   - `DELETE /tournaments/:tourKey/stages/:stageKey` quita el bloqueo `409`, borra la fase en transacción (cascada hacia sub-grupos, enlaces DAG, participaciones de fase, partidos, sets y estados; `ON DELETE SET NULL` hacia punteros de otras fases) y devuelve el resumen de impacto.
3. **Reemplazo / intercambio flexible por jugador en Fase de Grupos**:
   - Nuevo endpoint `POST /tournaments/:tourKey/stages/:stageKey/replace-participant` y relajación de `/swap`: evalúan partidos terminales **exclusivamente** para el/los participante(s) involucrado(s). Con `affectedMatchesCount === 0` procede de inmediato aunque otros jugadores del grupo hayan jugado; con `>= 1` exige `confirmResetPlayedMatches: true` (si falta, responde `409 RESET_CONFIRMATION_REQUIRED`) y reinicia atómicamente esos partidos (`Set` borrados, `PENDING`, arco XOR `Player`/`Double`).
4. **UX intuitiva y autoexplicativa**:
   - Lenguaje humano sin jerga técnica en `StagePipelineMap`, `StageWizardModal`, `GroupsBoard` y nuevos modales (`DeleteTournamentModal`, `ReplaceParticipantModal`), con tooltips, subtítulos por modo de control y explicación clara de **Cabeza de serie (posición inicial)**.

### Flujo 1 — Eliminación Libre de Torneo con Elección Financiera (`KEEP_CREDIT` vs `REVERSE_APPLIED_PAYMENTS`)

```mermaid
sequenceDiagram
    participant A as "ADMIN / STAFF"
    participant M as "DeleteTournamentModal"
    participant API as "TournamentsController / Service"
    participant L as "FinancesLedgerService"
    participant S as "StorageService (NOS)"
    participant DB as "PostgreSQL"

    A->>M: Click "Eliminar torneo"
    M->>API: GET /tournaments/:id/delete-impact
    API->>DB: Cuenta fases, partidos, inscripciones, cargos y pagos aplicados
    DB-->>API: Resumen de impacto
    API-->>M: 200 TournamentDeleteImpactDto
    alt appliedPaymentsCount > 0
        A->>M: Elige KEEP_CREDIT o REVERSE_APPLIED_PAYMENTS
    end
    A->>M: Confirma eliminación irreversible
    M->>API: DELETE /tournaments/:id?paymentHandling=...
    API->>DB: BEGIN + Lock Accounts ASC + leer llaves NOS
    opt REVERSE_APPLIED_PAYMENTS
        API->>DB: Elimina pagos exclusivos o descuenta monto aplicado en pagos compartidos
    end
    API->>S: markPendingDeleteWithRunner(logo, banner, sponsor)
    API->>DB: DELETE Tournament (ON DELETE CASCADE)
    loop Cada cuenta afectada
        API->>L: recalculateAccountAndPlayerStatus(manager, accountKey)
    end
    API->>DB: COMMIT
    API->>S: deleteObjectsBestEffort(keys)
    API-->>M: 200 DeleteTournamentResponseDto
```

### Flujo 2 — Reemplazo / Intercambio Flexible por Jugador en Fase de Grupos

```mermaid
sequenceDiagram
    participant A as "ADMIN / STAFF"
    participant RM as "ReplaceParticipantModal"
    participant API as "StagesController / StageEngineService"
    participant DB as "PostgreSQL"

    A->>RM: Click "Reemplazar / Cambiar" en fila del grupo
    RM->>RM: Calcula partidos jugados afectados desde graph()
    A->>RM: Elige candidato (otro inscrito o intercambio con otro grupo)
    alt affectedPlayedMatches > 0
        RM-->>A: Muestra advertencia exacta + checkbox de confirmación
        A->>RM: Marca confirmación y pulsa Confirmar
    end
    RM->>API: POST /stages/:stageKey/replace-participant (o /swap)
    API->>DB: BEGIN + busca partidos terminales SOLO del/los saliente(s)
    alt playedMatches > 0 y !confirmResetPlayedMatches
        API-->>RM: 409 Conflict (RESET_CONFIRMATION_REQUIRED)
    else Procede
        opt playedMatches > 0
            API->>DB: DELETE Set, limpia winner/WO/RET, inserta RecordStatusMatch PENDING
        end
        API->>DB: Actualiza PlayerMatch (XOR Player/Double) y StageParticipation
        API->>DB: COMMIT
        API-->>RM: 200 { updatedMatches, resetMatchesCount }
        RM-->>A: Toast success + recarga tablas, matriz cruzada y Tabla General
    end
```

---

## 2. Diseño de Base de Datos (`sql/`)

- **Cambios en `sql/create.sql`**: **ninguno**.
- **Cambios en `sql/alter.sql`**: **ninguno**.
- **Cambios en `sql/drop.sql` / `sql/insert-*.sql`**: **ninguno**.
- **Totales vigentes**: **40 tablas, 57 FKs y 28 permisos RBAC**.
- **Impacto en `TournamentsModule` (solo registro ORM existente)**: añadir `Payment` (entidad ya existente de `payments/entities/payment.entity.ts`) a `TypeOrmModule.forFeature([...])` si fuera necesario para repositorios; en `QueryRunner.manager` ya es accesible.

### Mapa de cascadas existente en `sql/alter.sql` (verificado, 0 huérfanos)

| Operación | Tablas con `ON DELETE CASCADE` | Columnas con `ON DELETE SET NULL` |
| :--- | :--- | :--- |
| `DELETE Tournament` | `TournamentStage` → `SubStages`, `TournamentStageLink` (`source`/`target`), `StageParticipation`, `Match` → `Set`, `PlayerMatch`, `RecordStatusMatch`, `PitchMatch`; `Participation` → `Charge` → `PaymentAllocation`, `Stats` | `Match.nextWinnerMatchKey`, `Match.nextLoserMatchKey`, `Match.winnerParticipationKey` |
| `DELETE TournamentStage` | `SubStages` (recursivo), `TournamentStageLink` (`source`/`target`), `StageParticipation`, `Match` → `Set`, `PlayerMatch`, `RecordStatusMatch`, `PitchMatch` | `Match.nextWinnerMatchKey`, `Match.nextLoserMatchKey` |

---

## 3. Contratos de API Backend (`api-tamanaco/`)

### Endpoints

| Método | Ruta | Auth / Permiso | Request / Query DTO | Response | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **GET** *(nuevo)* | `/tournaments/:id/delete-impact` | `tournaments:delete` | — | `TournamentDeleteImpactDto` | `200`, `400`, `401`, `403`, `404` |
| **DELETE** *(actualizado)* | `/tournaments/:id` | `tournaments:delete` | `DeleteTournamentQueryDto` (`paymentHandling?`) | `DeleteTournamentResponseDto` | `200`, `400`, `401`, `403`, `404` |
| **DELETE** *(actualizado)* | `/tournaments/:tourKey/stages/:stageKey` | `tournaments:delete` | — | `DeleteStageResponseDto` | `200`, `400`, `401`, `403`, `404` |
| **POST** *(nuevo)* | `/tournaments/:tourKey/stages/:stageKey/replace-participant` | `tournaments:update` | `ReplaceGroupParticipantDto` | `ReplaceParticipantResponseDto` | `201`, `400`, `401`, `403`, `404`, `409` |
| **POST** *(actualizado)* | `/tournaments/:tourKey/stages/:stageKey/swap` | `tournaments:update` | `SwapParticipantsDto` | `{ updatedStages, updatedMatches, resetMatchesCount }` | `201`, `400`, `401`, `403`, `404`, `409` |

*(Nota: `GET /tournaments/:id/delete-impact` con `:id/delete-impact` no colisiona con `GET /tournaments/my-tournaments` ni `GET /tournaments/:id`.)*

### DTOs (`class-validator` / `forbidNonWhitelisted: true`)

```ts
// api-tamanaco/src/tournaments/dto/delete-tournament-query.dto.ts
export type TournamentPaymentHandling = 'KEEP_CREDIT' | 'REVERSE_APPLIED_PAYMENTS';

export class DeleteTournamentQueryDto {
  @IsOptional()
  @IsIn(['KEEP_CREDIT', 'REVERSE_APPLIED_PAYMENTS'])
  paymentHandling?: TournamentPaymentHandling;
}
```

```ts
// api-tamanaco/src/tournaments/dto/stage.dto.ts
export class SwapParticipantsDto {
  // ...campos existentes (sourceStageKey, sourceParticipationKey, targetStageKey, targetParticipationKey)
  @IsOptional()
  @IsBoolean()
  confirmResetPlayedMatches?: boolean;
}

export class ReplaceGroupParticipantDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  groupStageKey!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  outgoingParticipationKey!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  incomingParticipationKey!: number;

  @IsOptional()
  @IsBoolean()
  confirmResetPlayedMatches?: boolean;
}
```

### Interfaces de respuesta (`tournament.interfaces.ts`)

- `TournamentDeleteImpactDto`: `{ tourKey, tourName, status, stagesCount, matchesCount, playedMatchesCount, participationsCount, chargesCount, appliedPaymentsCount, appliedPaymentsTotalUsd, exclusivePaymentsCount, sharedPaymentsCount }`.
- `DeleteTournamentResponseDto`: `{ message, deletedTourKey, paymentHandling, recalculatedAccountsCount, deletedPaymentsCount, adjustedPaymentsCount }`.
- `DeleteStageResponseDto`: `{ message, deletedStageKey, deletedSubStagesCount, deletedMatchesCount, deletedLinksCount }`.
- `ReplaceParticipantResponseDto`: `{ groupStageKey, outgoingParticipationKey, incomingParticipationKey, updatedMatches, resetMatchesCount }`.

### Algoritmos transaccionales críticos

1. **`TournamentsService.remove(tourKey, paymentHandling = 'KEEP_CREDIT')`**:
   - Inyectar `@Optional() private readonly financesLedgerService?: FinancesLedgerService` (ya exportado por `PaymentsModule`, importado en `TournamentsModule`).
   - Dentro de `QueryRunner`:
     1. Validar `Tournament` existente (`404`).
     2. Obtener todos los `Charge` donde `participation.tournament_tourKey === tourKey`, con sus `PaymentAllocation`s.
     3. Extraer `affectedAccountKeys` únicos y ordenarlos `ASC`; bloquearlos con `financesLedgerService.lockAccount(manager, key)` (prevención de deadlocks, `ADR-0002`).
     4. Si `paymentHandling === 'REVERSE_APPLIED_PAYMENTS'`:
        - Agrupar por `paymentKey` los centavos aplicados a este torneo (`appliedToTourCents`).
        - Cargar cada `Payment` con **todas** sus `paymentAllocations`.
        - Calcular `otherAllocsCents` (imputaciones a cargos de otros torneos/productos).
        - Si `otherAllocsCents === 0 && appliedToTourCents >= toCents(payment.paymentAmount)`: eliminar el `Payment` (`deletedPaymentsCount += 1`).
        - En caso contrario (pago compartido o con excedente): restar `appliedToTourCents` de `paymentAmount`:
          - Si `payment.badge === 'USD'`: `nextOriginalCents = Math.max(0, toCents(payment.originalAmount) - appliedToTourCents)`.
          - Si `payment.badge === 'VES'` o `'EUR'`: escalar proporcionalmente `Math.round(toCents(payment.originalAmount) * (nextPaymentCents / prevPaymentCents))` para mantener consistencia con `SPEC-026`.
          - Guardar `Payment` (`adjustedPaymentsCount += 1`).
     5. Marcar llaves gestionadas NOS (`logo`, `banner`, `sponsorImage`) como `PENDING_DELETE` con `storageService.markPendingDeleteWithRunner()`.
     6. `DELETE Tournament` (`ON DELETE CASCADE` limpia fases, partidos, sets, inscripciones, cargos y allocations restantes).
     7. Si `this.financesLedgerService`, ejecutar `recalculateAccountAndPlayerStatus(manager, accountKey)` para cada cuenta afectada.
     8. `COMMIT`; luego `deleteObjectsBestEffort(keysToDeletePostCommit)`.
   - Usar guarda `if (queryRunner.isTransactionActive) await queryRunner.rollbackTransaction()` en el `catch`.

2. **`StagesService.deleteStage(tourKey, stageKey)`**:
   - Dentro de `QueryRunner`: localizar fase + `SubStages` (`404` si no existe), contar `deletedSubStagesCount`, `deletedMatchesCount` y `deletedLinksCount` (enlaces donde `sourceStageKey` o `targetStageKey` ∈ `ids`), ejecutar `DELETE TournamentStage` y confirmar transacción. Sin bloqueo por partidos jugados.

3. **`StageEngineService.replaceParticipant()` y `swapParticipants()` actualizado**:
   - Helpers reutilizables:
     - `isSameEntity(pm, par)`: compara `player_profileKey` o `double_doubleKey` según modalidad.
     - `findAffectedPlayedMatches(matches, targets)`: filtra únicamente partidos donde participa al menos uno de los involucrados **y** cuyo último estado sea terminal distinto de `'BYE'` (`COMPLETED`, `WALKOVER`, `RETIRED`).
     - `resetPlayedMatchesInTx(manager, matches)`: borra filas `Set` (`In(matchIds)`), limpia `winnerParticipationKey = null`, `isWalkover = false`, `isRetired = false` con `manager.update()` escalar, e inserta nuevo `RecordStatusMatch` con estado `PENDING` (`dateRecordStatusMatch: new Date()`).
   - Validaciones de `replaceParticipant`:
     - `outgoingParticipationKey !== incomingParticipationKey` (`400`).
     - `groupStage` pertenece a `tourKey` (`404`); `outgoing` y `incoming` pertenecen a `tourKey` (`404`).
     - `outgoing` está en `groupStageKey` (`400`); `incoming` **no** está ya en `groupStageKey` (`409` sugeriendo usar intercambio).
     - Si `affectedPlayed.length > 0 && !dto.confirmResetPlayedMatches`: lanzar `new ConflictException({ code: 'RESET_CONFIRMATION_REQUIRED', affectedMatchesCount: affectedPlayed.length, message: ... })`.
     - Con confirmación: reiniciar `affectedPlayed`, actualizar `StageParticipation.Participation_parKey` (limpiando `manualTiebreakRank = null`), reemplazar slot en `PlayerMatch` manteniendo estrictamente XOR (`player_profileKey = incoming.player_profileKey`, `double_doubleKey = incoming.double_doubleKey`) y actualizar `winnerParticipationKey` si había un `BYE`.
   - `swapParticipants`: exactamente la misma lógica por participante (evalúa solo partidos donde participan `srcPar` en `srcStage` o `dstPar` en `dstStage`, nunca toda la fase!).

---

## 4. Diseño Frontend (`front-tamanaco/`)

### Rutas y RenderMode
- **0 rutas nuevas**: todo dentro de `/backoffice/tournaments` y `/backoffice/tournaments/:id` (`RenderMode.Client`).

### Modelos y Servicio
- **`tournament.model.ts`**: añadir `TournamentPaymentHandling`, `TournamentDeleteImpact`, `DeleteTournamentResponse`, `DeleteStageResponse`, `ReplaceParticipantResponse`.
- **`tournaments.service.ts`**:
  - `getDeleteImpact(tourKey): Observable<TournamentDeleteImpact>`
  - `remove(tourKey, paymentHandling?: TournamentPaymentHandling): Observable<DeleteTournamentResponse>` (envía `?paymentHandling=...` en `HttpParams`)
  - `deleteStage(tourKey, stageKey): Observable<DeleteStageResponse>`
  - `replaceParticipant(tourKey, stageKey, payload): Observable<ReplaceParticipantResponse>`
  - `swapParticipants(tourKey, stageKey, payload)`: añade `confirmResetPlayedMatches?: boolean`.

### Nuevos componentes (presupuesto CSS estricto `< 4.00 kB`)

1. **`DeleteTournamentModal`** (`front-tamanaco/src/app/features/tournaments/components/delete-tournament-modal/`, CSS objetivo `< 2.2 kB`):
   - Inputs: `open`, `tourKey`, `tourName`. Outputs: `closed`, `deleted`.
   - Al abrirse llama `getDeleteImpact(tourKey)`; muestra `<app-skeleton variant="form">` mientras carga y resumen claro en lenguaje humano (`fases`, `partidos totales`, `partidos finalizados`, `inscripciones`, `cargos`).
   - Si `appliedPaymentsCount > 0`, muestra selector radio obligatorio (default **`KEEP_CREDIT`**):
     - **Conservar pagos como saldo a favor** (*Recomendado: el dinero pagado queda disponible en la cuenta del jugador para futuros cargos*).
     - **Eliminar / descontar pagos aplicados a este torneo** (*Revierte los pagos exclusivos de este torneo o descuenta la parte aplicada en pagos compartidos*).
   - Banner rojo de acción irreversible y botón **`Sí, eliminar torneo`** (`.ui-btn.ui-btn-danger`).

2. **`ReplaceParticipantModal`** (`front-tamanaco/src/app/features/tournaments/components/replace-participant-modal/`, CSS objetivo `< 2.5 kB`):
   - Inputs: `open`, `tourKey`, `stageKey`, `groupStageKey`, `groupName`, `modality`, `outgoing`, `participations`, `groupStageMembers`, `matches`. Outputs: `closed`, `completed`.
   - Dos opciones claras de reemplazo:
     - **Reemplazar por otro inscrito** (`replace-participant`): lista inscritos del torneo que aún no están en el grupo.
     - **Intercambiar con otro grupo** (`swap`): lista participantes de otros grupos de la misma fase.
   - Calcula en tiempo real los partidos jugados afectados (mostrando los nombres exactos de los rivales y marcadores que se reiniciarán):
     - `0` partidos: banner verde *"Sin partidos jugados: ningún resultado se verá afectado"*.
     - `>= 1` partido: banner ámbar explícito *"Se borrarán X resultado(s) y quedarán pendientes por jugar"* + checkbox obligatorio *"Entiendo y deseo reiniciar esos resultados"*.
   - Al confirmar, emite `completed` y `GroupsBoard` recarga posiciones, matriz cruzada y Tabla General.

### Actualizaciones de componentes existentes

- **`ManageTournaments`**: añadir botón **Eliminar** (icono `trash-2`, permiso `tournaments:delete`) en `.card-actions` abriendo `<app-delete-tournament-modal>` y recargando listado al confirmar.
- **`TournamentWorkspace`**: añadir botón **Eliminar torneo** (permiso `tournaments:delete`) junto a la barra superior abriendo `<app-delete-tournament-modal>`; al borrar, muestra `ToastService.success` y navega a `/backoffice/tournaments`.
- **`StagePipelineMap`**:
  - Título **`Mapa de Fases del Torneo`** (sin `(Pipeline DAG)`).
  - Subtítulo breve debajo del selector de modo en cada nodo (`CONTROL_MODE_SHORT_HELP`: *"El sistema arma y avanza los cruces"* / *"Puedes ajustar los cruces manualmente"* / *"Control total manual"*).
  - Botones claros con `title`/`aria-label`: **`Agregar jugador`** / **`Agregar pareja`**, **`Generar partidos`** / **`Generar cuadro`**, **`Ir a la fase`**, **`Confirmar fase`**, editar y eliminar.
  - Aumentar nodos a `W = 324, H = 212` para alojar etiquetas claras + subtítulo de modo sin recortes.
  - Nuevo **modal de confirmación al eliminar fase** (`deletingStage` signal) mostrando nombre, sub-grupos, partidos totales/jugados y enlaces a desconectar.
  - Modal de agregar jugador/pareja: **`Cabeza de serie (posición inicial)`** con breve texto de ayuda (*"Opcional: 1, 2, 3… para ubicar favoritos y evitar cruces tempranos"*).
- **`StageWizardModal`**: reemplazar etiqueta `Seed` por **`Cabeza de serie (posición inicial)`** + tooltip/helper text; ajustar descripciones para claridad total.
- **`GroupsBoard`**: reemplazar botón `Swap` por **`Reemplazar / Cambiar`** que abre `<app-replace-participant-modal>` (eliminando el banner antiguo de 2 clics `swapPick`). Pasar `participations` desde `TournamentWorkspace`.
- **`tournament-labels.util.ts`**: añadir `CONTROL_MODE_SHORT_HELP`.

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)

### Estáticas
- `verify-schema-sync.js`: confirmar **40/40 tablas, 57/57 FKs, 0 errores**.
- `nest build`, `tsc --noEmit`, `ng build --configuration production` (**0 warnings `anyComponentStyle` `> 4 kB`**).

### Mapeo de los 8 escenarios *Given / When / Then* (`SPEC-037/spec.md`)

| Escenario | Suite / Capa | Qué valida |
| :--- | :--- | :--- |
| **Esc. 1**: Eliminación libre torneo + elección `KEEP_CREDIT` / `REVERSE_APPLIED_PAYMENTS` + NOS | Jest: `tournaments.service.spec.ts` · Vitest: `delete-tournament-modal.spec.ts` | Elimina `IN_PROGRESS`/`COMPLETED` con partidos; `KEEP_CREDIT` conserva pago; `REVERSE_APPLIED_PAYMENTS` elimina pago exclusivo y ajusta pago compartido (incl. `VES`/`EUR`); recalcula cuenta; marca NOS `PENDING_DELETE` post-commit; modal muestra selector solo si `appliedPaymentsCount > 0`. |
| **Esc. 2**: Eliminación libre fase con partidos jugados | Jest: `stages.service.spec.ts` · Vitest: `stage-pipeline-map.spec.ts` | Sin `409`; devuelve `{ deletedSubStagesCount, deletedMatchesCount, deletedLinksCount }`; modal muestra conteos exactos. |
| **Esc. 3**: Reemplazo en grupo con `0` partidos del saliente (otros sí jugaron) | Jest: `stage-engine.service.spec.ts` · Vitest: `replace-participant-modal.spec.ts` | Ejecuta de inmediato (`200`), no toca partidos ajenos, actualiza `StageParticipation` y `PlayerMatch`. |
| **Esc. 4**: Reemplazo con `>= 1` partido jugado | Jest: `stage-engine.service.spec.ts` · Vitest: `replace-participant-modal.spec.ts` | `409 RESET_CONFIRMATION_REQUIRED` sin flag; con `confirmResetPlayedMatches: true` borra `Set`, limpia winner/WO/RET, inserta `PENDING` y actualiza tabla/matriz. |
| **Esc. 5**: Intercambio `swap` evaluado por involucrados | Jest: `stage-engine.service.spec.ts` | Permite `P3 ↔ P4` aunque `P1 vs P2` ya terminó; pide confirmación si alguno sí jugó. |
| **Esc. 6**: Reemplazo seguro en Dobles (arco XOR) | Jest: `stage-engine.service.spec.ts` | Actualiza `double_doubleKey` dejando `player_profileKey = null`. |
| **Esc. 7**: UX humana y explicación de *Cabeza de serie* | Vitest: `stage-pipeline-map.spec.ts` + `groups-board.spec.ts` | Ausencia de `(Pipeline DAG)`, `+ Pase`, `Swap`, `Seed` crudo; presencia de etiquetas humanas, subtítulos de modo y ayuda *Cabeza de serie*. |
| **Esc. 8**: RBAC `PLAYER` → `403` | Jest HTTP: `tournaments-spec037-rbac.integration.spec.ts` *(nuevo)* | `401` sin JWT, `403` para `PLAYER`, `200`/`201` para `ADMIN`/`STAFF`, `400` con DTOs/query inválidos (`forbidNonWhitelisted`). |

---

## 6. Checklist de Aprobación (Gate 2)

- [x] Alineado con `docs/PROJECT_CONTEXT.md`, `AGENTS.md`, `ADR-0002`, `ADR-0003`, `ADR-0007` y `ADR-0008`.
- [x] Sin cambios DDL (40 tablas, 57 FKs, 28 permisos RBAC).
- [x] Elección financiera del administrador (`KEEP_CREDIT` vs `REVERSE_APPLIED_PAYMENTS`) contemplada extremo a extremo.
- [x] Contratos API ↔ Angular y presupuesto CSS `< 4.00 kB` definidos.
- [x] **Aprobado por el usuario (Gate 2)**.
