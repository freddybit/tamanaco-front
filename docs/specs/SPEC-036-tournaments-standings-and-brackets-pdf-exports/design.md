# [DESIGN-036] Diseño Técnico — Exportación a PDF Institucional de Tablas de Posiciones, Tabla General y Llaves de Eliminación Directa

- **Spec asociado**: `docs/specs/SPEC-036-tournaments-standings-and-brackets-pdf-exports/spec.md`
- **Estado**: `Aprobado (Gate 2 aprobado el 2026-12-29)`
- **Fecha**: 2026-12-29
- **Autor / Equipo**: Equipo 2 — Diseño y Arquitectura
- **ADRs relacionados**: `docs/adr/0003-tournaments-dag-engine-and-bracket-architecture.md`, `docs/adr/0004-finance-exports-and-anti-idor-statement-architecture.md`, `docs/adr/0006-pdf-only-league-reports-and-statement-redesign.md`, `docs/adr/0007-frontend-design-system-and-inline-lucide-icons.md` *(no se requiere un nuevo ADR)*
- **Rama objetivo (post Gate 2)**: `feature/SPEC-036-tournaments-standings-and-brackets-pdf-exports` *(desde `dev` tras merge de `SPEC-037`)*

---

## 1. Arquitectura General y Flujos

`SPEC-036` reutiliza íntegramente `pdfkit@0.17.2` + `api-tamanaco/src/payments/utils/pdf-layout.util.ts` (`SPEC-027`/`SPEC-029`) para emitir los **3 reportes PDF institucionales** de Torneos con la identidad **`Tamanaco Asociación Deportiva`** (`logo-tamanaco-sin-fuego.png`) y acentos dinámicos del `primaryColor` de cada torneo (`SPEC-034`), garantizando contraste automático WCAG y aislamiento **Anti-IDOR** para `PLAYER`.

- **0 cambios DDL**, **0 nuevos permisos RBAC** (se mantienen **40 tablas, 57 FKs, 28 permisos**).
- **0 nuevas dependencias npm** (sin `sharp`, `canvas`, `puppeteer` ni incrustación WebP desde NOS).

### Flujo 1 — Exportación PDF en Backoffice y Autoservicio Anti-IDOR (`PLAYER`)

```mermaid
sequenceDiagram
    participant U as "ADMIN / STAFF / PLAYER"
    participant UI as "Angular UI (Blob download)"
    participant API as "MatchesController / TournamentsController"
    participant Self as "TournamentsSelfService"
    participant PDF as "TournamentsPdfExportService"
    participant St as "StandingsService / StagesService"
    participant Lay as "pdf-layout.util.ts (pdfkit)"

    U->>UI: Click "Exportar ... PDF"
    alt Rol PLAYER (/my-profile)
        UI->>API: GET /tournaments/my-tournaments/:tourKey/.../export (Bearer JWT)
        API->>Self: assertPlayerEnrolledInTournament(user, tourKey)
        alt No inscrito (Singles o Dobles)
            Self-->>UI: 403 Forbidden (Anti-IDOR)
        end
    else Rol ADMIN / STAFF
        UI->>API: GET /tournaments/:tourKey/.../export (tournaments:read)
    end
    API->>PDF: exportStageStandingsPdf / exportGlobalStandingsPdf / exportBracketPdf
    PDF->>St: Consulta torneo, fase, posiciones o grafo de partidos
    PDF->>PDF: Valida formato y existencia de partidos (400 / 404)
    PDF->>Lay: Calcula contraste primaryColor + dibuja header PNG, tablas o llave vectorial y footer
    Lay-->>API: Buffer (%PDF-)
    API-->>UI: 200 OK · application/pdf · Content-Disposition · Cache-Control: no-store
    UI-->>U: Descarga directa vía triggerBlobDownload()
```

### Flujo 2 — Paginación y Renderizado Vectorial de Llaves Grandes (`LETTER` Landscape `792 × 612 pt`)

```mermaid
flowchart LR
    A["Matches de la fase"] --> B["Separar subgrafo Principal vs 3er Puesto / Consolación"]
    B --> C{"Cantidad partidos R1"}
    C -->|"<= 8 partidos (cuadro 2..16)"| D["1 página Landscape con árbol completo"]
    C -->|"> 8 partidos (cuadro 32+)"| E["Dividir en Mitad Superior (R1..QF) + Mitad Inferior (R1..QF) + Hoja Finales (SF/F)"]
    B -->|"Si hay 3er puesto / consolación"| F["Hoja adicional dedicada"]
    D --> G["Cajas redondeadas + seeds + Dobles + sets + BYE/WO/RET + conectores ortogonales"]
    E --> G
    F --> G
    G --> H["drawLeagueFooters (Página X de Y)"]
```

---

## 2. Diseño de Base de Datos (`sql/`)

- **Cambios en `sql/create.sql`, `sql/alter.sql`, `sql/drop.sql`, `sql/insert-*.sql`**: **ninguno**.
- **Totales vigentes**: **40 tablas, 57 FKs y 28 permisos RBAC**.

---

## 3. Contratos de API y Diseño Backend (`api-tamanaco/`)

### Extensiones retrocompatibles a `src/payments/utils/pdf-layout.util.ts`

Sin alterar ninguna firma existente para los reportes de Finanzas (`SPEC-027`/`SPEC-029`):

- `normalizePdfAccent(hex?: string | null): string` — valida `/^#[0-9A-Fa-f]{6}$/`, fallback `#041162` (`PDF_COLORS.navy`).
- `pickReadableTextColor(bgHex: string): '#FFFFFF' | '#0F172A'` — luminancia relativa WCAG 2.1 sobre `bgHex` (ej. `#1E40AF` → `#FFFFFF`, `#FACC15` → `#0F172A`, cumpliendo Escenario 4).
- `drawLeagueHeader(doc, options)`: acepta opcionales `accentColor?` y `secondaryAccentColor?` (default `navy` / `tennis`).
- `drawSectionHeading(doc, state, title, options?)`: acepta opcional `accentColor?` y `barColor?`.
- `drawPdfTable(doc, state, config)`: añade `headerBgColor?` en `PdfTableConfig`; cuando se provee, pinta el encabezado con `headerBgColor` y calcula automáticamente el color de texto con `pickReadableTextColor(headerBgColor)`.

### Nuevo helper puro `src/tournaments/utils/bracket-pdf-layout.util.ts`

Responsable de calcular coordenadas deterministas sin depender de `pdfkit` (100% testeable en Jest):

- **Área útil (`LETTER` Landscape `792 × 612 pt`, margen `28 pt`)**: ancho `736 pt`, `topY` bajo encabezado `~108 pt`, límite inferior `566 pt` (`~458 pt` de alto disponible).
- **Separación de subgrafos**:
  - `mainMatches`: llave principal de ganadores.
  - `thirdPlaceMatches`: partidos sin sucesor ni rama de ganadores conectados desde perdedores de semifinales (o `matchOrder` de 3er puesto).
  - `consolationMatches`: subgrafo alcanzado por `nextLoserMatchKey` en `DOUBLE_ELIMINATION`.
- **Paginación sin superposición (`MAX_R1_PER_PAGE = 8`)**:
  - Cuadros `2..16`: 1 hoja con todas las rondas (`R1`..`Final`).
  - Cuadros `32+`: se particiona por bloques contiguos de hasta `8` partidos de R1 (*Mitad Superior*, *Mitad Inferior*, etc.) con etiqueta de continuación en la última columna de cada bloque, más hoja final (*Semifinales y Final*).
  - Hoja adicional para *Partido por 3er Puesto* y/o *Cuadro de Consolación*.
- **Cálculo de dimensiones**: escala el ancho de caja (`nodeW`) según columnas visibles en la hoja (p. ej. `155–210 pt`) y distribuye el alto (`nodeH` entre `36–54 pt`) para alojar nombres completos de **parejas Dobles**, *seed*, marcador de sets/tie-break/super tie-break y estado (`BYE`/`WO`/`RET`), junto con polilíneas ortogonales (`[{ x, y }]`) hacia `nextWinnerSlot` (`1` arriba / `2` abajo).

### Nuevo servicio `src/tournaments/services/tournaments-pdf-export.service.ts`

Registrado en `TournamentsModule` (sin dependencias nuevas; reutiliza `TournamentRepository`, `StagesService`, `StandingsService`):

1. **`exportStageStandingsPdf(tourKey, stageKey): Promise<ExportFileResult>`**:
   - Verifica torneo (`404`) y fase (`404`). Valida `stage.format === 'ROUND_ROBIN' || 'SWISS'` (`400` en caso contrario, **RN-4**).
   - `LETTER` Portrait (`margin: 34`). Encabezado oficial (`logo-tamanaco-sin-fuego.png`) + título + categoría/modalidad/fase + acento `primaryColor`.
   - Bloque compacto con puntos (`V/D/WO+/WO-`) y `appliedTiebreakers` ordenados.
   - Una tabla `drawPdfTable()` por grupo (`#`, `Participante`, `PJ`, `G-P`, `Sets`, `Games`, `Pts`, `Estado`), resaltando clasificados (`Clasif.` / `M2°`) y empates (`Emp.`).
   - Archivo: `tablas-<slug-torneo>-<slug-fase>-<YYYY-MM-DD>.pdf` (`sanitizeDownloadFilename`).

2. **`exportGlobalStandingsPdf(tourKey, query: GlobalStandingsQueryDto): Promise<ExportFileResult>`**:
   - Reutiliza directamente `StandingsService.getGlobalStandings(tourKey, query)` (`SPEC-035`).
   - `LETTER` Landscape (`margin: 32`) para mostrar con comodidad todas las columnas: `#`, `Participante`, `Grupo`, `Pos. Grp`, `PJ`, `G-P`, `Sets`, `Games`, `Pts`, *(y `Pts/PJ` cuando `normalizeByPlayed=true`)*, `Ranking`, `Estado`.
   - Nota explicativa cuando `HEAD_TO_HEAD` se omite entre grupos distintos.
   - Archivo: `tabla-general-<slug-torneo>-<YYYY-MM-DD>.pdf`.

3. **`exportBracketPdf(tourKey, stageKey): Promise<ExportFileResult>`**:
   - Verifica torneo (`404`), fase (`404`), formato `SINGLE_ELIMINATION | DOUBLE_ELIMINATION | CUSTOM` (`400` si es `ROUND_ROBIN`/`SWISS`) y `stage.matches.length > 0` (`400` si aún no se generaron partidos, **RN-4**).
   - `LETTER` Landscape (`margin: 28`). Dibuja cada página del plan generado por `bracket-pdf-layout.util.ts`:
     - Cajas redondeadas con `strokeColor` neutro o `accentColor` en partidos de la Final/ganador.
     - Etiquetas de ronda (`Ronda 1`, `Octavos`, `Cuartos`, `Semifinales`, `Final`, `3er Puesto`).
     - `[seed]`, nombre completo Singles o Dobles (`ellipsis` solo como último recurso de seguridad con `width` holgado y `fontSize` adaptable `6.2–7.5 pt`).
     - Marcadores de sets (tie-break/super tie-break), etiquetas `BYE`, `WO`, `RET`.
     - Resaltado visual del ganador (barra lateral / tinta en negrita usando `accentColor` o `#0F172A` legible).
     - Conectores ortogonales entre rondas.
   - Archivo: `llave-<slug-torneo>-<slug-fase>-<YYYY-MM-DD>.pdf`.

### Guardia Anti-IDOR en `TournamentsSelfService`

```ts
async assertPlayerEnrolledInTournament(user: AuthUserDto, tourKey: number): Promise<void> {
  if (user.playerKey == null) {
    throw new ForbiddenException('Tu cuenta no está vinculada a un jugador inscrito.');
  }
  const exists = await this.dataSource
    .getRepository(Participation)
    .createQueryBuilder('part')
    .where('part.tournament_tourKey = :tourKey', { tourKey })
    .andWhere(
      `(part.player_profileKey = :playerKey OR EXISTS (SELECT 1 FROM playerdouble pd WHERE pd.double_doublekey = part.double_doublekey AND pd.player_profilekey = :playerKey))`,
      { playerKey: user.playerKey },
    )
    .getExists();
  if (!exists) {
    throw new ForbiddenException('No tienes permiso para exportar información de un torneo en el que no participas.');
  }
}
```

- Nuevo DTO vacío `EmptyExportQueryDto` (`src/tournaments/dto/empty-export-query.dto.ts`) en los endpoints sin query params para que `ValidationPipe(whitelist: true, forbidNonWhitelisted: true)` rechace intentos de inyectar `?playerKey=...` (`400 Bad Request`).

### Tabla de Endpoints (6 rutas, `Content-Type: application/pdf`, `Cache-Control: no-store`)

| Método | Ruta | Controlador | Permiso | Validación |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/tournaments/:tourKey/stages/:stageKey/standings/export` | `MatchesController` | `tournaments:read` | `EmptyExportQueryDto` |
| `GET` | `/tournaments/:tourKey/global-standings/export` | `MatchesController` | `tournaments:read` | `GlobalStandingsQueryDto` |
| `GET` | `/tournaments/:tourKey/stages/:stageKey/bracket/export` | `MatchesController` | `tournaments:read` | `EmptyExportQueryDto` |
| `GET` | `/tournaments/my-tournaments/:tourKey/stages/:stageKey/standings/export` | `TournamentsController` *(antes de `:id`)* | `tournaments:read_self` + Anti-IDOR | `EmptyExportQueryDto` |
| `GET` | `/tournaments/my-tournaments/:tourKey/global-standings/export` | `TournamentsController` *(antes de `:id`)* | `tournaments:read_self` + Anti-IDOR | `GlobalStandingsQueryDto` |
| `GET` | `/tournaments/my-tournaments/:tourKey/stages/:stageKey/bracket/export` | `TournamentsController` *(antes de `:id`)* | `tournaments:read_self` + Anti-IDOR | `EmptyExportQueryDto` |

*(Cabeceras enviadas vía `@Res({ passthrough: false })` con `res.setHeader('Content-Type', 'application/pdf')`, `res.setHeader('Content-Disposition', \`attachment; filename="${result.filename}"\`)`, `res.setHeader('Cache-Control', 'no-store')` y `res.status(200).send(result.buffer)`.)*

---

## 4. Diseño Frontend (`front-tamanaco/`)

### Utilidad compartida SSR-safe
- Mover `src/app/features/finances/utils/download-blob.util.ts` → `src/app/shared/utils/download-blob.util.ts`.
- Dejar en `src/app/features/finances/utils/download-blob.util.ts` un re-export (`export * from '../../../shared/utils/download-blob.util';`) para mantener compatibilidad total sin tocar las suites de Finanzas.

### Servicio `TournamentsService` (`features/tournaments/services/tournaments.service.ts`)
Añadir 6 métodos retornando `Observable<HttpResponse<Blob>>` (`observe: 'response', responseType: 'blob'`):
- `exportStageStandingsPdf(tourKey, stageKey)`
- `exportGlobalStandingsPdf(tourKey, options?)`
- `exportBracketPdf(tourKey, stageKey)`
- `exportMyStageStandingsPdf(tourKey, stageKey)`
- `exportMyGlobalStandingsPdf(tourKey, options?)`
- `exportMyBracketPdf(tourKey, stageKey)`

### Componentes UI (presupuesto CSS estricto `< 4.00 kB`)
- **`GroupsBoard`**: botón **Exportar Tablas PDF** (`<app-icon name="download" [size]="14" />`, estado `exportingStandings`, `ToastService`, `extractBlobErrorMessage`).
- **`GlobalStandingsTable`**: botón **Exportar PDF** (`exportingGlobal`, respetando `stageKey` y `normalizeByPlayed` activos).
- **`BracketTreeSvg`**: inputs opcionales `[showExport]="false"` y `[exporting]="false"` + output `(exportPdf)="..."` en `.bracket-toolbar` para reutilizar el botón de descarga tanto en Backoffice como en `/my-profile`.
- **`TournamentWorkspace`**: conecta `(exportPdf)` de `BracketTreeSvg` con `exportBracketPdf(tourKey, activeBracketStage.tournamentStageKey)`.
- **`PlayerSelfProfile` (`/my-profile` → *Mis Torneos*)**: botones **PDF Tablas** por fase de grupos y `(exportPdf)` en cada `BracketTreeSvg` usando los métodos `exportMy*Pdf()` (solo torneos donde el jugador esté inscrito).

---

## 5. Estrategia de Pruebas (Insumo para Equipo 4 — SQA)

### Estáticas
- `verify-schema-sync.js`: **40/40 tablas, 57/57 FKs, 0 errores**.
- `nest build`, `tsc -p tsconfig.app.json --noEmit`, `ng build --configuration production` (**0 warnings `anyComponentStyle` `> 4.00 kB`**).
- Confirmar en `api-tamanaco/package.json` que **no** se añadió `sharp`, `canvas` ni `puppeteer`.

### Mapeo de los 7 escenarios *Given / When / Then* (`SPEC-036/spec.md`)

| Escenario | Suite / Capa | Qué valida |
| :--- | :--- | :--- |
| **Esc. 1**: Tablas por fase PDF | Jest: `tournaments-pdf-export.service.spec.ts` · Vitest: `groups-board.spec.ts` | Buffer `%PDF-`, `Content-Type: application/pdf`, `tablas-*.pdf`, `primaryColor` `#1E40AF`, grupos y footer `Página X de Y`. |
| **Esc. 2**: Tabla General PDF | Jest: `tournaments-pdf-export.service.spec.ts` · Vitest: `global-standings-table.spec.ts` | Reutiliza `getGlobalStandings()` con `normalizeByPlayed=true`, filename `tabla-general-*.pdf`. |
| **Esc. 3**: Llave *Landscape* Singles y Dobles | Jest: `bracket-pdf-layout.util.spec.ts` + `tournaments-pdf-export.service.spec.ts` · Vitest: `bracket-tree-svg.spec.ts` | Cuadros 8/16/32+ (paginación sin solape), nombres Dobles completos, seeds, sets/tie-break, `BYE`/`WO`/`RET`, conectores ortogonales y hoja adicional para 3er puesto/consolación. |
| **Esc. 4**: Contraste automático `primaryColor` claro | Jest: `pdf-layout.util.spec.ts` | `pickReadableTextColor('#FACC15') === '#0F172A'` y `pickReadableTextColor('#041162') === '#FFFFFF'`. |
| **Esc. 5**: `PLAYER` en `T1` vs Anti-IDOR en `T2` | Jest HTTP: `tournaments-pdf-export-rbac.integration.spec.ts` · Vitest: `player-self-profile.spec.ts` | `200` PDF para `T1` (incl. Dobles), `403` para `T2`, `400` con `?playerKey=` inyectado. |
| **Esc. 6**: Rechazo `400` en formato incompatible o cuadro vacío | Jest: `tournaments-pdf-export.service.spec.ts` | `400` en `ROUND_ROBIN` consultado por `bracket/export`, `400` en llave sin partidos, `400` en `SINGLE_ELIMINATION` consultado por `standings/export`. |
| **Esc. 7**: RBAC en backoffice | Jest HTTP: `tournaments-pdf-export-rbac.integration.spec.ts` | `401` sin JWT, `403` para `PLAYER` en las 3 rutas administrativas, `200` para `ADMIN`/`STAFF`. |

---

## 6. Checklist de Aprobación (Gate 2)

- [x] Alineado con `docs/PROJECT_CONTEXT.md`, `AGENTS.md`, `ADR-0003`, `ADR-0004`, `ADR-0006` y `ADR-0007`.
- [x] **0 cambios DDL**, **0 nuevos permisos RBAC** y **0 dependencias nativas nuevas** (`pdfkit@0.17.2`).
- [x] Aislamiento **Anti-IDOR** estricto para `/tournaments/my-tournaments/:tourKey/.../export`.
- [x] Contraste automático WCAG y paginación escalable para cuadros de 32+ participantes diseñados.
- [x] Contratos API ↔ Angular y presupuesto CSS `< 4.00 kB` definidos.
- [x] **Aprobado por el usuario (Gate 2)**.
