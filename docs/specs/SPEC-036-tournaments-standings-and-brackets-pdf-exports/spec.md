# [SPEC-036] Exportación a PDF Institucional de Tablas de Posiciones, Tabla General y Llaves de Eliminación Directa

- **Estado**: `Aprobado` (Gate 1 aprobado el 2026-12-28)
- **Fecha**: 2026-12-28
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44539948fd4481c186f8de95a8f1621e?pvs=204 *(Nota: la propiedad de texto `Spec en Git` se omitió por quirk de validación MCP en nombres con espacios; la ruta exacta consta en el cuerpo de la página).*
- **Rama objetivo**: `feature/SPEC-036-tournaments-standings-and-brackets-pdf-exports`
- **Secuencia**: SPEC 3 de 3 (`SPEC-034` → `SPEC-035` → `SPEC-036`)
- **Dependencias**: `SPEC-034` (`primaryColor` del torneo y estabilidad Dobles) y `SPEC-035` (`StandingsService.getGlobalStandings()`)

---

## 1. Problema y Objetivo

Los organizadores y jugadores del Club Tamanaco necesitan compartir, publicar e imprimir en cartelera o WhatsApp los resultados oficiales de un torneo: **tablas de posiciones de grupos**, la **Tabla General del Torneo** y las **llaves de eliminación directa**. Actualmente la única forma de compartirlos es mediante capturas de pantalla del navegador.

**Objetivo**: Reutilizar la infraestructura **`pdfkit@0.17.2` + `pdf-layout.util.ts`** (`SPEC-027`/`SPEC-029`) con la identidad institucional **`Tamanaco Asociación Deportiva`** y acentos con el `primaryColor` del torneo para generar PDFs limpios, paginados, descargables directamente desde Backoffice y desde `/my-profile` (solo torneos donde el jugador esté inscrito).

## 2. Alcance

### Incluido (In Scope)

1. **Identidad institucional en PDF (sin dependencias nativas nuevas)**:
   - Reutilizar `drawLeagueHeader`, `drawPdfTable`, `drawLeagueFooters`, `sanitizeDownloadFilename` y el sello PNG oficial `logo-tamanaco-sin-fuego.png` de `api-tamanaco/src/payments/utils/pdf-layout.util.ts`.
   - Aplicar el **`primaryColor` del torneo** (`SPEC-034`) como color de acento en barras divisoras, encabezados de tabla y resaltados de ganador (validando contraste automático de texto sobre `primaryColor` para que no queden letras ilegibles con colores claros).
   - **No** se incrustan imágenes WebP desde NOS dentro de `pdfkit` (restricción nativa PNG/JPEG de `pdfkit` confirmada en análisis; evita agregar dependencias nativas como `sharp` en Cloud Run).
   - Pie de página institucional unificado con numeración `Página X de Y`.

2. **3 tipos de exportación PDF**:
   - **PDF de Tablas de Posiciones por fase/grupo** (`GET /tournaments/:tourKey/stages/:stageKey/standings/export`):
     - Orientación *Letter* (horizontal o vertical según diseño) con nombre del torneo, categoría, modalidad (`Singles`/`Dobles`), nombre de la fase, fecha de emisión, resumen de reglas/desempates aplicados (`appliedTiebreakers`) y una tabla limpia por cada grupo (indicando clasificados y mejores 2dos/3ros si aplica).
   - **PDF de Tabla General del Torneo** (`GET /tournaments/:tourKey/global-standings/export`):
     - Reutiliza `StandingsService.getGlobalStandings()` (`SPEC-035`), aceptando `stageKey` y `normalizeByPlayed`.
     - Incluye columnas `#`, `Participante`, `Grupo`, `Pos. Grupo`, `PJ`, `G-P`, `Sets`, `Games`, `Pts` (y `Pts/PJ` cuando `normalizeByPlayed=true`), más leyenda de reglas/desempates aplicados.
   - **PDF de Llave de Eliminación Directa** (`GET /tournaments/:tourKey/stages/:stageKey/bracket/export`):
     - Orientación **`LETTER` Landscape** con **renderizado vectorial `pdfkit`**: cajas de partido redondeadas, etiquetas de ronda (`Ronda 1`, `Octavos`, `Cuartos`, `Semifinales`, `Final`, `3er Puesto`), *seed*, nombre completo de jugador o pareja en **Dobles**, resultados de sets (incl. tie-break y super tie-break), etiquetas `BYE` / `WO` / `RET`, resaltado visual del ganador y **conectores ortogonales** limpios entre rondas.
     - Paginación controlada para cuadros grandes (ej. 32 o 64 participantes) sin truncar nombres ni superponer nodos.

3. **Descarga segura en Frontend (`front-tamanaco/`)**:
   - Reutilizar `triggerBlobDownload` y `extractBlobErrorMessage` existentes (o extraer a `shared/utils/` si Diseño lo recomienda) con `responseType: 'blob'`, `observe: 'response'` y lectura de `Content-Disposition` (ya expuesto en CORS).
   - Botones de descarga con icono `<app-icon name="download" />`, estado de carga y `ToastService` en:
     - `groups-board` → **Exportar Tablas PDF**.
     - `global-standings-table` → **Exportar Tabla General PDF**.
     - `bracket-tree-svg` / `tournament-workspace` → **Exportar Llave PDF**.
     - `player-self-profile` (*Mis Torneos*) → botones de descarga solo lectura para los torneos donde el `PLAYER` esté inscrito.

4. **RBAC y aislamiento Anti-IDOR para `PLAYER`**:
   - **`ADMIN`/`STAFF`**: permiso `tournaments:read` sobre cualquier torneo.
   - **`PLAYER`**: permiso `tournaments:read_self` mediante rutas dedicadas `GET /tournaments/my-tournaments/:tourKey/...` (declaradas **antes** de `:id` en `TournamentsController` o en controlador dedicado), donde el servidor verifica estrictamente desde `@CurrentUser()` que `user.playerKey` tenga una `Participation` en `:tourKey` (Singles o dentro de una pareja Dobles); si no está inscrito, responde **`403 Forbidden`**.

### Excluido (Out of Scope)

- Exportaciones en CSV o Excel (alineado con política PDF-only de `SPEC-027`).
- Incrustación de imágenes WebP desde NOS (`logo`, `banner`, `sponsorImage`) dentro del PDF o adición de librerías nativas (`sharp`, `puppeteer`, `chromium`).
- Generación de PDFs de horarios/canchas (`PitchMatch`).
- Almacenamiento persistente de PDFs en NOS (generación bajo demanda en memoria y streaming directo como en Finanzas).

## 3. Actores y Permisos (RBAC)

No se requieren nuevos permisos RBAC (se mantienen los **28 permisos existentes**).

| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| **`ADMIN`** | Exportar PDF de tablas por fase, Tabla General y llaves de cualquier torneo (`tournaments:read`) | — |
| **`STAFF`** | Mismas facultades de exportación que `ADMIN` (`tournaments:read`) | — |
| **`PLAYER`** | Exportar PDF de tablas de grupo y llaves **únicamente de los torneos en los que esté inscrito** (`tournaments:read_self` vía `/tournaments/my-tournaments/:tourKey/...`) | `403 Forbidden` en rutas administrativas o si solicita un torneo ajeno (Anti-IDOR) |
| **No autenticado** | Ninguna | `401 Unauthorized` |

## 4. Historias de Usuario

- **HU-1**: Como `ADMIN` o `STAFF`, quiero descargar el PDF institucional de las tablas de posiciones de una fase de grupos (con reglas de desempate visibles y colores del torneo), para publicarlo o imprimirlo en el club.
- **HU-2**: Como `ADMIN` o `STAFF`, quiero descargar el PDF de la **Tabla General del Torneo**, para compartir o revisar fuera de línea la clasificación global antes de definir cruces manuales.
- **HU-3**: Como `ADMIN` o `STAFF`, quiero descargar un PDF *Landscape* claro y legible de la **Llave de Eliminación Directa** (Singles o Dobles) con conectores, seeds, sets y ganadores, incluso en cuadros de 16/32 jugadores.
- **HU-4**: Como `PLAYER`, quiero descargar desde `/my-profile` (*Mis Torneos*) el PDF de la tabla de grupos o de la llave de **mi torneo** sin poder acceder a torneos en los que no participo.

## 5. Reglas de Negocio

1. **RN-1 (Solo PDF y cabeceras HTTP)**: Todos los endpoints de exportación retornan estrictamente `Content-Type: application/pdf` y `Content-Disposition: attachment; filename="<nombre-sanitizado>.pdf"`, usando `sanitizeDownloadFilename()`.
2. **RN-2 (Nombres de archivo claros)**:
   - Tablas por fase: `tablas-<slug-torneo>-<slug-fase>-<YYYY-MM-DD>.pdf`.
   - Tabla General: `tabla-general-<slug-torneo>-<YYYY-MM-DD>.pdf`.
   - Llave: `llave-<slug-torneo>-<slug-fase>-<YYYY-MM-DD>.pdf`.
3. **RN-3 (Identidad visual y contraste en PDF)**: El encabezado muestra el sello PNG oficial `logo-tamanaco-sin-fuego.png` y usa `tournament.primaryColor` (fallback `#041162` si por algún motivo no estuviera definido) como acento. El texto sobre fondos coloreados con `primaryColor` calcula automáticamente blanco (`#FFFFFF`) o tinta oscura (`#0F172A`) para garantizar legibilidad.
4. **RN-4 (Validación de formato de fase para exportación)**:
   - `standings/export` aplica a fases `ROUND_ROBIN` o `SWISS` (retorna `400 Bad Request` para otros formatos o `404` si no pertenece al torneo).
   - `bracket/export` aplica a fases `SINGLE_ELIMINATION`, `DOUBLE_ELIMINATION` o `CUSTOM` con partidos generados (retorna `400 Bad Request` si es `ROUND_ROBIN`/`SWISS` o si aún no hay partidos, y `404` si no pertenece al torneo).
5. **RN-5 (Anti-IDOR estricto para `PLAYER`)**: En las rutas `/tournaments/my-tournaments/:tourKey/...`, el servidor verifica que `user.playerKey != null` y que exista una fila `Participation` del jugador (directa en Singles o vía `PlayerDouble` en Dobles) en `:tourKey`. No se acepta ningún `playerKey` por query/body/header. Si no cumple, responde **`403 Forbidden`**.
6. **RN-6 (Escalabilidad de llaves grandes)**: El renderizado vectorial de brackets en `pdfkit` debe soportar cuadros pequeños (`2..8`), medianos (`16`) y grandes (`32+`) dividiendo en páginas/bloques verticales o por mitad de cuadro (y hoja adicional para 3er puesto o consolación en `DOUBLE_ELIMINATION`) sin superposición ni recorte de texto.
7. **RN-7 (Respeto de SSR en Frontend)**: Las descargas se ejecutan únicamente ante acción del usuario en navegador (`triggerBlobDownload`).
8. **RN-8 (Sin `pdfkit` WebP ni dependencias nativas nuevas)**: El paquete `api-tamanaco/package.json` no incorpora `sharp`, `canvas` ni `puppeteer`; únicamente reutiliza `pdfkit@0.17.2`.

## 6. Criterios de Aceptación (Given / When / Then)

### Escenario 1: Exportación PDF de tablas de posiciones por fase
- **Given** un `ADMIN` o `STAFF` en una fase `ROUND_ROBIN` con grupos y partidos jugados en un torneo con `primaryColor: '#1E40AF'`
- **When** pulsa **Exportar Tablas PDF** (`GET /tournaments/:tourKey/stages/:stageKey/standings/export`)
- **Then** recibe `200 OK` con `Content-Type: application/pdf`, `Content-Disposition` con nombre `tablas-*.pdf`, encabezado con sello PNG oficial de `Tamanaco Asociación Deportiva`, acentos `#1E40AF`, todas las tablas por grupo y footer `Página X de Y`.

### Escenario 2: Exportación PDF de Tabla General del Torneo
- **Given** un torneo con múltiples grupos y `normalizeByPlayed=true`
- **When** el organizador pulsa **Exportar Tabla General PDF** (`GET /tournaments/:tourKey/global-standings/export?normalizeByPlayed=true`)
- **Then** recibe un PDF válido (`%PDF-`) conteniendo una sola tabla ordenada según las reglas configuradas, incluyendo columnas `Grupo`, `Pos. Grupo` y `Pts/PJ`.

### Escenario 3: Exportación PDF de llave de Eliminación Directa (Singles y Dobles)
- **Given** una llave `SINGLE_ELIMINATION` de 8 o 16 participantes en modalidad `DOUBLES` con partidos `COMPLETED`, `BYE` y `WALKOVER`
- **When** el organizador pulsa **Exportar Llave PDF** (`GET /tournaments/:tourKey/stages/:stageKey/bracket/export`)
- **Then** recibe un PDF *Landscape* con conectores ortogonales, cajas de partido con nombres completos de ambas parejas, seeds, marcadores de sets/tie-break, etiquetas `BYE`/`WO` y ganador resaltado.

### Escenario 4: Contraste automático cuando `primaryColor` es claro
- **Given** un torneo con `primaryColor: '#FACC15'` (amarillo claro)
- **When** se genera cualquiera de los 3 PDFs
- **Then** el texto en encabezados de tabla con fondo `#FACC15` se renderiza en color oscuro (`#0F172A`), manteniéndose completamente legible.

### Escenario 5: Descarga segura de `PLAYER` en su propio torneo vs rechazo Anti-IDOR en torneo ajeno
- **Given** un usuario `PLAYER` inscrito en el torneo `T1` (en Dobles) y NO inscrito en `T2`
- **When** descarga el PDF de llave o tabla de `T1` vía `/tournaments/my-tournaments/T1/...` y luego intenta descargar el de `T2` vía `/tournaments/my-tournaments/T2/...`
- **Then** `T1` responde `200 OK` con `application/pdf` y `T2` responde `403 Forbidden`.

### Escenario 6: Rechazo `400` en formato incompatible o cuadro vacío
- **Given** una fase `SINGLE_ELIMINATION` sin partidos generados aún (o una fase `ROUND_ROBIN` consultada en `bracket/export`)
- **When** el organizador solicita el PDF de llave
- **Then** la API responde `400 Bad Request` con un mensaje descriptivo y la UI muestra el error claro sin descargar un archivo corrupto.

### Escenario 7: Protección RBAC de rutas de backoffice
- **Given** un usuario `PLAYER` intentando llamar `GET /tournaments/:tourKey/global-standings/export`
- **When** envía la petición con su JWT válido
- **Then** el backend responde `403 Forbidden`.

## 7. Impacto Estimado por Capa

- **BD (`sql/`)**: **sin cambios**.
- **Backend (`api-tamanaco/`)**:
  - `src/payments/utils/pdf-layout.util.ts`: pequeñas extensiones opcionales retrocompatibles (acentos dinámicos `accentColor`, helper de texto de contraste `pickReadableTextColor`).
  - `src/tournaments/services/tournaments-pdf-export.service.ts` (nuevo): generación de los 3 tipos de PDF reutilizando `StandingsService`, `StagesService`, `pdfkit` y `pdf-layout.util.ts`.
  - `src/tournaments/controllers/matches.controller.ts` y `tournaments.controller.ts`: endpoints de exportación para Backoffice (`tournaments:read`) y `/tournaments/my-tournaments/:tourKey/...` (`tournaments:read_self`, anti-IDOR).
  - Tests unitarios + integración HTTP (validación de `%PDF-`, `Content-Type`, `Content-Disposition`, `400`/`403`/`404`).
- **Frontend (`front-tamanaco/`)**:
  - `src/app/features/tournaments/services/tournaments.service.ts`: métodos `exportStageStandingsPdf`, `exportGlobalStandingsPdf`, `exportBracketPdf` y variantes `my-tournaments`.
  - Botones de descarga con `.ui-*`/`<app-icon name="download" />` en `groups-board`, `global-standings-table`, `bracket-tree-svg` / `tournament-workspace` y `player-self-profile`.

## 8. Preguntas Abiertas y Aprobación (Gate 1)

- [x] Todas las decisiones de negocio confirmadas con el Product Owner (`ADMIN`/`STAFF` + `PLAYER` solo en sus propios torneos, sello PNG oficial `Tamanaco Asociación Deportiva` + acentos `primaryColor`, sin `sharp` ni incrustación WebP en `pdfkit`).
- [x] Sincronizado con Notion (`Pendiente Gate 1`): https://app.notion.com/p/44539948fd4481c186f8de95a8f1621e?pvs=204
- [x] **Aprobado por el usuario (Gate 1)** para pasar a Equipo 2 (`team-2-design`).
