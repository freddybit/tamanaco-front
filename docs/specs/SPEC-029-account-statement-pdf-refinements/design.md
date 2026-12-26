# [DESIGN-029] Diseño Técnico — Ajustes de Formato y Contenido del PDF de Relación de Cuenta

- **Spec asociado**: `docs/specs/SPEC-029-account-statement-pdf-refinements/spec.md`
- **Estado**: `Aprobado` *(Gate 2 aprobado el 2026-12-26)*
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0006-pdf-only-institutional-reporting-architecture.md` (sin nuevo ADR)

---

## 1. Arquitectura General y Flujo
`SPEC-029` refina la capa de presentación PDF del módulo `payments` sin alterar el esquema de base de datos, los cálculos del ledger ni los contratos REST de entrada. Se amplían únicamente las relaciones `player.phones` y `player.emails` en la lectura de detalle de cuenta para mostrar el contacto real en la tarjeta del titular de la Relación de Cuenta, y se actualiza `pdf-layout.util.ts` para unificar el nuevo encabezado (título/período/emisión a la izquierda y logo maximizado arriba a la derecha, sin texto institucional) y el nuevo pie de página en **todos los PDFs financieros** (`StatementExportService` y `FinancesExportService`).

```mermaid
sequenceDiagram
    participant UI as Angular UI / HTTP Client
    participant CTL as Finances / Statement Controller
    participant SVC as FinancesAccountsService
    participant REPO as AccountRepository
    participant MAP as finance-mapper.util.ts
    participant EXP as StatementExportService / FinancesExportService
    participant PDF as pdf-layout.util.ts (pdfkit)
    participant DB as PostgreSQL

    UI->>CTL: GET /finances/.../statement/export?format=pdf
    CTL->>SVC: getMyStatement / getAccountStatementById
    SVC->>REPO: findDetailByPlayerKey / findDetailById (+ player.phones, player.emails)
    REPO->>DB: SELECT account, player, phones, emails, charges, payments
    DB-->>REPO: Entidades completas
    REPO-->>SVC: Account
    SVC->>MAP: mapPlayerBrief(player) -> phone, email
    MAP-->>SVC: PlayerAccountStatementDto
    SVC-->>CTL: PlayerAccountStatementDto
    CTL->>EXP: exportStatement(statement)
    EXP->>PDF: drawLeagueHeader (invertido, logo 66pt)
    EXP->>EXP: Tarjeta titular (tel/correo), 4 KPIs USDT, 3 tablas (Mov -> Asig -> Pagos)
    EXP->>PDF: drawLeagueFooters (Tamanaco Asociación Deportiva · Página X de Y)
    PDF-->>EXP: Buffer PDF
    EXP-->>UI: application/pdf (relacion-cuenta-<accountNumber>-<YYYY-MM-DD>.pdf)
```

## 2. Diseño de Base de Datos (`sql/`)
- **Cambios en `sql/create.sql`**: ninguno.
- **Cambios en `sql/alter.sql`**: ninguno.
- **Cambios en `sql/drop.sql` / `sql/insert-*.sql`**: ninguno.
- **Estado del esquema**: se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**.
- **Impacto en entidades TypeORM**: ninguno (`Player.phones` y `Player.emails` ya están mapeadas 1:1 con `phone` y `email`).

## 3. Contratos de API Backend (`api-tamanaco/`)
### Endpoints afectados (sin cambios de ruta, método, RBAC ni DTOs de query)
| Método | Ruta | Auth / Permiso | Response Header `Content-Disposition` | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- |
| GET | `/finances/my-account/statement/export` | `payments:read_self` (anti-IDOR) | `attachment; filename="relacion-cuenta-<accountNumber>-<YYYY-MM-DD>.pdf"` | `200`, `400`, `401`, `403`, `404` |
| GET | `/finances/accounts/:accountKey/statement/export` | `payments:read` | `attachment; filename="relacion-cuenta-<accountNumber>-<YYYY-MM-DD>.pdf"` | `200`, `400`, `401`, `403`, `404` |
| GET | `/charges/export` | `payments:read` | Sin cambio de filename (aplica nuevo header/footer PDF) | `200`, `400`, `401`, `403` |
| GET | `/payments/export` | `payments:read` | Sin cambio de filename (aplica nuevo header/footer PDF) | `200`, `400`, `401`, `403` |

### Cambios detallados por archivo
1. **`src/payments/interfaces/finance.interfaces.ts`**:
   - Extender `PlayerBriefDto` de forma backward-compatible con `phone?: string | null;` y `email?: string | null;`.
2. **`src/payments/repositories/account.repository.ts`**:
   - Añadir `phones: true` y `emails: true` dentro de `relations.player` en `findDetailById` y `findDetailByPlayerKey`.
3. **`src/payments/utils/finance-mapper.util.ts`**:
   - Helpers puros:
     - `formatPrimaryPhone(phones?: Player['phones']): string | null` (ordena por `phoneKey ASC` y concatena `[areaCode, [operatorCode, phoneNumber].filter(Boolean).join('-')].filter(Boolean).join(' ').trim()`).
     - `resolvePrimaryEmail(emails?: Player['emails']): string | null` (ordena por `emailKey ASC` y retorna `address.trim() || null`).
   - Exponer `phone` y `email` en `mapPlayerBrief` (con `null` cuando `!player`).
4. **`src/payments/utils/pdf-layout.util.ts`**:
   - Constante `PDF_FOOTER_TEXT = 'Tamanaco Asociación Deportiva · Gestión de Torneos de Tenis'`.
   - Helpers de formato sin `$` (sin alterar `formatUsd`, `formatUsdAbs`, `formatOriginalCurrency` usados en `FinancesExportService`):
     - `formatUsdtPlain(value: number): string` → `-1,234.56` / `50.00`.
     - `formatUsdtCard(value: number): string` → `50.00 USDT` (valor absoluto).
     - `formatOriginalCurrencyNoDollar(amount: number, badge: string): string` → `VES`: `Bs. 1,050.00`, `EUR`: `€50.00`, `USD`: `50.00`.
   - **`drawLeagueHeader`** (todos los PDFs financieros — Portrait `612pt` y Landscape `792pt`):
     - Elimina `"Liga de Tenis Tamanaco"` y `"Gestión de Torneos de Tenis Amateur"`.
     - `topY = 20`, `logoSize = 66`.
     - Izquierda (`x = margin`, `width = contentWidth - logoSize - 16`, `align: 'left'`): `title` (`fontSize(15)`, `topY + 8`), `periodText` (`fontSize(8.8)`, `topY + 29`), `Emitido: ${issuedAt}` (`fontSize(8.2)`, `topY + 43`).
     - Derecha: `doc.image(logoPath, pageWidth - margin - logoSize, topY, { fit: [logoSize, logoSize] })`.
     - Doble línea divisoria en `dividerY = topY + logoSize + 6` (`2.5pt` `navy` + `1.2pt` `tennis`); retorna `dividerY + 14`.
   - **`drawLeagueFooters`** (todos los PDFs financieros):
     - `${PDF_FOOTER_TEXT}  ·  Página ${i - range.start + 1} de ${range.count}`.
5. **`src/payments/services/statement-export.service.ts`**:
   - Filename: `relacion-cuenta-${statement.account.accountNumber}-${dateStamp}`.
   - Header title: `'RELACIÓN DE CUENTA'`.
   - **Tarjeta del titular** (`cardHeight = 46`): quita clubes y muestra `Cédula`, `Tel: ${phone}` y `Correo: ${email}` (los que existan), sin datos internos.
   - **4 KPIs (`formatUsdtCard`, sin `$`)**:
     - `Saldo Anterior` (`accentColor: PDF_COLORS.subtle`, `valueColor` semántico red/green/ink).
     - `Cargos del Período` (`accentColor: PDF_COLORS.red`, `valueColor: PDF_COLORS.red`).
     - `Pagos del Período` (`accentColor: PDF_COLORS.green`, `valueColor: PDF_COLORS.green`).
     - `Saldo Final` (`accentColor: PDF_COLORS.royal`, `valueColor: PDF_COLORS.royal`, subtitle *Saldo a favor* / *Por pagar* / *Cuenta saldada*).
   - **Orden y geometría exacta de tablas (`contentWidth = 532pt`)**:
     1. **`Movimientos Cronológicos`**: `Fecha (58)` | `Concepto (252)` | `Débito (USDT) (72, right)` | `Crédito (USDT) (72, right)` | `Saldo (USDT) (78, right)`. Elimina columna `Referencia` y constante `MOVEMENT_TYPE_LABELS`; sanitiza `$` en descripciones de pago USD (`replace(/\$(\d)/g, '$1')`).
     2. **`Asignaciones`** (antes `"Detalle de Cargos del Período"`): `Fecha (54)` | `Concepto (134)` | `Origen (84)` | `Monto (USDT) (68, right)` | `Abonado (USDT) (70, right)` | `Pendiente (USDT) (70, right)` | `Estado (52, center)`.
     3. **`Pagos aplicados`** (antes `"Pagos Aplicados del Período"`): `Fecha (54)` | `Método (82)` | `Recibido (84, right)` | `Tasa (50, right)` | `Abonado (USDT) (74, right)` | `Aplicación / Destino (188)`. Columna `Método` muestra únicamente `paymentMethodName ?? 'Pago'` (sin `#paymentKey`); `Recibido` usa `formatOriginalCurrencyNoDollar`; `Aplicación / Destino` usa `formatUsdtPlain(...) + ' USDT'`.

### Validaciones y Transacciones
- Sin mutaciones ni nuevas transacciones; `StatementExportService` mantiene el tope `MAX_EXPORT_ROWS = 10_000`.
- `ValidationPipe(forbidNonWhitelisted)` y aislamiento anti-IDOR se mantienen sin cambios.

## 4. Diseño Frontend (`front-tamanaco/`)
- **Sin cambios**: el frontend ya consume los endpoints existentes y extrae el nombre de archivo del header `Content-Disposition` (expuesto por CORS).

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)
- **Estáticas**: `verify-schema-sync.js` (0 diffs), `nest build` (0 errores), `tsc --noEmit` (0 errores), auditoría de seguridad (sin secretos ni regresiones RBAC).
- **Unitarias (`jest`)**:
  - `statement-export.service.spec.ts`:
    - Escenario 1: ausencia de `"LIGA DE TENIS TAMANACO"` / `"Gestión de Torneos de Tenis Amateur"` y presencia de footer `"Tamanaco Asociación Deportiva"` / `"Gestión de Torneos de Tenis"`.
    - Escenario 2: título `RELACIÓN DE CUENTA` y filename `relacion-cuenta-100010-YYYY-MM-DD.pdf`.
    - Escenario 3: muestra teléfono y correo en la tarjeta, oculta clubes y datos internos (`Activa`, `Suspendida`, `Cerrada`, `Moroso`, `Al día`, `Límite de Crédito`, `Crédito Disponible`).
    - Escenario 4: KPIs en `USDT` sin `$`.
    - Escenario 5: orden de aparición `Movimientos Cronológicos` < `Asignaciones` < `Pagos aplicados` y ausencia de títulos anteriores.
    - Escenario 6: ausencia global de `$` en el texto del PDF de Relación de Cuenta, cabeceras `(USDT)`, ausencia de `Referencia`/`Ref. / Método`/`#10 ·`, preservación de `Bs.` y `€`.
    - Paginación multipágina con cabecera repetida `Fecha Concepto Débito (USDT) Crédito (USDT) Saldo (USDT)`.
    - Helper `mapPlayerBrief` con extracción y ordenamiento determinístico de `phone` y `email`.
  - `finances-export.service.spec.ts`:
    - Escenario 1 en Reportes de Cargos y Pagos: ausencia de texto institucional antiguo en encabezado y presencia del nuevo footer unificado.
- **API E2E**: `test/payments.e2e-spec.ts` (se verifica preservación de RBAC y anti-IDOR — Escenario 7; en caso de no haber PostgreSQL de pruebas activo, se deja registrado y validado vía `payments-anti-idor.integration.spec.ts`).
- **UI E2E**: no aplica (`run_browser_e2e: false`, 0 cambios en `front-tamanaco/`).

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md` y reglas de cada capa (`AGENTS.md`).
- [x] Contratos BD ↔ TypeORM ↔ API ↔ Angular consistentes.
- [x] **Aprobado por el usuario (Gate 2)** — 2026-12-26.
