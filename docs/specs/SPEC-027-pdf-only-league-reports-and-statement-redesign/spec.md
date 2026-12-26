# [SPEC-027] Reportes Exclusivamente en PDF y Rediseño Institucional (Liga de Tenis Tamanaco)

- **Estado**: `Listo para Despliegue` *(Verificación paralela y SQA en verde el 2026-12-26; pendiente Gate 3)*
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd448132bb23f06a185b3ba1?pvs=204
- **Rama objetivo**: `feature/SPEC-027-pdf-only-league-reports-and-statement-redesign`

---

## 1. Problema y Objetivo
En la implementación actual de exportaciones (`SPEC-023..025`, `ADR-0004`) y pagos multi-divisa (`SPEC-026`, `ADR-0005`):
- Se ofrecen descargas en **Excel (`.xlsx`) y CSV (`.csv`)**, formatos que no resultan útiles para la operación ni la comunicación hacia los jugadores.
- El **PDF de Estado de Cuenta** muestra identidad errónea (`"Club Tamanaco"` en texto plano y sin logo), cuando la organización es una liga amateur de tenis: **Liga de Tenis Tamanaco**.
- El PDF expone **datos internos del sistema** que los jugadores no deben ver (`Activa`/`Suspendida`/`Cerrada`, `Al día`/`Moroso`, `Límite de Crédito`, `Crédito Disponible`).
- El resumen presenta **8 indicadores repetitivos y confusos** (p. ej. `Saldo Actual` vs `Saldo de Cierre` vs `Total Pendiente`).
- `AccountDetails` (backoffice) no permite **seleccionar el período** antes de descargar el estado de cuenta, y las secciones *Detalle de Cargos* y *Pagos Aplicados* se imprimen como texto corrido poco legible.

El objetivo de `SPEC-027` es estandarizar todas las exportaciones documentales a **exclusivamente PDF**, incorporar el **logo oficial circular sin flama** y la identidad **`Liga de Tenis Tamanaco`**, habilitar la **selección de período** con accesos rápidos en `AccountDetails` y `PlayerSelfProfile`, eliminar datos internos del estado de cuenta del jugador y rediseñar profesionalmente los 3 PDFs (Estado de Cuenta, Reporte de Cargos y Reporte de Pagos) con tablas reales, paginación limpia y totales claros.

## 2. Alcance
### Incluido (In Scope)
- **Eliminación total de Excel (`.xlsx`) y CSV (`.csv`)**:
  - Retirar soporte `csv` y `xlsx` en los 4 endpoints de exportación:
    - `GET /charges/export`
    - `GET /payments/export`
    - `GET /finances/my-account/statement/export`
    - `GET /finances/accounts/:accountKey/statement/export`
  - Todos pasan a emitir **únicamente `application/pdf`** (`format=pdf` aceptado u opcional con defecto `pdf`; cualquier solicitud explícita de `csv` o `xlsx` responde `400 Bad Request`).
  - Retirar la dependencia `exceljs`, la utilidad `api-tamanaco/src/payments/utils/csv.util.ts` y su spec `csv.util.spec.ts`.
  - Retirar todos los botones y acciones de descarga CSV/Excel en el frontend (`ManageCharges`, `ManagePayments`, `AccountDetails`, `PlayerSelfProfile`).
- **Identidad Institucional — Liga de Tenis Tamanaco + Logo Oficial**:
  - Embeber el sello circular sin flama (`logo-tamanaco-sin-fuego.png`) en `api-tamanaco/src/assets/logos/logo-tamanaco-sin-fuego.png` (incluido en `nest-cli.json` → `assets`) e integrarlo en el encabezado corporativo de los 3 PDFs.
  - Reemplazar `"Club Tamanaco"` por **`"Liga de Tenis Tamanaco"`** en todos los PDFs y en las pantallas de Finanzas/Perfil (`AccountDetails`, `ManagePayments`, `ManageCharges`, `PlayerSelfProfile`, incluyendo el valor por defecto del campo `receptor` en formularios de pago).
- **Selector de Período para el Estado de Cuenta**:
  - Agregar selector de período (`Desde` / `Hasta` + accesos rápidos: **Mes actual**, **Últimos 30 días**, **Año actual**, **Histórico completo**) en **`AccountDetails`** (backoffice).
  - Enriquecer el selector existente en **`PlayerSelfProfile`** (`/my-profile`) con los mismos accesos rápidos.
  - El período elegido se envía al backend (`fromDate` / `toDate`), actualiza los datos mostrados (en `/my-profile`) y se refleja con claridad en el encabezado del PDF generado.
- **Limpieza de Datos Internos y Resumen Claro en el PDF de Estado de Cuenta**:
  - **Bloque del titular (limpio)**: nombre completo, cédula (si existe), número de cuenta y club(es) registrados del jugador (**solo** si tiene clubes asociados; sin fallback falso `"Club Tamanaco"`). **Omitir completamente** el estado de cuenta (`Activa`/`Suspendida`/`Cerrada`) y el estado de morosidad (`Al día`/`Moroso`).
  - **Resumen del Período (4 tarjetas limpias, sin repetición ni datos internos)**:
    - **Omitir completamente** `Límite de Crédito`, `Crédito Disponible`, `Al día`/`Moroso` y métricas redundantes (`Saldo Actual` vs `Saldo de Cierre` vs `Total Pendiente`).
    - Mostrar únicamente **4 indicadores claros**:
      1. **Saldo Anterior** (al inicio del período; `$0.00` en histórico completo).
      2. **Cargos del Período** (total facturado activo en `USD`).
      3. **Pagos del Período** (total abonado en `USD`).
      4. **Saldo Final** (monto en `USD` con etiqueta humana clara: *Saldo a favor*, *Por pagar* o *Cuenta saldada*).
- **Rediseño Editorial y Tabular de los 3 PDFs (`pdfkit`)**:
  - **Estado de Cuenta (PDF)**: encabezado institucional con logo circular, tarjeta limpia del titular, 4 tarjetas de resumen y **tablas reales** (cabeceras estilizadas repetibles en saltos de página, filas zebra suaves, cifras alineadas a la derecha, badges legibles y filas de totales):
    1. **Detalle de Cargos del Período**: `Fecha | Concepto | Origen | Monto | Abonado | Pendiente | Estado` + fila de totales (excluyendo anulados del neto).
    2. **Pagos Aplicados del Período**: `Fecha | Ref. / Método | Recibido (Divisa) | Tasa | Abonado (USD) | Aplicación / Destino` (mostrando cargos cubiertos o saldo a favor; tasas de 4 decimales en `VES`/`EUR` conforme a `SPEC-026`) + fila de totales.
    3. **Movimientos Cronológicos**: `Fecha | Ref. | Concepto | Débito | Crédito | Saldo` (incluyendo fila inicial `Saldo Inicial` cuando existe `fromDate`).
  - **Reporte de Cargos del Backoffice (PDF)** (`GET /charges/export`): mismo encabezado con logo oficial, resumen de filtros/período y totales netos (sin anulados), y tabla profesional (`Fecha | Cuenta / Jugador | Origen | Concepto | Monto | Abonado | Pendiente | Estado`).
  - **Reporte de Pagos del Backoffice (PDF)** (`GET /payments/export`): mismo encabezado con logo oficial, resumen de filtros/período y totales en `USD`, tabla profesional de pagos multi-divisa (`Fecha | Cuenta / Jugador | Método | Recibido | Tasa | Abonado (USD) | Imputado / A favor`) y resumen/tabla legible de imputaciones.
  - **Pie de página corporativo** en todos los PDFs: `Liga de Tenis Tamanaco · Gestión de Torneos de Tenis Amateur · Página X de Y`.

### Excluido (Out of Scope)
- Cambios en base de datos (`sql/` — se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**).
- Eliminación de indicadores internos (`Límite de Crédito`, `Al día`/`Moroso`, `Activa`/`Suspendida`/`Cerrada`) en las vistas administrativas del backoffice (solo se ocultan en el **PDF** entregado al jugador; el backoffice conserva su gestión operativa).
- Reemplazo de `"Club Tamanaco"` fuera del módulo de Finanzas/Perfil y documentos PDF.
- Envío automático de PDFs por correo electrónico.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | Descargar Reporte de Cargos PDF, Reporte de Pagos PDF y Estado de Cuenta PDF de cualquier jugador con selector de período (`payments:read`) | Excel y CSV eliminados (`400 Bad Request`) |
| `STAFF` | Solo lectura y descarga de Reporte de Cargos PDF, Reporte de Pagos PDF y Estado de Cuenta PDF (`payments:read`) | Sin permisos de escritura |
| `PLAYER` | Seleccionar período y descargar únicamente su propio Estado de Cuenta PDF desde `/my-profile` (`payments:read_self`) | Aislamiento anti-IDOR (`400` ante inyección `playerKey`/`accountKey`, `403` en rutas administrativas) |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN`, `STAFF` o `PLAYER`, quiero descargar documentos únicamente en **PDF** profesional con el logo y nombre de **Liga de Tenis Tamanaco**, para compartir comprobantes claros y consistentes sin archivos de hoja de cálculo innecesarios.
- **HU-2**: Como `ADMIN` o `STAFF`, quiero seleccionar el período (*Mes actual*, *Últimos 30 días*, *Año actual*, *Histórico completo* o fechas personalizadas) desde `AccountDetails`, para generar estados de cuenta acotados al rango solicitado.
- **HU-3**: Como `PLAYER`, quiero seleccionar fácilmente el período de mi estado de cuenta en `/my-profile` y ver un resumen limpio (sin estado de cuenta, morosidad ni límite de crédito), para entender claramente cuánto debo o tengo a favor.
- **HU-4**: Como lector del PDF de Estado de Cuenta, quiero ver **Detalle de Cargos**, **Pagos Aplicados** (incluyendo divisa original y tasa de 4 decimales) y **Movimientos Cronológicos** en tablas bien alineadas con totales y encabezados repetibles.
- **HU-5**: Como `ADMIN` o `STAFF`, quiero descargar en PDF los reportes filtrados de **Historial de Cargos** e **Historial de Pagos** con la misma línea visual institucional.

## 5. Reglas de Negocio
1. **RN-1 (Exclusivamente PDF)**: Los 4 endpoints de exportación solo devuelven `application/pdf` (`Cache-Control: no-store`, `Content-Disposition: attachment`). Solicitar `?format=csv`, `?format=xlsx` o cualquier valor distinto de `pdf` devuelve `400 Bad Request`. Se retiran `exceljs`, `csv.util.ts` y todos los botones Excel/CSV en la UI.
2. **RN-2 (Identidad oficial y logo)**: Todos los PDFs muestran el sello circular `logo-tamanaco-sin-fuego.png` y la denominación **`Liga de Tenis Tamanaco`**. Las pantallas de Finanzas y Perfil reemplazan `"Club Tamanaco"` por `"Liga de Tenis Tamanaco"` (incluyendo el valor por defecto del campo `receptor` en formularios de pago).
3. **RN-3 (Privacidad / limpieza en PDF de Estado de Cuenta)**: Queda prohibido incluir en el PDF del estado de cuenta `Activa`, `Suspendida`, `Cerrada`, `Al día`, `Moroso`, `Límite de Crédito`, `Crédito Disponible` o el texto `"Club Tamanaco"` como club por defecto.
4. **RN-4 (Resumen financiero de 4 indicadores)**: El PDF de Estado de Cuenta muestra únicamente: `Saldo Anterior`, `Cargos del Período`, `Pagos del Período` y `Saldo Final` (etiquetado según signo: `Saldo a favor` si `> 0`, `Por pagar` si `< 0`, `Cuenta saldada` si `=== 0`).
5. **RN-5 (Selector de período)**: Tanto `AccountDetails` como `PlayerSelfProfile` permiten elegir `fromDate` y `toDate` más 4 accesos rápidos (*Mes actual*, *Últimos 30 días*, *Año actual*, *Histórico completo*) y envían el rango al generar/descargar el PDF.
6. **RN-6 (Diagramación tabular y paginación)**: Todas las secciones tabulares usan cabeceras estilizadas que se repiten en saltos de página, filas alternas zebra, columnas numéricas alineadas a la derecha, soporte exacto de pagos multi-divisa (`SPEC-026`: `originalAmount`, `badge`, `bolivarExchange` con 4 dec. en `VES`/`EUR`, `paymentAmount` en `USD`) y filas de totales.
7. **RN-7 (Límites y estados vacíos)**: Los reportes PDF conservan el límite máximo de `10.000` registros (`400 Bad Request` si se supera) y generan un PDF válido con mensaje claro de estado vacío cuando el período filtrado tiene 0 registros.
8. **RN-8 (Aislamiento anti-IDOR inalterado)**: `/finances/my-account/statement/export` sigue derivando `playerKey`/`accountKey` exclusivamente de `@CurrentUser()` y rechaza parámetros no autorizados con `400 Bad Request` vía `forbidNonWhitelisted`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Estado de Cuenta PDF con período desde `AccountDetails`
- **Given** un `ADMIN` o `STAFF` visualizando una cuenta en `AccountDetails`.
- **When** selecciona el atajo *Mes actual* (o un rango `fromDate`/`toDate`) y pulsa **Descargar PDF**.
- **Then** el backend responde `200 OK` (`application/pdf`), el PDF incluye el logo circular `logo-tamanaco-sin-fuego.png`, el título `Liga de Tenis Tamanaco`, el período seleccionado, los 4 indicadores limpios y las 3 tablas formateadas.

### Escenario 2: Estado de Cuenta PDF con período desde `/my-profile` (`PLAYER`)
- **Given** un `PLAYER` autenticado en `/my-profile`.
- **When** elige un período (*Últimos 30 días*, *Año actual*, etc.), aplica el filtro y descarga el PDF.
- **Then** el estado de cuenta en pantalla y el PDF descargado contienen únicamente movimientos propios dentro del período seleccionado, sin aceptar `playerKey` ni `accountKey` en query (`400` si se inyectan).

### Escenario 3: Rechazo de Excel y CSV (`400 Bad Request`)
- **Given** cualquiera de los 4 endpoints de exportación (`/charges/export`, `/payments/export`, `/finances/my-account/statement/export`, `/finances/accounts/:accountKey/statement/export`).
- **When** un cliente solicita `?format=csv` o `?format=xlsx`.
- **Then** la API responde `400 Bad Request` y no existen botones CSV ni Excel en la interfaz web.

### Escenario 4: Ausencia de datos internos en el PDF de Estado de Cuenta
- **Given** una cuenta con estado `SUSPENDED`, `creditLimit: 50` y condición `Moroso`.
- **When** se genera su PDF de Estado de Cuenta.
- **Then** el PDF **no** contiene las palabras `Suspendida`, `Activa`, `Cerrada`, `Moroso`, `Al día`, `Límite de Crédito`, `Crédito Disponible` ni `Club Tamanaco`.

### Escenario 5: Tablas profesionales multi-divisa y paginación
- **Given** un período con cargos (incluyendo uno `CANCELLED`), pagos en `USD`, `VES` y `EUR` (tasas de 4 decimales) y suficientes filas para exceder 1 página.
- **When** se genera el PDF de Estado de Cuenta.
- **Then** las secciones *Detalle de Cargos*, *Pagos Aplicados* y *Movimientos Cronológicos* se renderizan en tablas reales con cabeceras repetidas al cambiar de página, tasas a 4 decimales en `VES`/`EUR`, exclusión de anulados en el total neto de cargos y numeración `Página X de Y`.

### Escenario 6: Reportes PDF de backoffice (Cargos y Pagos)
- **Given** un `ADMIN` o `STAFF` en `ManageCharges` o `ManagePayments` con filtros aplicados (ej. `origin=doubles` o `badge=VES`).
- **When** pulsa **Exportar PDF**.
- **Then** se descarga un PDF válido con el logo y branding `Liga de Tenis Tamanaco`, resumen de filtros aplicados, tabla formateada y fila de totales acorde al filtro.

### Escenario 7: Estado vacío y límite de filas
- **Given** un período sin registros en la cuenta o en el backoffice.
- **When** se descarga el PDF.
- **Then** se genera un PDF válido (`200 OK`) indicando que no hay registros en el período seleccionado; y si la consulta excede `10.000` registros, responde `400 Bad Request`.

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: sin cambios (39 tablas, 56 FKs, 26 permisos RBAC).
- **Backend (`api-tamanaco/`)**:
  - Nuevo asset `src/assets/logos/logo-tamanaco-sin-fuego.png` y configuración en `nest-cli.json`.
  - `package.json` / `package-lock.json` (remover `exceljs`).
  - Eliminar `src/payments/utils/csv.util.ts` y `csv.util.spec.ts`.
  - Actualizar DTOs (`charges-query.dto.ts`, `payments-query.dto.ts`, `statement-query.dto.ts`), `finances-export.service.ts` (solo PDF con `pdfkit`), `statement-export.service.ts` (rediseño completo con logo, 4 KPIs y 3 tablas), controladores (`charges`, `payments`, `finances-accounts`) y tests Jest/E2E.
- **Frontend (`front-tamanaco/`)**:
  - `finances.service.ts` (solo descarga PDF).
  - `account-details.{ts,html,css}` (selector de período con atajos, quitar botones CSV/XLSX, dejar solo **Estado PDF** + textos `Liga de Tenis Tamanaco`).
  - `player-self-profile.{ts,html}` (atajos de período, quitar botón CSV, textos `Liga de Tenis Tamanaco`).
  - `manage-charges.{ts,html}` y `manage-payments.{ts,html}` (reemplazar botones CSV/Excel por **Exportar PDF**, receptor por defecto `Liga de Tenis Tamanaco`).
  - Pruebas Vitest actualizadas.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner (Cargos/Pagos también en PDF, logo circular sin flama `logo-tamanaco-sin-fuego.png`, alcance de `"Liga de Tenis Tamanaco"` en PDFs y pantallas de Finanzas/Perfil).
- [x] Sincronizado con Notion (https://app.notion.com/p/44239948fd448132bb23f06a185b3ba1?pvs=204).
- [x] **Aprobado por el usuario (Gate 1)** (2026-12-26).
