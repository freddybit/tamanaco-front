# [SPEC-030] Sistema de Diseño UI/UX, Iconografía (`<app-icon>`), Login Institucional y Auditoría de Vistas

- **Estado**: `Listo para Despliegue` *(Verificación paralela y SQA en verde el 2026-12-26; pendiente Gate 3)*
- **Fecha**: 2026-12-26
- **Autor / Equipo**: Equipo 1 — Análisis de Requisitos
- **Enlace Notion**: https://app.notion.com/p/44239948fd4481c5b5e2fd55ec311dac?pvs=204 *(Nota: la propiedad de texto `Spec en Git` quedó pendiente de setear manualmente por quirk de validación MCP en nombres con espacios; la ruta exacta consta en el cuerpo de la página).*
- **Rama objetivo**: `feature/SPEC-030-ui-ux-design-system-icons-and-login`

---

## 1. Problema y Objetivo
Antes de salir a producción, el frontend (`front-tamanaco/`) presenta inconsistencias visuales y de experiencia de usuario entre módulos creados en distintas iteraciones:
- Existen SVGs heterogéneos inline e iconos estáticos dispares en `public/images/icons/*.svg`.
- No existe una base compartida de componentes para los 4 estados de interfaz (**Loading** con skeletons, **Empty** con CTA, **Error** accionable y **Success** con toasts discretos); varias vistas aún usan textos planos como `"Cargando..."` o `window.alert`/banners dispares.
- El encabezado de autenticación (`auth-header.html`) apunta a una ruta rota (`/images/logo/logo-tamanaco-sin-fuego.png`) y la vista `/login` carece del acabado institucional y visual acorde a una aplicación lista para producción.
- Coexisten tres nombres institucionales distintos (`"Club Tamanaco"`, `"Liga de Tenis Tamanaco"` y `"Tamanaco Asociación Deportiva"`), desalineados del footer oficial PDF establecido en `SPEC-029`.
- En Finanzas persisten dos fallbacks de nombre de archivo `estado-cuenta-*.pdf` (`account-details.ts` y `player-self-profile.ts`) cuando falta el header `Content-Disposition`.

**Objetivo**: Establecer un sistema de diseño UI/UX limpio, geométrico y reutilizable en `front-tamanaco/` (cuidando los budgets de `angular.json`: `< 4 kB` warning / `< 8 kB` error por componente), estandarizar la iconografía con `<app-icon>` estilo Lucide inline (0 dependencias npm, SSR-safe), rediseñar `/login` y `auth-header`, unificar la marca a **`Tamanaco Asociación Deportiva`**, auditar y corregir **todas** las vistas del frontend bajo los 4 criterios de calidad UI/UX y confirmar el cumplimiento estricto de exportación PDF-only en Finanzas.

## 2. Alcance
### Incluido (In Scope)
1. **Tokens CSS globales (`front-tamanaco/src/styles.css`)**:
   - Sistema de espaciado estricto en múltiplos de `4px`/`8px`.
   - Máximo `2–3` radios de borde consistentes (`--radius-sm`, `--radius-md`, `--radius-lg`).
   - Paleta semántica (primaria, secundaria, destructiva, éxito, advertencia, error, info, superficies y bordes).
   - Estilos base de interacción accesibles (`:hover`, `:focus-visible`, `:disabled`) y clases/patrones compartidos para evitar duplicar CSS en cada componente (protegiendo el presupuesto `< 4 kB` warning / `< 8 kB` error).
2. **Componentes UI compartidos standalone (`front-tamanaco/src/app/shared/ui/`)**:
   - **`<app-icon>`**: wrapper propio standalone con registro inline de SVGs estilo Lucide (`stroke="currentColor"`, `stroke-width="2"`, `stroke-linecap="round"`, `stroke-linejoin="round"`), sin dependencias npm externas y 100% compatible con SSR. Reemplaza los SVGs sueltos heterogéneos y los 5 iconos estáticos de `public/images/icons/*.svg` (`edit-icon.svg`, `eye-icon.svg`, `plus-icon.svg`, `trash-icon.svg`, `trophy-icon.svg`).
   - **Skeletons reutilizables** (`<app-skeleton>` / presets de KPI, tabla y tarjeta) para el estado **Loading** en lugar de spinners o textos genéricos `"Cargando..."`.
   - **Estado vacío reutilizable** (`<app-empty-state>`) con icono (`<app-icon>`), mensaje claro y botón CTA opcional para el estado **Empty**.
   - **Estado de error reutilizable** (`<app-error-state>`) con feedback claro y botón *Reintentar* / acción correctiva para el estado **Error**.
   - **Notificaciones Toast discretas** (`ToastService` + `<app-toast-container>`) para el estado **Success** (y avisos informativos/error discretos), no intrusivas, con auto-cierre y cierre manual, montadas globalmente en el root/layout.
3. **Auditoría y corrección UI/UX de TODAS las vistas** (`auth`, `accounts`, `players`, `finances`, `tournaments`, `player-self-profile` + layouts/headers/footers/sidebar) bajo los **4 criterios concretos**:
   - **Jerarquía visual y escaneabilidad (< 2s)**: distinción inmediata entre acción primaria (*"Crear torneo"*, *"Registrar jugador"*, *"Registrar pago"*, *"Exportar PDF"*), acciones secundarias y acciones destructivas.
   - **4 estados completos en cada vista**: Loading (skeleton estructurado), Empty (icono + texto + CTA), Error (accionable con *Reintentar*), Success (toast discreto).
   - **Consistencia geométrica**: tokens de espaciado, radios y alineación consistente en formularios, tarjetas y columnas de tablas.
   - **Densidad y ergonomía de administrador**: encabezados de tabla (`thead`) y/o barras de acciones clave fijas (`sticky`) en listas largas, y estados claros de `:hover`, `:focus-visible` y `:disabled` en todos los controles interactivos.
   - *Alcance coordinado con `SPEC-031`*: en `SPEC-030` se aplican tokens, `<app-icon>`, marca unificada y estados base en todas las vistas; el rediseño estructural/funcional profundo de `details-player`, los KPIs por sexo de `manage-players`, `form-field`/`select-field` sin `*` rojo, multi-categoría y modales inline se ejecutan en `SPEC-031`.
4. **Rediseño institucional de `/login` y corrección de `auth-header`**:
   - En `front-tamanaco/src/app/shared/ui/headers/auth-header/auth-header.html`: corregir ruta rota a `/images/logos/tamanaco-logo.png` (logo oficial con fuego) y actualizar el texto institucional a **`Tamanaco Asociación Deportiva`**.
   - En `front-tamanaco/src/app/features/auth/pages/login/`: rediseño visual moderno, llamativo e institucional, garantizando accesibilidad (contraste, etiquetas, foco, `role="alert"`), rendimiento y compatibilidad SSR (`RenderMode.Prerender`/`Server` sin acceso directo a `window` en inicialización).
5. **Unificación de marca institucional**:
   - Reemplazar `"Club Tamanaco"` y `"Liga de Tenis Tamanaco"` por **`Tamanaco Asociación Deportiva`** en todo el frontend (`index.html`, `auth-header`, `auth-footer`, `backoffice-footer`, `backoffice-sidebar`, `login`, `manage-players`, `players-table`, `details-player`, `manage-accounts`, `account-action-modal`, `manage-finances`, `player-self-profile`, defaults de `receptor` en formularios de pago donde corresponda) y actualizar los tests Vitest afectados.
6. **Verificación PDF-only en Finanzas**:
   - Auditar `manage-charges`, `manage-payments`, `account-details`, `player-self-profile` y `manage-finances` confirmando que **no exista ningún botón de exportar a Excel o CSV** (únicamente **`Exportar PDF`**).
   - Actualizar los fallbacks residuales de descarga `estado-cuenta-*.pdf` → **`relacion-cuenta-*.pdf`** en `account-details.ts` y `player-self-profile.ts`.

### Excluido (Out of Scope)
- Cambios DDL, tablas, FKs o semillas en `sql/` (se mantienen **39 tablas, 56 FKs y 26 permisos RBAC**).
- Cambios en controladores, DTOs o servicios de `api-tamanaco/`.
- Rediseño funcional del módulo de Jugadores (KPIs Total/Hombres/Mujeres, nueva ficha visual `details-player`, formulario sin `*` rojo con `(opcional)`, `FormArray` multi-categoría y modales inline Club/Ranking/Categoría → cubiertos en **`SPEC-031`**).
- Instalación de la librería externa `lucide-angular`.
- Implementación de modo oscuro (*dark mode*).

## 3. Actores y Permisos (RBAC)
| Rol | Acciones permitidas | Restricciones |
| :--- | :--- | :--- |
| Usuario no autenticado | Visualizar y operar `/login` y `auth-header`/`auth-footer` rediseñados | Sin acceso a rutas protegidas del backoffice ni `/my-profile` |
| `ADMIN` | Navegar todas las vistas del backoffice con los nuevos tokens, `<app-icon>`, 4 estados, toasts y PDF-only | Sin cambios en permisos existentes ni RBAC |
| `STAFF` | Navegar vistas permitidas por sus permisos (sin `Cuentas` ni mutaciones de Finanzas/Categorías) con el sistema de diseño unificado | Mismas restricciones RBAC actuales |
| `PLAYER` | Usar `/my-profile` con la nueva estética, 4 estados, marca unificada y descarga fallback `relacion-cuenta-*.pdf` | Aislamiento estricto anti-IDOR intacto |

## 4. Historias de Usuario
- **HU-1**: Como usuario administrador o jugador, quiero distinguir en menos de 2 segundos cuál es la acción principal, secundaria o destructiva en cada pantalla, para operar con rapidez y evitar errores.
- **HU-2**: Como usuario del sistema, quiero ver **skeletons** al cargar, un **estado vacío con CTA** cuando no hay resultados, un **error accionable con Reintentar** cuando falla una petición y **toasts discretos** al completar acciones exitosas, para tener retroalimentación clara en todo momento.
- **HU-3**: Como usuario del backoffice, quiero una iconografía geométrica coherente (`<app-icon>` estilo Lucide) y encabezados/barras de acción fijos (`sticky`) en tablas extensas, para trabajar con comodidad en sesiones largas.
- **HU-4**: Como visitante o jugador, quiero ver una pantalla de `/login` y un `auth-header` modernos, institucionales y con el logo oficial de fuego de **`Tamanaco Asociación Deportiva`**, para percibir solidez y confianza desde el primer contacto.
- **HU-5**: Como administrador o jugador, quiero ver la marca unificada **`Tamanaco Asociación Deportiva`** en toda la aplicación web (consistente con los PDFs de `SPEC-029`), y no encontrar botones de Excel/CSV ni nombres antiguos `estado-cuenta-*.pdf`.

## 5. Reglas de Negocio
1. **RN-1 (Registro propio `<app-icon>` SSR-safe)**: Todo icono de interfaz estándar se renderiza mediante `<app-icon name="..." [size]="..." />` con SVGs estilo Lucide inline (`stroke="currentColor"`, `stroke-width="2"`, `stroke-linecap="round"`, `stroke-linejoin="round"`), sin añadir `lucide-angular` a `package.json`.
2. **RN-2 (Eliminación de SVGs estáticos heterogéneos)**: Los 5 archivos `public/images/icons/{edit,eye,plus,trash,trophy}-icon.svg` dejan de referenciarse en plantillas tras ser sustituidos por `<app-icon>` (se conserva `avatar-icon.png` si sigue en uso o se documenta su uso).
3. **RN-3 (Tokens y presupuesto CSS)**: `src/styles.css` centraliza el espaciado (múltiplos de `4px`/`8px`), los 3 radios (`--radius-sm`, `--radius-md`, `--radius-lg`), colores semánticos y estados de foco. Ningún componente debe superar el umbral de error de `angular.json` (`8 kB`) y debe buscarse mantenerse `< 4 kB`.
4. **RN-4 (4 estados obligatorios)**: Cada vista auditada (`auth`, `accounts`, `players`, `finances`, `tournaments`, `player-self-profile`) implementa Loading con skeleton estructurado (sin textos planos `"Cargando..."`), Empty con icono + texto + CTA cuando corresponda, Error con botón *Reintentar* o acción correctiva, y Success mediante `ToastService` (auto-cierre configurable, cierre manual y `aria-live="polite"`).
5. **RN-5 (Ergonomía admin y estados interactivos)**: Tablas extensas mantienen `thead` `sticky` y/o barra de acciones clave `sticky` cuando el layout lo permita sin romper scroll horizontal ni móvil. Todos los controles interactivos exhiben `:hover`, `:focus-visible` y `:disabled` claros.
6. **RN-6 (Login y `auth-header`)**: `auth-header.html` usa exactamente `/images/logos/tamanaco-logo.png` y el texto **`Tamanaco Asociación Deportiva`**. `/login` mantiene funcionalidad completa (ingreso por correo o cédula + contraseña, validaciones, error banner y redirección por rol) y compatibilidad total con SSR.
7. **RN-7 (Marca institucional unificada)**: Todas las referencias de marca visibles al usuario en `front-tamanaco/` (excluyendo nombres de entidades/datos de prueba ajenos al club cuando corresponda) usan **`Tamanaco Asociación Deportiva`**, alineadas con `SPEC-029`.
8. **RN-8 (PDF-only en Finanzas)**: Ninguna vista de Finanzas (`manage-charges`, `manage-payments`, `account-details`, `player-self-profile`, `manage-finances`) renderiza botones o controles para exportar a Excel o CSV; solo se permite `Exportar PDF`.
9. **RN-9 (Fallback de descarga de Relación de Cuenta)**: En `account-details.ts` y `player-self-profile.ts`, el nombre de archivo fallback cuando no llega `Content-Disposition` pasa de `estado-cuenta-<num>.pdf` a **`relacion-cuenta-<num>.pdf`**.
10. **RN-10 (Sin regresiones funcionales ni de RBAC)**: Ningún cambio visual altera guards (`permissionGuard`), directivas de visibilidad por permiso, interceptores JWT ni contratos HTTP con `api-tamanaco/`.

## 6. Criterios de Aceptación (Given / When / Then)
### Escenario 1: Tokens CSS, jerarquía visual y presupuestos de Angular
- **Given** la aplicación compilada con `ng build --configuration production`
- **When** se revisan `src/styles.css` y los estilos de los componentes auditados
- **Then** existen tokens globales de espaciado (múltiplos `4px`/`8px`), exactamente 3 radios (`--radius-sm`, `--radius-md`, `--radius-lg`), colores semánticos y `:focus-visible`; cada vista diferencia visualmente acción primaria, secundaria y destructiva; y ningún componente supera el límite de `8 kB` (`anyComponentStyle`).

### Escenario 2: Iconografía unificada con `<app-icon>` sin SVGs estáticos
- **Given** el código fuente de `front-tamanaco/src/`
- **When** se inspeccionan los iconos en navegación, botones, KPIs, modales y tablas de todas las vistas
- **Then** todos utilizan `<app-icon>` con `stroke="currentColor"`, `stroke-width="2"`, `stroke-linecap="round"`, `stroke-linejoin="round"`; no existen referencias a `public/images/icons/*.svg`; y `lucide-angular` no figura en `package.json`.

### Escenario 3: 4 estados de interfaz (Loading skeleton, Empty con CTA, Error accionable, Success toast)
- **Given** cualquier vista del backoffice o `/my-profile`
- **When** atraviesa estados de carga, ausencia de datos/resultados filtrados, error HTTP o éxito en una mutación
- **Then** muestra un skeleton estructurado en Loading (no texto `"Cargando..."`), un estado vacío con icono + mensaje + CTA en Empty, un feedback claro con botón *Reintentar* en Error, y un toast discreto auto-cerrable en Success (`ToastService` + `<app-toast-container>`).

### Escenario 4: Login institucional y `auth-header` con logo oficial
- **Given** un usuario accede a `/login` (incluyendo renderizado SSR)
- **When** se carga la página de autenticación
- **Then** `auth-header` renderiza la imagen `/images/logos/tamanaco-logo.png` (existente y sin error 404) y el texto **`Tamanaco Asociación Deportiva`**; `/login` muestra un diseño moderno e institucional accesible, permite iniciar sesión por correo o cédula sin errores de hidratación SSR y muestra feedback claro en error.

### Escenario 5: Unificación de marca `Tamanaco Asociación Deportiva`
- **Given** un usuario recorre `<title>`, `auth-header`, `auth-footer`, `backoffice-footer`, `backoffice-sidebar`, `login`, `manage-accounts`, `account-action-modal`, `manage-players`, `players-table`, `details-player`, `manage-finances` y `player-self-profile`
- **When** inspecciona los textos institucionales visibles
- **Then** todos muestran **`Tamanaco Asociación Deportiva`** sin apariciones residuales de `"Club Tamanaco"` ni `"Liga de Tenis Tamanaco"` (y los tests Vitest actualizados pasan en verde).

### Escenario 6: Ergonomía admin (`sticky` y estados interactivos)
- **Given** una vista administrativa con tabla extensa (ej. `manage-players`, `manage-accounts`, `manage-charges`, `manage-payments`, `finances-player-table`)
- **When** el administrador hace scroll o navega con teclado (`Tab`) sobre controles y botones
- **Then** el `thead` y/o barra de acciones clave permanece `sticky`, y todos los controles muestran estados diferenciados de `:hover`, `:focus-visible` y `:disabled`.

### Escenario 7: Verificación PDF-only y fallback `relacion-cuenta-*.pdf`
- **Given** un usuario autorizado en Finanzas (`manage-charges`, `manage-payments`, `account-details`, `manage-finances`) o un `PLAYER` en `player-self-profile`
- **When** busca opciones de exportación o descarga un PDF sin header `Content-Disposition`
- **Then** no existe ningún botón de exportar a Excel o CSV (solo `Exportar PDF`), y el nombre de archivo fallback en `account-details.ts` y `player-self-profile.ts` es `relacion-cuenta-<accountNumber>.pdf` (nunca `estado-cuenta-*.pdf`).

## 7. Impacto Estimado por Capa
- **BD (`sql/`)**: **Sin cambios** (39 tablas, 56 FKs, 26 permisos RBAC).
- **Backend (`api-tamanaco/`)**: **Sin cambios**.
- **Frontend (`front-tamanaco/`)**:
  - `src/index.html` y `src/styles.css` (tokens globales, espaciado, radios, focus, patrones utilitarios).
  - Nuevos componentes compartidos en `src/app/shared/ui/`: `<app-icon>`, `<app-skeleton>`, `<app-empty-state>`, `<app-error-state>`, `ToastService` + `<app-toast-container>`.
  - `src/app/shared/ui/headers/auth-header/`, `footers/auth-footer/`, `footers/backoffice-footer/`, `sidebars/backoffice-sidebar/`, `layouts/auth-layout/`, `layouts/backoffice-layout/`, `app.html`.
  - Features auditadas: `auth` (`login`), `accounts` (`manage-accounts`, `account-action-modal`), `players` (`manage-players`, `players-table`, `details-player` — ajustes base/branding/iconos), `finances` (`manage-finances`, `finances-player-table`, `manage-charges`, `manage-payments`, `manage-products`, `create-product`, `account-details`, `player-self-profile`, `finances-nav`, `finance-modal`), `tournaments` (`manage-tournaments`, `tournament-workspace` y modales/componentes).
  - Tests Vitest unitarios de los nuevos componentes y specs afectados por marca/fallbacks.

## 8. Preguntas Abiertas y Aprobación (Gate 1)
- [x] **Decisión 1 (`<app-icon>`)**: Registro propio de SVGs estilo Lucide inline (0 dependencias npm, SSR-safe, impacto mínimo en bundle de `843 kB`).
- [x] **Decisión 2 (Marca)**: Unificar a **`Tamanaco Asociación Deportiva`** en todo el frontend, alineado con los PDFs de `SPEC-029`.
- [x] **Decisión 3 (Secuencia)**: Ejecutar **`SPEC-030`** completo primero y luego **`SPEC-031`** en ramas/PRs independientes.
- [x] Sincronizado con Notion: https://app.notion.com/p/44239948fd4481c5b5e2fd55ec311dac?pvs=204
- [x] **Aprobado por el usuario (Gate 1)** (2026-12-26).
