# ADR-0006: Arquitectura de Reportes Institucionales Exclusivamente en PDF (Liga de Tenis Tamanaco)

- **Fecha**: 2026-12-26
- **Estado**: `Propuesto`
- **Contexto / Spec**: `docs/specs/SPEC-027-pdf-only-league-reports-and-statement-redesign/`

## Contexto
`ADR-0004` (`SPEC-023..025`) introdujo exportaciones de backoffice en Excel (`exceljs`) y CSV (`csv.util.ts`) junto con un PDF básico de Estado de Cuenta que:
1. Usaba texto plano con la denominación errónea **`"Club Tamanaco"`** y sin logo (la organización es una liga amateur: **Liga de Tenis Tamanaco**).
2. Exponía datos internos del sistema al jugador (`Activa`/`Suspendida`/`Cerrada`, `Al día`/`Moroso`, `Límite de Crédito`, `Crédito Disponible`) y 8 KPIs repetitivos.
3. Renderizaba *Detalle de Cargos* y *Pagos Aplicados* como líneas de texto plano sin estructura tabular ni totales.
4. Mantenía dependencias (`exceljs`) y utilidades (`csv.util.ts` + mitigación CWE-1236) para formatos que el producto ya no desea ofrecer.

## Opciones Consideradas
1. **Mantener Excel/CSV y solo retocar el encabezado del PDF actual**:
   - *Ventajas*: menor cambio inmediato.
   - *Desventajas*: conserva dependencias innecesarias, incumple la directriz de solo PDF y no resuelve la presentación tabular ni la privacidad de datos internos.
2. **Estandarizar los 4 endpoints a exclusivamente PDF (`pdfkit`) con motor editorial compartido (`pdf-layout.util.ts`), logo oficial embebido vía `nest-cli.json` y separación estricta de datos internos (seleccionada)**:
   - *Ventajas*: elimina `exceljs` y `csv.util.ts`, garantiza identidad homogénea (**Liga de Tenis Tamanaco** + sello circular `logo-tamanaco-sin-fuego.png`) en Estado de Cuenta, Reporte de Cargos y Reporte de Pagos, protege los datos internos del backoffice y reutiliza el flujo autenticado `Blob` + anti-IDOR.
   - *Desventajas*: cambio de contrato en los endpoints de exportación (`?format=csv` y `?format=xlsx` pasan a devolver `400 Bad Request`), mitigado porque frontend y backend conviven en este monorepo.
3. **Generar PDFs desde el navegador (`window.print()` o headless browser)**:
   - *Ventajas*: reutiliza HTML/CSS.
   - *Desventajas*: salida inconsistente entre navegadores, no expone un contrato REST PDF estable y complica pruebas automatizadas.

## Decisión
Adoptar la **Opción 2**:

1. **Solo PDF en backend y frontend**:
   - Los 4 endpoints (`/charges/export`, `/payments/export`, `/finances/my-account/statement/export`, `/finances/accounts/:accountKey/statement/export`) aceptan `format=pdf` (opcional, defecto `'pdf'`) y rechazan cualquier otro formato con **`400 Bad Request`**.
   - Se desinstala `exceljs` y se eliminan `csv.util.ts` y `csv.util.spec.ts`.
   - `pdfkit@0.17.2` (build CJS estable ya validado en Jest y Node 22) queda como único motor documental.
2. **Motor editorial compartido (`api-tamanaco/src/payments/utils/pdf-layout.util.ts`)**:
   - Centraliza paleta institucional (Navy `#041162`, Royal `#1D4ED8`, Tenis `#84CC16`), encabezado con logo circular `52×52 pt`, fila de 4 tarjetas KPI, motor de tablas (`drawPdfTable`) con altura dinámica `heightOfString`, repetición de cabecera en saltos de página, filas zebra, totales y pie de página `Liga de Tenis Tamanaco · Gestión de Torneos de Tenis Amateur · Página X de Y`.
3. **Embebido seguro del logo en build y tests**:
   - Se copia `front-tamanaco/public/images/logos/logo-tamanaco-sin-fuego.png` a `api-tamanaco/src/assets/logos/logo-tamanaco-sin-fuego.png`.
   - Se declara `"assets": ["assets/**/*"]` en `api-tamanaco/nest-cli.json` (`compilerOptions`) para que exista tanto en `src/` (`ts-jest`) como en `dist/` (`nest build`).
4. **Separación de privacidad (Backoffice vs PDF de Estado de Cuenta)**:
   - El backoffice conserva `creditLimit`, `statusAccount` y `Al día`/`Moroso` en su gestión operativa.
   - El PDF de Estado de Cuenta **omite** por completo esos campos y presenta únicamente 4 tarjetas claras (`Saldo Anterior`, `Cargos del Período`, `Pagos del Período`, `Saldo Final` con etiqueta humana: *Saldo a favor* / *Por pagar* / *Cuenta saldada*).
5. **Verificación automatizada del contenido PDF sin dependencias nuevas**:
   - Las pruebas Jest descomprimen los streams `FlateDecode` del buffer PDF con `zlib.inflateSync` nativo de Node para afirmar la presencia de branding/tablas/tasas a 4 dec. y la **ausencia total** de términos internos prohibidos.

## Consecuencias
- **Positivas**:
  - Menor superficie de dependencias y mantenimiento (sin `exceljs` ni riesgos de *CSV Formula Injection*).
  - Documentos institucionales homogéneos, profesionales y fieles a **Liga de Tenis Tamanaco**.
  - Aislamiento estricto de datos internos respecto a lo que recibe el jugador.
- **Negativas / Trade-offs**:
  - Los consumidores externos no pueden descargar `.csv` ni `.xlsx` desde la API (comportamiento explícitamente solicitado).
- **Acciones requeridas**:
  - Aprobar **Gate 2** sobre `SPEC-027/design.md` y este ADR antes de implementar cambios en `api-tamanaco/` y `front-tamanaco/`.
