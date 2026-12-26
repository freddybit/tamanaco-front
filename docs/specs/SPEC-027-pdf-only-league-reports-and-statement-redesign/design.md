# [DESIGN-027] Diseño Técnico — Reportes Exclusivamente en PDF y Rediseño Institucional (Liga de Tenis Tamanaco)

- **Spec asociado**: `docs/specs/SPEC-027-pdf-only-league-reports-and-statement-redesign/spec.md`
- **Estado**: `Aprobado`
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0006-pdf-only-institutional-reporting-architecture.md` (reemplaza el alcance multi-formato de `ADR-0004`)

---

## 1. Arquitectura General y Flujo
Todos los documentos exportados por el módulo de Pagos/Finanzas se generan en el servidor con **`pdfkit@0.17.2`** a través de un motor visual compartido (`pdf-layout.util.ts`) que embebe el sello circular oficial (`logo-tamanaco-sin-fuego.png`) y la identidad **`Liga de Tenis Tamanaco`**. Se eliminan completamente Excel (`exceljs`) y CSV (`csv.util.ts`).

```mermaid
sequenceDiagram
    participant UI as Angular UI (AccountDetails / PlayerSelfProfile / ManageCharges / ManagePayments)
    participant API as NestJS Controllers (Charges / Payments / FinancesAccounts)
    participant Svc as FinancesAccountsService / Charge & Payment Repos
    participant PDF as StatementExportService / FinancesExportService + pdf-layout.util.ts
    participant Asset as assets/logos/logo-tamanaco-sin-fuego.png

    Note over UI,PDF: Flujo 1: Estado de Cuenta PDF con selector de período
    UI->>UI: Selecciona atajo (Mes actual / 30d / Año / Histórico) o Desde/Hasta
    UI->>API: GET /finances/(my-account|accounts/:id)/statement/export?format=pdf&fromDate=&toDate=
    API->>API: ValidationPipe(forbidNonWhitelisted) -> csv/xlsx => 400; anti-IDOR en my-account
    API->>Svc: getMyStatement(user, query) | getAccountStatementById(id, query)
    Svc-->>API: PlayerAccountStatementDto
    API->>PDF: exportStatement(statement)
    PDF->>Asset: Carga logo circular 52x52 pt
    PDF-->>API: Buffer PDF (4 KPIs limpios + 3 tablas reales + paginación)
    API-->>UI: 200 OK (application/pdf, Cache-Control: no-store)

    Note over UI,PDF: Flujo 2: Reportes Backoffice PDF (Cargos / Pagos)
    UI->>API: GET /(charges|payments)/export?format=pdf&...filtros
    API->>PDF: exportCharges(query) | exportPayments(query)
    PDF->>Asset: Carga logo circular 52x52 pt
    PDF-->>API: Buffer PDF (Letter Landscape + filtros + 4 KPIs + tabla + totales)
    API-->>UI: 200 OK (application/pdf, Cache-Control: no-store)
```

---

## 2. Diseño de Base de Datos (`sql/`)
- **Sin cambios en `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql` ni `sql/insert-*.sql`**.
- Se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**.
- `verify-schema-sync.js` debe mantenerse en `SCHEMA_SYNC_PASS` (`0` errores).

---

## 3. Contratos y Arquitectura Backend (`api-tamanaco/`)

### Assets, Dependencias y Limpieza
1. **Asset oficial del logo**:
   - Copiar `front-tamanaco/public/images/logos/logo-tamanaco-sin-fuego.png` → `api-tamanaco/src/assets/logos/logo-tamanaco-sin-fuego.png`.
   - Actualizar `api-tamanaco/nest-cli.json`:
     ```json
     "compilerOptions": {
       "deleteOutDir": true,
       "assets": ["assets/**/*"]
     }
     ```
2. **Eliminar Excel y CSV**:
   - Desinstalar `exceljs` de `api-tamanaco/package.json` y `api-tamanaco/package-lock.json`.
   - Eliminar `api-tamanaco/src/payments/utils/csv.util.ts` y `api-tamanaco/src/payments/utils/csv.util.spec.ts`.

### Endpoints y DTOs (Solo PDF)
| Método | Ruta | Permiso RBAC | Query DTO | Respuesta | Códigos HTTP |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/charges/export` | `payments:read` | `ChargesExportQueryDto` (`format?: 'pdf'`, filtros) | `application/pdf` | `200`, `400`, `401`, `403` |
| `GET` | `/payments/export` | `payments:read` | `PaymentsExportQueryDto` (`format?: 'pdf'`, filtros) | `application/pdf` | `200`, `400`, `401`, `403` |
| `GET` | `/finances/my-account/statement/export` | `payments:read_self` o `payments:read` | `StatementExportQueryDto` (`format?: 'pdf'`, `fromDate?`, `toDate?`) | `application/pdf` | `200`, `400`, `401`, `403`, `404` |
| `GET` | `/finances/accounts/:accountKey/statement/export` | `payments:read` | `StatementExportQueryDto` (`format?: 'pdf'`, `fromDate?`, `toDate?`) | `application/pdf` | `200`, `400`, `401`, `403`, `404` |

*(Cabeceras obligatorias en los 4 endpoints: `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="..."`, `Cache-Control: no-store`. `ValidationPipe(forbidNonWhitelisted: true)` intacto.)*

- **`charges-query.dto.ts`**: `EXPORT_PDF_FORMATS = ['pdf'] as const`; `ChargesExportQueryDto` usa `@IsOptional() @IsIn(EXPORT_PDF_FORMATS) format: 'pdf' = 'pdf';`.
- **`payments-query.dto.ts`**: `PaymentsExportQueryDto` importa `EXPORT_PDF_FORMATS` y usa `@IsOptional() @IsIn(EXPORT_PDF_FORMATS) format: 'pdf' = 'pdf';`.
- **`statement-query.dto.ts`**: `STATEMENT_EXPORT_FORMATS = ['pdf'] as const`; `StatementExportQueryDto` usa `@IsOptional() @IsIn(STATEMENT_EXPORT_FORMATS) format: 'pdf' = 'pdf';` (mantiene `SelfAccountQueryDto` vacío anti-IDOR).
- **Efecto**: `?format=pdf` o sin `format` devuelve PDF (`200`); `?format=csv` o `?format=xlsx` devuelve **`400 Bad Request`**.

### Motor Editorial PDF Compartido (`api-tamanaco/src/payments/utils/pdf-layout.util.ts`)
- **Paleta institucional**:
  - `NAVY = '#041162'`, `ROYAL = '#1D4ED8'`, `TENNIS_ACCENT = '#84CC16'`
  - `INK = '#0F172A'`, `MUTED = '#475569'`, `BORDER = '#CBD5E1'`, `BORDER_LIGHT = '#E2E8F0'`
  - `ZEBRA = '#F8FAFC'`, `TOTAL_BG = '#EEF2FF'`, `CARD_BG = '#F8FAFC'`
  - `GREEN = '#15803D'`, `RED = '#B91C1C'`, `AMBER = '#B45309'`
- **Helpers exportados**:
  - `resolveLeagueLogoPath(): string | null` — busca `path.resolve(__dirname, '../../assets/logos/logo-tamanaco-sin-fuego.png')` (cubre `src/` en `ts-jest` y `dist/` en prod) con fallback `path.resolve(process.cwd(), 'src/assets/logos/logo-tamanaco-sin-fuego.png')`.
  - `sanitizeDownloadFilename(base: string, ext = 'pdf'): string`
  - `formatUsd(value: number): string` / `formatUsdAbs(value: number): string`
  - `formatOriginalCurrency(amount: number, badge: string): string` (`Bs. X.XX`, `€X.XX`, `$X.XX`)
  - `formatRate(rate: number, badge: string): string` (`—` en `USD`, 4 dec. en `VES`/`EUR`)
  - `drawLeagueHeader(doc, opts)` — logo circular `52×52 pt` a la izquierda + **`LIGA DE TENIS TAMANACO`** + subtítulo `Gestión de Torneos de Tenis Amateur`; a la derecha etiqueta del reporte, período y fecha de emisión; barra separadora doble (`NAVY` 2.5pt + `TENNIS_ACCENT` 1pt).
  - `drawKpiRow(doc, y, cards)` — 4 tarjetas uniformes con borde suave, franja superior de acento (`3pt`), etiqueta en mayúsculas, valor bold y nota contextual corta.
  - `drawPdfTable(doc, ctx, config)` — renderiza título de sección con acento lateral, cabecera `NAVY` **repetible automáticamente en cada salto de página**, filas alternas zebra con **altura dinámica calculada por `doc.heightOfString`**, soporte de filas atenuadas (`muted: true`), colores semánticos por celda y fila `TOTALES` destacada.
  - `drawLeagueFooters(doc)` — recorre `bufferedPageRange()` e imprime `Liga de Tenis Tamanaco  ·  Gestión de Torneos de Tenis Amateur  ·  Página X de Y`.

### Rediseño de los 3 Documentos PDF
1. **Estado de Cuenta (`statement-export.service.ts` — Letter Portrait `612×792`, `contentWidth = 532pt`, márgenes `40pt`)**:
   - **Encabezado**: `drawLeagueHeader` con título `ESTADO DE CUENTA`, período (`Desde ... hasta ...` o `Histórico completo`) y fecha de emisión UTC.
   - **Tarjeta del Titular (limpia)**: Nombre completo (bold 12pt), Nro. de Cuenta (`Cuenta #XXXXXX`), Cédula (si existe) y Club(es) registrados (**solo** si `player.clubs.length > 0`; nunca `"Club Tamanaco"` por defecto). **Prohibido** mostrar `Activa`/`Suspendida`/`Cerrada`, `Al día`/`Moroso`.
   - **Resumen del Período (4 tarjetas)**:
     1. `SALDO ANTERIOR` — `formatUsdAbs(openingBalance)` (`A favor` / `Pendiente` / `Sin saldo`).
     2. `CARGOS DEL PERÍODO` — `formatUsd(totalChargesInPeriod)` (cantidad activos; nota `X anulado(s) excluidos` si `> 0`).
     3. `PAGOS DEL PERÍODO` — `formatUsd(totalPaymentsInPeriod)` (cantidad de pagos).
     4. `SALDO FINAL` — `formatUsdAbs(closingBalance)` (`Saldo a favor` verde / `Por pagar` rojo / `Cuenta saldada` azul).
   - **Tabla 1 — Detalle de Cargos del Período** (`sum = 532pt`):
     - `Fecha (56)` | `Concepto (154)` | `Origen (90)` | `Monto (58)` | `Abonado (58)` | `Pendiente (58)` | `Estado (58)`
     - Fila `TOTALES (cargos activos)` excluyendo `CANCELLED`.
   - **Tabla 2 — Pagos Aplicados del Período** (`sum = 532pt`):
     - `Fecha (56)` | `Ref. / Método (96)` | `Recibido (84)` | `Tasa (52)` | `Abonado USD (66)` | `Aplicación / Destino (178)`
     - Columna `Aplicación / Destino` lista cargos imputados (`Cargo #X: $Y.YY`) y/o `Saldo a favor: $Z.ZZ`.
     - Fila `TOTAL PAGOS` en USD.
   - **Tabla 3 — Movimientos Cronológicos** (`sum = 532pt`):
     - `Fecha (56)` | `Referencia (68)` | `Concepto (196)` | `Débito (66)` | `Crédito (66)` | `Saldo (80)`
     - Incluye fila inicial `Saldo Inicial` cuando existe `fromDate`; `CHARGE_CANCELLED` atenuado indicando `Anulado — no afecta saldo`.

2. **Reporte de Cargos (`finances-export.service.ts` — Letter Landscape `792×612`, `contentWidth = 720pt`, márgenes `36pt`)**:
   - Encabezado institucional (`REPORTE DE CARGOS`), banda de filtros aplicados, 4 tarjetas KPI (`Cargos Listados`, `Facturado Neto`, `Abonado Neto`, `Pendiente Neto`).
   - Tabla (`sum = 720pt`): `Fecha (60)` | `Cuenta / Jugador (126)` | `Origen (88)` | `Concepto (122)` | `Monto (60)` | `Abonado (60)` | `Pendiente (60)` | `Estado (56)` | `Imputaciones (88)` + fila `TOTALES (sin anulados)`.

3. **Reporte de Pagos (`finances-export.service.ts` — Letter Landscape `792×612`, `contentWidth = 720pt`, márgenes `36pt`)**:
   - Encabezado institucional (`REPORTE DE PAGOS`), banda de filtros aplicados, 4 tarjetas KPI (`Pagos Listados`, `Total Recaudado (USD)`, `Total Imputado (USD)`, `Saldo a Favor (USD)`).
   - Tabla principal (`sum = 720pt`): `Fecha (58)` | `Cuenta / Jugador (122)` | `Método (80)` | `Recibido (76)` | `Tasa (52)` | `Abonado USD (66)` | `Imputado / A favor (122)` | `Emisor → Receptor (144)` + fila `TOTALES`.
   - Tabla secundaria `Detalle de Imputaciones` (si hay imputaciones en los pagos filtrados): `ID Pago` | `Fecha` | `Jugador` | `Cargo` | `Concepto` | `Imputado (USD)`.

### Controladores (`charges.controller.ts`, `payments.controller.ts`, `finances-accounts.controller.ts`)
- Mantienen rutas `@Get('export')` **antes** de `@Get(':id')` y actualizan la llamada a `statementExportService.exportStatement(statement)` (sin parámetro `format` variable).

---

## 4. Diseño Frontend (`front-tamanaco/src/app/`)

### Rutas y SSR
- Sin cambios de rutas ni `RenderMode`.

### Nuevo Helper (`src/app/features/finances/utils/period-presets.util.ts`)
```ts
export type PeriodPreset = 'this_month' | 'last_30_days' | 'this_year' | 'all';
export interface PeriodPresetOption { id: PeriodPreset; label: string; }
export const PERIOD_PRESET_OPTIONS: PeriodPresetOption[] = [
  { id: 'this_month', label: 'Mes actual' },
  { id: 'last_30_days', label: 'Últimos 30 días' },
  { id: 'this_year', label: 'Año actual' },
  { id: 'all', label: 'Histórico completo' },
];
export function computePeriodPresetRange(preset: PeriodPreset, now?: Date): { fromDate: string; toDate: string };
```

### `FinancesService` (`src/app/features/finances/services/finances.service.ts`)
- Simplificar firmas de los 4 métodos de exportación para emitir solo PDF (`?format=pdf`):
  - `exportCharges(filters?: ChargeFilterParams): Observable<HttpResponse<Blob>>`
  - `exportPayments(filters?: PaymentFilterParams): Observable<HttpResponse<Blob>>`
  - `exportMyStatement(filters?: StatementFilterParams): Observable<HttpResponse<Blob>>`
  - `exportAccountStatement(accountKey: number, filters?: StatementFilterParams): Observable<HttpResponse<Blob>>`

### Vistas Modificadas
1. **`AccountDetails` (`account-details.{ts,html,css}`)**:
   - Retirar botones `Estado CSV`, `Cargos (.xlsx)` y `Pagos (.xlsx)`.
   - Agregar `statementPeriodForm` (`fromDate`, `toDate`), `activePeriodPreset` signal, `applyPeriodPreset(preset)` y botón **`Descargar Estado PDF`** enviando `{ fromDate, toDate }` a `exportAccountStatement`.
   - Cambiar `receptor` por defecto de `'Club Tamanaco'` a `'Liga de Tenis Tamanaco'`.
   - **Control CSS**: `account-details.css` mide actualmente `7.37 kB` (`6.16 kB` minificado). Reutilizar `.actions-bar`, `.btn-mini`, `.btn-secondary` y mantener `account-details.css` por debajo de `7.8 kB` fuente (`< 8 kB` error Angular).
2. **`PlayerSelfProfile` (`player-self-profile.{ts,html}`)**:
   - Retirar botón `Descargar CSV`; dejar únicamente **`Descargar PDF`**.
   - Agregar fila de 4 atajos rápidos de período que rellenan `dateFilterForm` y disparan `applyDateFilters()`.
   - Reemplazar `"Club Tamanaco · Mi Perfil de Jugador"` → `"Liga de Tenis Tamanaco · Mi Perfil de Jugador"` y `"administración del club"` → `"administración de la liga"`.
3. **`ManageCharges` (`manage-charges.{ts,html}`)**:
   - Reemplazar botones `Exportar CSV` y `Exportar Excel` por un único botón **`Exportar PDF`**.
4. **`ManagePayments` (`manage-payments.{ts,html}`)**:
   - Reemplazar botones `Exportar CSV` y `Exportar Excel` por un único botón **`Exportar PDF`**.
   - Cambiar `receptor` por defecto de `'Club Tamanaco'` a `'Liga de Tenis Tamanaco'`.

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)

| Escenario (`spec.md`) | Prueba Unitaria / Integración Backend (Jest) | Prueba E2E (Supertest) | Prueba Unitaria Frontend (Vitest) |
| :--- | :--- | :--- | :--- |
| **Esc. 1**: Estado de Cuenta PDF con período desde `AccountDetails` | `statement-export.service.spec.ts` (texto descomprimido `zlib` con `Liga de Tenis Tamanaco`, período y 4 KPIs) | `payments.e2e-spec.ts` (`GET /finances/accounts/:id/statement/export?format=pdf&fromDate=...`) | `period-presets.util.spec.ts`, `account-details.spec.ts` (atajo *Mes actual* → envía `fromDate`/`toDate`) |
| **Esc. 2**: Estado de Cuenta PDF con período desde `/my-profile` + anti-IDOR | `payments-anti-idor.integration.spec.ts` (`PLAYER A` no ve `PLAYER B`, `400` si inyecta `playerKey`/`accountKey`) | `payments.e2e-spec.ts` | `player-self-profile.spec.ts` (atajos de período, solo PDF, `Liga de Tenis Tamanaco`) |
| **Esc. 3**: Rechazo `400` de CSV y Excel | `payments-anti-idor.integration.spec.ts` (los 4 endpoints devuelven `400` para `?format=csv` y `?format=xlsx`, `200` sin `format`) | `payments.e2e-spec.ts` | `finances.service.spec.ts`, `manage-charges.spec.ts`, `manage-payments.spec.ts`, `account-details.spec.ts`, `player-self-profile.spec.ts` (0 botones CSV/Excel) |
| **Esc. 4**: Ausencia de datos internos en PDF | `statement-export.service.spec.ts` (cuenta `SUSPENDED` + `creditLimit: 50` + `Moroso`: descomprime PDF y afirma ausencia de `Suspendida`, `Activa`, `Cerrada`, `Moroso`, `Al día`, `Límite de Crédito`, `Crédito Disponible`, `Club Tamanaco`) | N/A | N/A |
| **Esc. 5**: Tablas multi-divisa y paginación | `statement-export.service.spec.ts` (cargos + anulado, pagos `USD`/`VES`/`EUR` con tasas `52.5000`/`1.0854`, 35+ filas generando > 1 página con `Página 1 de`) | N/A | N/A |
| **Esc. 6**: Reportes PDF Backoffice (`Cargos` y `Pagos`) | `finances-export.service.spec.ts` (PDF válido `%PDF-`, branding `Liga de Tenis Tamanaco`, netos sin anulados, `VES`/`EUR` 4 dec., `Detalle de Imputaciones`) | `payments.e2e-spec.ts` | `manage-charges.spec.ts`, `manage-payments.spec.ts` |
| **Esc. 7**: Estado vacío y límite `10.000` filas | `statement-export.service.spec.ts` y `finances-export.service.spec.ts` | N/A | `manage-charges.spec.ts` (error `400` Blob decodificado) |

### Verificaciones Estáticas Obligatorias
1. `node .agents/scripts/verify-schema-sync.js` → `39/39` tablas, `56/56` FKs, `0` errores (`SCHEMA_SYNC_PASS`).
2. `api-tamanaco`: `nest build` (confirmando que `dist/assets/logos/logo-tamanaco-sin-fuego.png` existe!) + Jest completo en verde.
3. `front-tamanaco`: `tsc -p tsconfig.app.json --noEmit` + `ng build --configuration production` (`account-details.css < 8 kB`) + Vitest `finances/` en verde.

---

## 6. Checklist de Aprobación (Gate 2)
- [x] Alineado con `docs/PROJECT_CONTEXT.md` y reglas de cada capa (`AGENTS.md`).
- [x] Contratos API ↔ PDF ↔ Angular consistentes (sin cambios BD).
- [x] Plan de asset de logo en `nest-cli.json` y presupuesto CSS `< 8 kB` verificados.
- [x] **Aprobado por el usuario (Gate 2)** (2026-12-26).
