# Tamanaco Tennis Management — Web App (`tamanaco-front`)

Cliente web desarrollado en **Angular 21** (standalone components, signals, SSR configurado) para **Tamanaco Tennis Management**. Incluye:
- **Backoffice Administrativo (`ADMIN` / `STAFF`)**: gestión de cuentas RBAC, jugadores, categorías/clubes, torneos (fases DAG, llaves SVG, tablas, disputas, resumen PNG 9:16, PDFs), y finanzas (cargos, pagos multi-divisa, reportes PDF).
- **Portal del Jugador (`PLAYER`)**: Mis Torneos, Explorar Torneos, Resultados Pendientes (autorregistro/confirmación/disputas), Directorio Público, Ficha Deportiva con rachas e historial, Flyers `9:16` propios, Mi Estado de Cuenta (solo lectura) y Mi Perfil.

Consume la API REST centralizada de **`tamanaco-back`** (repositorio separado).

---

## Arquitectura del Repositorio

```text
tamanaco-front/
├── src/
│   ├── app/
│   │   ├── core/          # app.config, routes (CSR/SSR), guards, interceptors, title strategy
│   │   ├── features/      # accounts, auth, finances, legal, player-portal, players, tournaments
│   │   └── shared/        # models, services, ui (atoms/molecules/organisms/layouts/sidebars), utils
│   ├── environments/      # environment.ts / environment.prod.ts
│   └── styles.css         # Sistema de diseño global (.ui-*) y tokens
├── public/                # Imágenes, logos, favicon, manifest.webmanifest, robots.txt
├── docs/                  # PROJECT_CONTEXT.md, BITACORA.md, specs/ (SPEC-001..041), adr/
├── .agents/               # Orquestación SDLC agéntica (skills y workflows para Frontend)
├── .github/workflows/     # CI en GitHub Actions (type-check + tests Vitest)
└── vercel.json            # Configuración de despliegue, rewrites y cabeceras HTTP + CSP
```

---

## Stack Tecnológico

- **Framework:** Angular 21 (standalone, signals, `inject()`, `ReactiveFormsModule`)
- **Lenguaje:** TypeScript
- **Tablas y Gráficos:** TanStack Table, llaves vectoriales SVG, HTML5 Canvas (flyers y resumen `9:16`)
- **Pruebas:** Vitest (`ng test`)
- **Despliegue:** Vercel (`vercel.json`)

---

## Configuración e Instalación Local

### 1. Instalar dependencias
```bash
npm ci
```

### 2. Servidor de desarrollo
```bash
npm start
```

### 3. Compilación y pruebas
```bash
# Verificación de tipos
npx tsc -p tsconfig.app.json --noEmit

# Build de producción
npm run build -- --configuration production

# Pruebas unitarias (Vitest)
npx ng test --watch=false
```

---

## Flujo de Trabajo y Documentación Agéntica

- **Reglas del repositorio:** [AGENTS.md](AGENTS.md).
- **Contexto vivo:** [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md).
- **Historial:** [docs/BITACORA.md](docs/BITACORA.md).
- **Gobernanza Git:** ramas `feature/<ID>-<slug>` desde `dev`, Pull Request hacia `dev`, promoción controlada a `main`.
