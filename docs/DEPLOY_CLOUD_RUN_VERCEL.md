# Guía de Despliegue y Automatización — `tamanaco-front` (Vercel)

Configuración para desplegar **`tamanaco-front`** (Angular 21, ubicado ahora en la **raíz del repositorio**) en **Vercel** con entornos de **pruebas (Preview/Staging)** y **producción (`main`)**.

---

## 1. Conectar Repositorio en Vercel

1. Ve a [Vercel Dashboard](https://vercel.com/dashboard) → **Add New → Project** → importa `freddybit/tamanaco-front` *(o actualiza el repo conectado en **Settings → Git**)*.
2. **Configuración de build**:
   - **Root Directory**: vacío / `./` (la app está en la raíz).
   - **Framework Preset**: Angular.
   - **Build Command**: `npm run build -- --configuration production` *(ya definido en [vercel.json](../vercel.json))*.
   - **Output Directory**: `dist/front-tamanaco/browser` *(ya definido en [vercel.json](../vercel.json))*.
   - **Rewrites**: `/(.*)` → `/index.csr.html` (evita `404` en rutas profundas).

---

## 2. Ramas para Producción y Pruebas (Automático)

- **Production Branch**: `main` (**Settings → Git**).
  - Cada merge/push a **`main`** despliega automáticamente al dominio de producción.
  - Cada push a **`dev`** y cada **Pull Request** genera automáticamente una URL de **Preview Deployment** aislada para pruebas.

---

## 3. Conexión con `tamanaco-back` (CORS y CSP)

- La URL de producción del backend se define en [`src/environments/environment.prod.ts`](../src/environments/environment.prod.ts) (`https://api-tamanaco-206025045124.us-east5.run.app`).
- Asegúrate de que `CORS_ORIGIN` en Google Cloud Run (`api-tamanaco` y `api-tamanaco-dev`) incluya los dominios de Vercel correspondientes.
- Si creas un entorno `staging` con un backend distinto (ej. `api-tamanaco-dev`):
  1. Agrega `src/environments/environment.staging.ts` y una configuración `staging` en `angular.json`.
  2. Añade esa URL a `connect-src` e `img-src` dentro de las cabeceras CSP en [`vercel.json`](../vercel.json).

---

## 4. Checklist de Smoke Test Post-Despliegue

- [ ] `/auth/login` carga logo oficial, favicon y sin errores de consola ni bloqueos CSP.
- [ ] Login funciona sin errores CORS contra `tamanaco-back`.
- [ ] Recargar directamente `/backoffice/players` o `/portal/my-tournaments` no devuelve `404`.
- [ ] Descarga de PDF de **Relación de Cuenta** funciona correctamente.

---

## 5. Plan de Rollback

- En **Vercel → Deployments**, selecciona el despliegue previo estable y ejecuta **Promote to Production**.
