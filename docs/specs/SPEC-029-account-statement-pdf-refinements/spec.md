# [SPEC-029] Ajustes de Formato y Contenido del PDF de Relación de Cuenta

- **Estado**: `Listo para Despliegue` *(Verificación paralela y SQA en verde el 2026-12-26; pendiente Gate 3)*
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd44811d9a18ee0cbc97cf0b?pvs=204
- **Rama objetivo**: `feature/SPEC-029-account-statement-pdf-refinements`

---

## 1. Problema y Objetivo
Sobre el diseño base de reportes PDF establecido en `SPEC-027` (`ADR-0006`), se requieren **12 ajustes puntuales de formato y contenido** en el PDF del estado de cuenta (`StatementExportService`) y en la estructura compartida de encabezado y pie de página (`pdf-layout.util.ts`) para todos los PDFs financieros:

- Simplificar el encabezado institucional eliminando el texto superior (`"Liga de Tenis Tamanaco"` / `"Gestión de Torneos de Tenis Amateur"`), invertir las posiciones (título, período y emisión a la izquierda; logo oficial maximizado arriba a la derecha) y unificar el pie de página como `"Tamanaco Asociación Deportiva · Gestión de Torneos de Tenis · Página X de Y"` en los **3 PDFs financieros** (Relación de Cuenta + Reportes de Cargos y Pagos del backoffice).
- Renombrar el documento y archivo descargado a **`RELACIÓN DE CUENTA`** (`relacion-cuenta-<accountNumber>-<YYYY-MM-DD>.pdf`).
- Sustituir en la tarjeta del jugador la lista de clubes por sus datos de contacto reales (**teléfono** y **correo electrónico**), sin exponer datos internos.
- Clarificar la lectura monetaria en **`USDT`** sin signo `$` en tarjetas KPI y tablas de Relación de Cuenta, ajustar la codificación cromática de los KPIs (**Cargos del Período** en rojo, **Pagos del Período** en verde, **Saldo Final** en azul), reordenar las tablas (**Movimientos Cronológicos** primero), renombrar las secciones (**`Asignaciones`** y **`Pagos aplicados`**) y retirar las referencias técnicas internas (`#paymentKey` y columna `Referencia`).

## 2. Alcance
### Incluido (In Scope)
1. **Diseño base intacto (`SPEC-027`)**: conservar exactamente la misma estética, paleta (`PDF_COLORS`), tarjetas redondeadas, tipografía (`Helvetica` / `Helvetica-Bold`), bordes y diagramación general actual.
2. **Encabezado unificado en todos los PDFs financieros** (`drawLeagueHeader` en `api-tamanaco/src/payments/utils/pdf-layout.util.ts`):
   - Aplica a **Relación de Cuenta**, **Reporte de Cargos del Backoffice** y **Reporte de Pagos del Backoffice**.
   - Eliminar del encabezado los textos `"Liga de Tenis Tamanaco"` y `"Gestión de Torneos de Tenis Amateur"`.
   - Invertir posiciones: bloque de texto (**título**, **período** y **fecha de emisión**) alineado a la **izquierda**, y el logo oficial (`logo-tamanaco-sin-fuego.png`) **maximizado arriba a la derecha** sin romper márgenes ni proporciones.
3. **Renombrado del documento y archivo**:
   - Cambiar el título `"ESTADO DE CUENTA"` por **`"RELACIÓN DE CUENTA"`**.
   - Actualizar el nombre de archivo sugerido a **`relacion-cuenta-<accountNumber>-<YYYY-MM-DD>.pdf`**.
4. **Tarjeta de información del jugador (contacto en lugar de clubes)**:
   - Quitar la lista de clubes de la tarjeta del titular en Relación de Cuenta.
   - Mostrar el **número de teléfono** y el **correo electrónico** del jugador.
   - Cargar las relaciones `player.phones` y `player.emails` en `AccountRepository.findDetailById` y `AccountRepository.findDetailByPlayerKey`, mapeándolas en `PlayerBriefDto` vía `mapPlayerBrief` sin exponer datos internos (ni `statusAccount`, ni `delinquencyStatus`, ni `creditLimit`, ni `availableCredit`).
5. **Colores y formato de las 4 tarjetas KPI del Resumen del Período**:
   - **Cargos del Período**: en **rojo** (`PDF_COLORS.red`).
   - **Pagos del Período**: en **verde** (`PDF_COLORS.green`).
   - **Saldo Final**: en **azul** (`PDF_COLORS.royal`).
   - Quitar el signo `$` en las **4 tarjetas KPI del resumen** y expresar los montos en **`USDT`** (ej. `50.00 USDT`).
6. **Montos en tablas sin signo `$` y con unidad `(USDT)` en cabecera**:
   - Quitar todos los signos `$` de las celdas numéricas en las 3 tablas de Relación de Cuenta y colocar **`(USDT)`** en el encabezado de cada columna monetaria correspondiente:
     - En **Asignaciones**: `Monto (USDT)`, `Abonado (USDT)`, `Pendiente (USDT)`.
     - En **Pagos aplicados**: `Abonado (USDT)`.
     - En **Movimientos Cronológicos**: `Débito (USDT)`, `Crédito (USDT)`, `Saldo (USDT)`.
   - En **Pagos aplicados**, quitar también `$` en la columna **`Recibido`** cuando `badge === 'USD'` (ej. `50.00 (USD)`) y en la columna **`Aplicación / Destino`** (expresando montos en `USDT`, ej. `50.00 USDT`), conservando `Bs.` y `€` para `VES` y `EUR`.
7. **Orden de las tablas en Relación de Cuenta**:
   - 1º **`Movimientos Cronológicos`**
   - 2º **`Asignaciones`** (antes `"Detalle de Cargos del Período"`)
   - 3º **`Pagos aplicados`** (antes `"Pagos Aplicados del Período"`)
8. **Renombrado de secciones de cargos y pagos**:
   - `"Detalle de Cargos del Período"` → **`"Asignaciones"`**.
   - `"Pagos Aplicados del Período"` → **`"Pagos aplicados"`**.
9. **Eliminación de referencias en tablas**:
   - En **Pagos aplicados**: quitar la referencia (`#<paymentKey>`) y dejar únicamente la columna **`Método`** (`paymentMethodName ?? 'Pago'`).
   - En **Movimientos Cronológicos**: eliminar por completo la columna **`Referencia`** y redistribuir su ancho entre las columnas restantes (`Fecha`, `Concepto`, `Débito (USDT)`, `Crédito (USDT)`, `Saldo (USDT)`), manteniendo la suma exacta de `532pt`.
10. **Pie de página unificado en todos los PDFs financieros** (`drawLeagueFooters` en `pdf-layout.util.ts`):
    - Cambiar el texto a **`"Tamanaco Asociación Deportiva · Gestión de Torneos de Tenis · Página X de Y"`** en Relación de Cuenta, Reporte de Cargos y Reporte de Pagos.
11. **Pruebas automatizadas (Backend)**:
    - Actualizar pruebas Jest en `statement-export.service.spec.ts`, `finances-export.service.spec.ts` y `test/payments.e2e-spec.ts` (si aplica) para validar los nuevos textos, encabezados, footer, orden de tablas, contacto y ausencia de `$`/referencias.

### Excluido (Out of Scope)
- Cambios DDL, tablas, FKs o semillas en `sql/` (se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**).
- Cambios en `front-tamanaco/` (los endpoints de descarga mantienen el mismo contrato HTTP y leen el nombre de archivo vía header `Content-Disposition`).
- Cambios en la lógica contable de `FinancesLedgerService`, cálculos de saldos, conversión multi-divisa `SPEC-026` o reglas RBAC/anti-IDOR.
- Cambio de marca o eliminación de `$` en tablas internas de los reportes de backoffice (`FinancesExportService`) fuera del encabezado y pie de página compartidos.

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| `ADMIN` | Descargar Relación de Cuenta PDF de cualquier jugador y Reportes de Cargos/Pagos PDF (`payments:read`) | Sin cambios en permisos; solo formato PDF |
| `STAFF` | Solo lectura y descarga de Relación de Cuenta PDF y Reportes de Cargos/Pagos PDF (`payments:read`) | Sin permisos de escritura |
| `PLAYER` | Descargar únicamente su propia Relación de Cuenta PDF desde `/my-profile` (`payments:read_self`) | Aislamiento estricto anti-IDOR (`400` ante inyección `playerKey`/`accountKey`, `403` en rutas admin) |

## 4. Historias de Usuario
- **HU-1**: Como `ADMIN`, `STAFF` o `PLAYER`, quiero ver el encabezado institucional simplificado (título/período/emisión a la izquierda y logo maximizado a la derecha) y el pie de página `"Tamanaco Asociación Deportiva · Gestión de Torneos de Tenis"` en **todos los PDFs financieros**, para presentar documentos consistentes con la identidad actual.
- **HU-2**: Como `PLAYER` o lector de la Relación de Cuenta, quiero ver mi **teléfono** y **correo electrónico** en lugar de los clubes, y los KPIs del período diferenciados por color (Cargos en rojo, Pagos en verde, Saldo Final en azul) expresados en **`USDT`** sin signo `$`, para revisar rápidamente mis datos y mi situación.
- **HU-3**: Como lector de la Relación de Cuenta, quiero ver primero **Movimientos Cronológicos**, luego **Asignaciones** y finalmente **Pagos aplicados**, sin referencias internas (`#paymentKey` / columna `Referencia`) ni signos `$` en las celdas, con `(USDT)` en las cabeceras monetarias, para leer el documento con mayor claridad.
- **HU-4**: Como `ADMIN` o `STAFF`, quiero mantener intacta la estética base (`SPEC-027`) y la precisión numérica multi-divisa (`VES`/`EUR`/`USD` con tasas de 4 decimales), con pruebas automatizadas actualizadas que certifiquen cada ajuste.

## 5. Reglas de Negocio
1. **RN-1 (Estética base preservada)**: Se conserva intacta la paleta (`PDF_COLORS`), tipografía, bordes, zebra striping, cabeceras repetibles en saltos de página y diagramación general definida en `SPEC-027`.
2. **RN-2 (Encabezado invertido y logo maximizado — alcance global financiero)**: En **todos los PDFs financieros** (`StatementExportService` y `FinancesExportService` vía `drawLeagueHeader`), se eliminan `"Liga de Tenis Tamanaco"` y `"Gestión de Torneos de Tenis Amateur"`, el título + período + fecha de emisión se alinean a la izquierda y `logo-tamanaco-sin-fuego.png` se renderiza lo más grande posible arriba a la derecha sin romper márgenes ni proporciones.
3. **RN-3 (Título y nombre de archivo)**: El documento de estado de cuenta se titula **`"RELACIÓN DE CUENTA"`** y su descarga HTTP sugiere el archivo **`relacion-cuenta-<accountNumber>-<YYYY-MM-DD>.pdf`** en `Content-Disposition`.
4. **RN-4 (Posición del bloque de título)**: El bloque `RELACIÓN DE CUENTA` (o el título del reporte en backoffice), junto con el período y la fecha de emisión, se ubica siempre a la **izquierda** del encabezado; el logo se ubica arriba a la **derecha**.
5. **RN-5 (Tarjeta del titular con contacto y sin clubes)**: Se omiten los clubes de la tarjeta del jugador en Relación de Cuenta y se muestran en su lugar su **número de teléfono** y su **correo electrónico** (si están registrados). `AccountRepository.findDetailById` y `findDetailByPlayerKey` cargan `player.phones` y `player.emails`, mapeados en `PlayerBriefDto` sin exponer `statusAccount`, `delinquencyStatus`, `creditLimit` ni `availableCredit`.
6. **RN-6 (Colores y unidad `USDT` en las 4 tarjetas KPI)**:
   - **Saldo Anterior**: mantiene color semántico existente (rojo si negativo, verde si positivo, tinta si cero) y muestra valor en `USDT` sin `$`.
   - **Cargos del Período**: en **rojo** (`PDF_COLORS.red`), tanto acento como valor, en `USDT` sin `$`.
   - **Pagos del Período**: en **verde** (`PDF_COLORS.green`), tanto acento como valor, en `USDT` sin `$`.
   - **Saldo Final**: en **azul** (`PDF_COLORS.royal`), tanto acento como valor, en `USDT` sin `$` (conservando la etiqueta humana *Saldo a favor* / *Por pagar* / *Cuenta saldada*).
7. **RN-7 (Celdas sin `$` y cabeceras con `(USDT)`)**: Ninguna celda numérica de las 3 tablas de Relación de Cuenta incluye el signo `$`. Las cabeceras monetarias llevan `(USDT)`: `Monto (USDT)`, `Abonado (USDT)`, `Pendiente (USDT)`, `Débito (USDT)`, `Crédito (USDT)`, `Saldo (USDT)`. En **Pagos aplicados**, la columna `Recibido` omite `$` cuando `badge === 'USD'` (conservando `Bs.` para `VES` y `€` para `EUR`), y la columna `Aplicación / Destino` expresa los montos en `USDT` sin `$`.
8. **RN-8 (Orden de tablas)**: Las tablas de Relación de Cuenta se renderizan estrictamente en el orden: **1º `Movimientos Cronológicos`**, **2º `Asignaciones`**, **3º `Pagos aplicados`**.
9. **RN-9 (Renombrado de cargos)**: El título `"Detalle de Cargos del Período"` se reemplaza por **`"Asignaciones"`**.
10. **RN-10 (Renombrado de pagos)**: El título `"Pagos Aplicados del Período"` se reemplaza por **`"Pagos aplicados"`**.
11. **RN-11 (Eliminación de referencias en tablas)**:
    - En **Pagos aplicados**, se elimina la referencia `#<paymentKey>` y la columna pasa a llamarse **`Método`**, mostrando únicamente `paymentMethodName ?? 'Pago'`.
    - En **Movimientos Cronológicos**, se elimina completamente la columna **`Referencia`** y se redistribuye su ancho entre las columnas restantes manteniendo el ancho total de contenido (`532pt`).
12. **RN-12 (Pie de página unificado — alcance global financiero)**: En **todos los PDFs financieros** (`drawLeagueFooters`), el texto del footer pasa a ser **`"Tamanaco Asociación Deportiva · Gestión de Torneos de Tenis · Página X de Y"`**.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Encabezado invertido, logo maximizado y footer unificado en todos los PDFs financieros
- **Given** un usuario autorizado (`ADMIN` o `STAFF`) descarga la Relación de Cuenta, el Reporte de Cargos o el Reporte de Pagos en PDF
- **When** se inspecciona el contenido extraído y el layout de cada PDF
- **Then** ninguno de los 3 PDFs contiene `"Liga de Tenis Tamanaco"` ni `"Gestión de Torneos de Tenis Amateur"` en el encabezado; el título, período y emisión están a la izquierda; el logo `logo-tamanaco-sin-fuego.png` se dibuja maximizado arriba a la derecha sin invadir márgenes ni solapar texto; y el pie de página de cada hoja muestra `"Tamanaco Asociación Deportiva · Gestión de Torneos de Tenis · Página X de Y"`.

### Escenario 2: Título `RELACIÓN DE CUENTA` y nombre de archivo descargado
- **Given** un jugador o administrador solicita la exportación del estado de cuenta de la cuenta `100010`
- **When** `StatementExportService.exportStatement` genera el PDF
- **Then** el encabezado del PDF muestra **`RELACIÓN DE CUENTA`** (y no `"ESTADO DE CUENTA"`), y `filename` tiene el formato `relacion-cuenta-100010-YYYY-MM-DD.pdf`.

### Escenario 3: Tarjeta del jugador con teléfono y correo, sin clubes ni datos internos
- **Given** una cuenta cuyo jugador tiene teléfono y correo electrónico registrados y también pertenece a uno o más clubes
- **When** se genera el PDF de Relación de Cuenta
- **Then** la tarjeta del titular muestra el nombre, cédula (si existe), **teléfono**, **correo electrónico** y número de cuenta; **no** muestra los nombres de los clubes ni datos internos (`Activa`, `Suspendida`, `Cerrada`, `Al día`, `Moroso`, `Límite de Crédito`, `Crédito Disponible`).

### Escenario 4: Colores y formato `USDT` sin `$` en las 4 tarjetas KPI del Resumen del Período
- **Given** una Relación de Cuenta con movimientos y saldos en el período
- **When** se renderizan las 4 tarjetas KPI del resumen
- **Then** **Cargos del Período** usa color rojo (`PDF_COLORS.red`), **Pagos del Período** usa verde (`PDF_COLORS.green`), **Saldo Final** usa azul (`PDF_COLORS.royal`), y los 4 valores KPI se muestran sin `$` expresados en `USDT` (ej. `50.00 USDT`).

### Escenario 5: Orden de tablas y títulos actualizados
- **Given** una Relación de Cuenta generada en PDF
- **When** se lee el orden de aparición de las secciones en el documento
- **Then** aparece primero **`Movimientos Cronológicos`**, segundo **`Asignaciones`** y tercero **`Pagos aplicados`**; no aparecen los títulos antiguos `"Detalle de Cargos del Período"` ni `"Pagos Aplicados del Período"`.

### Escenario 6: Eliminación de referencias, cero signos `$` en tablas y cabeceras `(USDT)` con multi-divisa
- **Given** una Relación de Cuenta con cargos, un pago en `USD`, un pago en `VES` y un pago en `EUR`
- **When** se generan las 3 tablas del PDF
- **Then** no existe ningún signo `$` en celdas ni KPIs de Relación de Cuenta; las columnas monetarias muestran `(USDT)` en sus cabeceras (`Monto (USDT)`, `Abonado (USDT)`, `Pendiente (USDT)`, `Débito (USDT)`, `Crédito (USDT)`, `Saldo (USDT)`); en **Pagos aplicados**, `Método` no incluye `#<paymentKey>`, `Recibido` muestra el monto sin `$` para `USD` (manteniendo `Bs.` y `€` para `VES`/`EUR`) y `Aplicación / Destino` usa `USDT`; y en **Movimientos Cronológicos** no existe la columna `Referencia`.

### Escenario 7: Preservación de RBAC y aislamiento anti-IDOR
- **Given** un usuario `PLAYER` autenticado intenta descargar la Relación de Cuenta de otra cuenta o inyectar `playerKey`/`accountKey`
- **When** invoca `/finances/my-account/statement/export` o `/finances/accounts/:accountKey/statement/export`
- **Then** la API mantiene intactas las protecciones de seguridad (`400 Bad Request` ante parámetros prohibidos y `403 Forbidden` en endpoints administrativos).

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: **Sin cambios** (se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**).
- **Backend (`api-tamanaco/`)**:
  - `src/payments/interfaces/finance.interfaces.ts` (extender `PlayerBriefDto` con campos opcionales/limpios de contacto si aplica — a definir en Diseño).
  - `src/payments/repositories/account.repository.ts` (cargar relaciones `player.phones` y `player.emails` en `findDetailById` y `findDetailByPlayerKey`).
  - `src/payments/utils/finance-mapper.util.ts` (mapear teléfono y correo en `mapPlayerBrief`).
  - `src/payments/utils/pdf-layout.util.ts` (`drawLeagueHeader` invertido con logo maximizado sin texto institucional, `drawLeagueFooters` con nuevo texto, helper de formato sin `$` si aplica).
  - `src/payments/services/statement-export.service.ts` (los cambios de título, archivo, tarjeta contacto, KPIs, orden, renombrados, columnas sin referencia/sin `$` con `(USDT)`).
  - `src/payments/services/statement-export.service.spec.ts`, `src/payments/services/finances-export.service.spec.ts` y `test/payments.e2e-spec.ts` (si aplica).
- **Frontend (`front-tamanaco/`)**: **Sin cambios** (consume los endpoints y descarga el nombre de archivo provisto por `Content-Disposition`).

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] Todas las ambigüedades resueltas con el Product Owner:
  1. Encabezado y footer unificados en **todos los PDFs financieros** (Relación de Cuenta + Reportes de Cargos y Pagos del backoffice).
  2. Signo `$` removido también en las **4 tarjetas KPI del resumen** de Relación de Cuenta, expresadas en `USDT` (ej. `50.00 USDT`).
  3. En **Pagos aplicados**, `$` removido también en `Recibido` (para `USD`) y en `Aplicación / Destino` (usando `USDT`), conservando `Bs.` y `€` para `VES`/`EUR`.
- [x] Sincronizado con Notion: https://app.notion.com/p/44239948fd44811d9a18ee0cbc97cf0b?pvs=204 *(Nota: la propiedad de texto `Spec en Git` quedó pendiente de setear manualmente por quirk de validación MCP en nombres con espacios; la ruta exacta consta en el cuerpo de la página).*
- [x] **Aprobado por el usuario (Gate 1)**.
