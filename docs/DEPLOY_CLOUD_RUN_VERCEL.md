# Guía de Despliegue — Neon + Google Cloud Run + Vercel

Configuración lista para operar **`tamanaco-tennis-management`** en capa gratuita (**$0/mes** para ≤10 usuarios simultáneos).

---

## 1. Base de Datos — Neon PostgreSQL (`prod`)

1. En Neon Console, crea un **proyecto** o **rama `prod`** separada de `dev` (nunca apuntes producción a la BD de desarrollo).
2. Copia la cadena de conexión con SSL (`?sslmode=require` / `verify-full`).
3. En una BD `prod` nueva (vacía), ejecuta **en este orden exacto**:
   1. `sql/create.sql`
   2. `sql/alter.sql`
   3. `sql/insert-place.sql`
   4. `sql/insert-status.sql`
   5. `sql/insert-match-statuses.sql`
   6. `sql/insert-rbac.sql`
   7. `sql/insert-payment-methods.sql`
4. Resincroniza las secuencias `IDENTITY` de las tablas con IDs explícitos (`place`, `status`, etc.) para evitar colisiones de PK en futuros `INSERT`.
5. Verifica sincronización local (solo lectura):
   ```powershell
   node .agents/scripts/verify-schema-sync.js
   ```

> **Backup / Rollback**: Antes de futuros cambios DDL en `prod`, crea una **branch/snapshot de Neon** desde la consola para poder revertir en segundos.

---

## 2. Backend — Google Cloud Run (`api-tamanaco/`)

### Requisitos previos
- Proyecto en Google Cloud con facturación habilitada (cuota gratuita: **2M requests/mes**, **180k vCPU-s**, **360k GiB-s**).
- `gcloud` CLI autenticado:
  ```powershell
  gcloud auth login
  gcloud config set project TU_PROJECT_ID
  gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
  ```

### Variables de entorno obligatorias
| Variable | Ejemplo / Descripción |
| :--- | :--- |
| `DATABASE_URL` | Cadena PostgreSQL de la rama `prod` en Neon |
| `JWT_SECRET` | Secreto aleatorio fuerte (mín. 32 bytes; no reutilizar el de `dev`) |
| `CORS_ORIGIN` | URL real de Vercel, ej. `https://tamanaco-tennis.vercel.app` (admite varias separadas por coma) |
| `ADMIN_EMAIL` | Correo del administrador inicial (`AuthBootstrapService`) |
| `ADMIN_PASSWORD` | Contraseña fuerte del administrador inicial |

*(Cloud Run inyecta `PORT=8080` automáticamente; `api-tamanaco/Dockerfile` y `src/main.ts` ya escuchan en `0.0.0.0:PORT`.)*

### Deploy desde `api-tamanaco/`
```powershell
cd api-tamanaco
gcloud run deploy api-tamanaco `
  --source . `
  --region us-central1 `
  --allow-unauthenticated `
  --min-instances 0 `
  --max-instances 2 `
  --memory 512Mi `
  --cpu 1 `
  --set-env-vars "DATABASE_URL=TU_NEON_PROD_URL,JWT_SECRET=TU_JWT_SECRET,CORS_ORIGIN=https://TU-APP.vercel.app,ADMIN_EMAIL=admin@tudominio.com,ADMIN_PASSWORD=TU_CLAVE_SEGURA"
```

Al finalizar, Cloud Run te dará la URL pública, por ejemplo:
`https://api-tamanaco-xxxxxxxxxx-uc.a.run.app`

> **Verificación rápida**: abre `https://TU-API.a.run.app/health` → debe responder `200 OK` con `{ "status": "ok", "service": "api-tamanaco", ... }`.

*(Opcional para producción real: guardar `DATABASE_URL`, `JWT_SECRET` y `ADMIN_PASSWORD` en **Secret Manager** en lugar de texto plano en `--set-env-vars`.)*

---

## 3. Frontend — Vercel (`front-tamanaco/`)

1. Actualiza la URL real del backend en `front-tamanaco/src/environments/environment.prod.ts`:
   ```ts
   export const environment = {
     production: true,
     apiUrl: 'https://TU-API.a.run.app',
   };
   ```
2. Haz commit y push de ese cambio (vía PR a `dev` / `main`).
3. En Vercel → **Add New Project** → importa `freddybit/tamanaco-tennis-management`:
   - **Root Directory**: `front-tamanaco`
   - **Build Command**: ya definido en `front-tamanaco/vercel.json` (`npm run build -- --configuration production`)
   - **Output Directory**: ya definido en `front-tamanaco/vercel.json` (`dist/front-tamanaco/browser`)
   - **Rewrites**: `/(.*)` → `/index.csr.html` (evita `404` en rutas profundas como `/backoffice/players/:id` y `/my-profile`).
4. Copia la URL final de Vercel (ej. `https://tamanaco-tennis.vercel.app`) y asegúrate de que coincida exactamente con `CORS_ORIGIN` en Cloud Run:
   ```powershell
   gcloud run services update api-tamanaco --region us-central1 --update-env-vars "CORS_ORIGIN=https://TU-APP.vercel.app"
   ```

---

## 4. Checklist de Smoke Test Post-Despliegue

- [ ] `GET https://TU-API.a.run.app/health` devuelve `200 OK`.
- [ ] `https://TU-APP.vercel.app/auth/login` carga logo oficial, favicon y sin errores en consola.
- [ ] Login con `ADMIN_EMAIL` / `ADMIN_PASSWORD` funciona sin errores CORS.
- [ ] Recargar directamente `/backoffice/players` no devuelve `404`.
- [ ] Descargar un PDF de **Relación de Cuenta** funciona y muestra el sello circular de Tamanaco (`dist/assets/logos/logo-tamanaco-sin-fuego.png`).
- [ ] Crear un jugador **sin** ubicación geográfica persiste correctamente (`place_placeKey: null`).

---

## 5. Plan de Rollback

- **Backend (Cloud Run)**: en Cloud Run → *Revisions*, redirigir 100% del tráfico a la revisión anterior saludable.
- **Frontend (Vercel)**: en Vercel → *Deployments*, ejecutar *Promote to Production* sobre el deployment previo.
- **Base de datos (Neon)**: restaurar la rama/snapshot previo al despliegue.
