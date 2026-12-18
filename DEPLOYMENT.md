# DEPLOYMENT — KalificaRD

> Runbook de despliegue a producción. Verificado localmente en modo producción
> (`node .next/standalone/server.js` + PostgreSQL real) el 2026-12-18.
>
> **Antes de abrir al público**: completa el checklist legal de la §11. La app
> funciona, pero los textos legales siguen marcados para revisión por un abogado
> dominicano (ver `LEGAL_COMPLIANCE.md`).

---

## Estado actual del despliegue (2026-12-18)

- **Demo pública (efímera):** https://kalificard-demo.onrender.com — Render plan
  **free**, sin PostgreSQL ni disco; usa archivo local y `KALIFICARD_SEED_DEMO=1`
  (las cuentas demo funcionan y se pierden en cada redeploy). Sirve para mostrar
  la app; **no cargar datos reales**.
- **Despliegue automatizado por API:** `scripts/render-deploy.mjs`.
  ```bash
  RENDER_API_KEY=rnd_... RENDER_OWNER_ID=tea-... node scripts/render-deploy.mjs            # producción (PG + disco, requiere pago)
  RENDER_API_KEY=rnd_... RENDER_OWNER_ID=tea-... DEMO=1 node scripts/render-deploy.mjs     # demo free efímera
  ```
  Es idempotente: reutiliza el servicio por nombre, actualiza env y build,
  dispara el deploy y espera `live`. Imprime URL, admin y contraseña inicial.
- **Notas del mundo real aprendidas desplegando:**
  - El repo debe ser accesible para Render: público, o privado con la **GitHub
    App de Render** instalada sobre el repo (el API devuelve `400 repository URL
    is invalid or unfetchable` si no).
  - Build: `npm ci --include=dev && npm run build` (con `NODE_ENV=production`,
    `npm ci` omite Tailwind/PostCSS y el build falla).
  - `HOSTNAME=0.0.0.0` obligatorio en Render (Render define `HOSTNAME` con el
    hostname del contenedor y el standalone escucharía solo ahí).
  - `TRUST_PROXY=1`: el `X-Forwarded-For` de Render es
    `[cliente], Cloudflare, 10.x interno`; `clientIp()` usa `CF-Connecting-IP` o
    el 3.er salto desde la derecha (el último cambia por conexión).
  - La cuenta de Render usada no tiene método de pago: el plan con PostgreSQL +
    disco devuelve **402**. Para producción real: agregar tarjeta en
    *Billing* y ejecutar el script sin `DEMO=1`.

---

## 0. Qué necesitas

| Requisito | Detalle |
|---|---|
| Runtime | Node.js 22 (el repo fija `engines` implícito por Next 15; Docker usa `node:22-alpine`) |
| Base de datos | PostgreSQL 16+ (probado contra PG 19 embebido; el esquema se crea solo al arrancar) |
| Disco persistente | 1 GB basta para el piloto: documentos subidos + respaldos |
| Dominio | `kalificard.com` (o el que uses) con DNS apuntando al host |
| Secretos | `SESSION_SECRET` y `MFA_ENCRYPTION_KEY` generados con `npm run gen-secrets` |

**Arquitectura desplegada:** un solo servicio Node (`next start`/standalone) +
PostgreSQL + volumen para `/data`. No hay worker, cola ni servicio externo.

> **Vercel no está soportado todavía.** El filesystem de Vercel es efímero y de
> solo lectura fuera de `/tmp`: los documentos y el respaldo en archivo se
> perderían. Para Vercel hay que implementar primero el backend S3
> (`SECURITY.md`, pendiente #4). Usa Render o un VPS.

---

## 1. Opción A — Render (recomendada, ~15 min)

El repo incluye `render.yaml` (Blueprint): web Node + PostgreSQL + disco de 1 GB.

1. Sube el repo a GitHub (privado):
   ```bash
   gh repo create kalificard --private --source . --remote origin --push
   ```
2. En [dashboard.render.com](https://dashboard.render.com) → **New → Blueprint** →
   selecciona el repo. Render lee `render.yaml`.
3. Render pedirá los valores `sync: false`:
   - `KALIFICARD_BOOTSTRAP_ADMIN_EMAIL`: tu correo real (será el SUPERADMIN).
   - `KALIFICARD_BOOTSTRAP_ADMIN_NAME`: tu nombre.
   - `KALIFICARD_BOOTSTRAP_ADMIN_PASSWORD`: Render la **genera**; cópiala desde
     *Environment* antes del primer login.
4. **Create**. Render construye (`npm ci --include=dev && npm run build`), arranca el standalone
   y espera `GET /api/health` = 200.
5. Abre la URL `https://kalificard-xxxx.onrender.com/panel`, entra con el correo y
   la contraseña generada.
6. **Inmediatamente después del primer login**:
   - Activa MFA en *Mi cuenta* (obligatorio para admins en la política interna;
     hoy es opt-in técnico).
   - Elimina `KALIFICARD_BOOTSTRAP_ADMIN_EMAIL`, `..._PASSWORD` y `..._NAME` del
     panel de Render y redeploya. La cuenta ya existe en la DB; las variables solo
     sirven para sembrar una base vacía.
7. Dominio: *Settings → Custom Domains* → añade tu dominio y crea el CNAME que
   Render indique. El certificado TLS es automático.

**Costo aproximado (verifícalo en Render):** web Starter ~US$7/mes + PostgreSQL
Basic ~US$6/mes + disco 1 GB ~US$0,25/mes.

---

## 2. Opción B — VPS con Docker Compose + Caddy

Para quien quiera control total (Hetzner/DigitalOcean/Contabo, 2 GB RAM bastan).

```bash
# En el VPS (Ubuntu 24.04, Docker + compose instalados)
git clone <repo> kalificard && cd kalificard
npm run gen-secrets            # guarda la salida
cp .env.example .env           # edita y pega secretos + POSTGRES_PASSWORD
docker compose up -d --build
```

`docker-compose.yml` publica la app **solo en 127.0.0.1:3000**; el TLS lo pone
Caddy delante:

```caddyfile
# /etc/caddy/Caddyfile
kalificard.com {
    reverse_proxy 127.0.0.1:3000
}
```

```bash
sudo systemctl reload caddy
```

Primer admin (con la app ya arriba):

```bash
docker compose exec app node scripts/create-admin.mjs \
  --email tu@correo.do --name "Tu Nombre"
```

> El contenedor corre como usuario no root, con healthcheck propio y volumen
> `documents` para `/data/documents`. PostgreSQL no expone puerto al exterior.

---

## 3. Variables de entorno

| Variable | Obligatoria | Valor |
|---|---|---|
| `DATABASE_URL` | Sí en producción | `postgresql://usuario:clave@host:5432/kalificard` |
| `SESSION_SECRET` | **Sí** | 32+ bytes aleatorios (`npm run gen-secrets`) |
| `MFA_ENCRYPTION_KEY` | **Sí** | 32 bytes en base64 o hex (`npm run gen-secrets`) |
| `NODE_ENV` | Sí | `production` |
| `HOSTNAME` | Sí en Render | `0.0.0.0` — Render define `HOSTNAME` con el nombre del contenedor y el server standalone de Next escucha ahí si no se sobreescribe; el healthcheck/proxy queda inaccesible |
| `TRUST_PROXY` | Sí tras proxy TLS | `1` (Render/Caddy). Sin esto se ignora `X-Forwarded-For` y el rate-limit agrupa por IP del proxy |
| `DOCUMENTS_DIR` | Recomendado | `/var/data/documents` (Render) o `/data/documents` (Docker) |
| `KALIFICARD_BOOTSTRAP_ADMIN_EMAIL` | Solo primer arranque | correo del SUPERADMIN inicial |
| `KALIFICARD_BOOTSTRAP_ADMIN_PASSWORD` | Solo primer arranque | 12+ caracteres; bórrala después |
| `KALIFICARD_BOOTSTRAP_ADMIN_NAME` | Opcional | nombre visible |
| `KALIFICARD_SEED_DEMO` | **Nunca en producción real** | `1` solo en entornos de demo efímeros |
| `KALIFICARD_ALLOW_HTTP_COOKIES` | **Nunca en producción** | `1` solo para humo local por HTTP |

Comportamiento si falta algo:

- Sin `SESSION_SECRET` o `MFA_ENCRYPTION_KEY`: **el proceso aborta al arrancar**
  (`src/instrumentation.ts`), en vez de generar secretos efímeros que romperían
  sesiones y MFA en cada deploy.
- Sin `DATABASE_URL`: arranca con archivo local y **avisa por log**. Solo válido
  con disco persistente.
- Sin usuarios y sin bootstrap: no se crea nadie; usa `npm run create-admin`.
- Las cuentas demo (`superadmin@kalificard.com` / `super123`, etc.) **no se siembran
  en producción** salvo `KALIFICARD_SEED_DEMO=1`.

---

## 4. Verificación post-deploy (5 minutos)

```bash
BASE=https://tu-dominio

# 1) Salud + backend
curl -fsS $BASE/api/health
# → {"ok":true,"service":"kalificard","backend":"postgres",...}

# 2) Cabeceras
curl -sI $BASE | grep -Ei 'content-security-policy|strict-transport|x-frame|nosniff'
# → CSP, HSTS, DENY, nosniff presentes

# 3) Landing y simulador cargan
curl -fsS -o /dev/null -w '%{http_code}\n' $BASE/
curl -fsS -o /dev/null -w '%{http_code}\n' $BASE/simulador

# 4) Panel exige sesión
curl -s -o /dev/null -w '%{http_code}\n' $BASE/api/expedientes
# → 401

# 5) Cookie Secure (login real desde el navegador → DevTools → Application → Cookies)
#    kc_session debe tener Secure + HttpOnly + SameSite=Lax
```

En el navegador, con tu cuenta:

1. `/panel` → crear un expediente de prueba → el DTI mostrado debe ser el
   recalculado por el servidor (no el que envía el cliente).
2. Descargar el informe PDF → abre y pesa > 0 bytes.
3. Activar MFA → cerrar sesión → volver a entrar (pide código).
4. Cerrar sesión en otro navegador → la sesión anterior debe quedar inválida (401).

---

## 5. Primer administrador

Dos caminos, ambos sin contraseñas conocidas:

```bash
# A) Script interactivo (recomendado en VPS)
npm run create-admin -- --email admin@tudominio.do --name "Ana Pérez"

# B) Bootstrap por variables (Render): definir
#    KALIFICARD_BOOTSTRAP_ADMIN_EMAIL + KALIFICARD_BOOTSTRAP_ADMIN_PASSWORD
#    en el primer arranque de una base vacía.
```

El script imprime la contraseña **una sola vez**. Guárdala en tu gestor.
Para crear más usuarios (agentes, analistas, compradores) usa `--role`,
`--org-id` y `--org-name`; el aislamiento entre organizaciones es por `orgId`.

---

## 6. Backups y restauración

**Respaldo lógico (funciona en cualquier host):**

```bash
npm run backup -- --out /ruta/segura/kalificard-$(date +%F).json
```

**Respaldo nativo de PostgreSQL (preferido):**

```bash
pg_dump "$DATABASE_URL" -Fc -f kalificard-$(date +%F).dump
pg_restore --clean --if-exists -d "$DATABASE_URL" kalificard-2026-12-18.dump
```

Reglas:

- Programa `pg_dump` **diario** (cron del VPS o backup del proveedor) y guarda
  copias fuera del host.
- **Prueba la restauración** al menos una vez al mes en una base desechable. Un
  backup que nunca se restauró no es un backup.
- Los respaldos contienen datos personales (Ley 172-13): cifra el destino y
  define retención (p. ej. 30 días) con borrado automático.
- Los documentos subidos viven en `DOCUMENTS_DIR`; respalda también ese volumen.

---

## 7. Actualizaciones y rollback

**Render:** cada push a `main` redeploya. Rollback = *Deploys → Deploy anterior →
Redeploy*. La DB no se revierte sola: si una migración es destructiva, restaura
el dump.

**Docker/VPS:**

```bash
git pull && docker compose up -d --build
# rollback
git checkout <commit-anterior> && docker compose up -d --build
```

El esquema se aplica con `CREATE TABLE IF NOT EXISTS` y `ADD COLUMN IF NOT EXISTS`:
es aditivo e idempotente. Para cambios destructivos, añade migración explícita y
backup previo.

---

## 8. Seguridad operativa

- [ ] TLS obligatorio (Render/Caddy lo dan). HSTS ya está activo.
- [ ] `SESSION_SECRET` y `MFA_ENCRYPTION_KEY` solo en el gestor de secretos del
      host, nunca en el repo ni en capturas.
- [ ] Rotar secretos: cambiar `SESSION_SECRET` invalida todas las sesiones
      (los usuarios vuelven a entrar); cambiar `MFA_ENCRYPTION_KEY` **rompe los
      secretos TOTP existentes** → los usuarios deben re-enrolar MFA. Planifica
      la rotación de la clave MFA con aviso previo.
- [ ] MFA activo en todas las cuentas ADMINISTRADOR/SUPERADMIN (política interna;
      el código lo permite, aún no lo exige).
- [ ] `TRUST_PROXY=1` solo si hay un proxy propio delante.
- [ ] Revisar logs de arranque: debe decir `backend: postgres` en `/api/health`.
- [ ] `npm audit --omit=dev` = 0 vulnerabilidades antes de cada release.

---

## 9. Rate limiting y multi-instancia

El rate-limit es **en memoria por proceso**. Con una sola instancia (Render
Starter, Docker 1 réplica) es correcto. Si escalas horizontalmente, hay que
moverlo a PostgreSQL/Redis (pendiente P1 en `SECURITY.md`); mientras tanto, no
escales a más de una réplica.

---

## 10. Diagnóstico rápido

| Síntoma | Causa probable | Acción |
|---|---|---|
| El deploy falla al arrancar con "Configuración de producción incompleta" | Faltan `SESSION_SECRET`/`MFA_ENCRYPTION_KEY` | `npm run gen-secrets` y define las variables |
| `/api/health` → 503 `backend: postgres` | `DATABASE_URL` mal o DB caída | Revisa credenciales/estado del add-on |
| Login devuelve 401 con la cuenta correcta | Base sembrada con otra contraseña o usuario borrado | `npm run create-admin` con otro correo; revisa `kalificard_users` |
| "Too many requests" al probar | Rate-limit (10 intentos/10 min por IP+correo) | Espera la ventana o usa otro correo |
| MFA dice código inválido siempre | Reloj del servidor desfasado | Sincroniza NTP del host |
| Los documentos desaparecen tras redeploy | `DOCUMENTS_DIR` fuera del volumen persistente | Monta el volumen y apunta ahí |
| Sesiones se cierran solas tras cada deploy | `SESSION_SECRET` no definido (host efímero) | Define el secreto (el arranque ahora lo exige) |

---

## 11. Checklist de salida a producción (no técnica)

Esto **no** lo resuelve el despliegue:

- [ ] Revisión y firma de textos legales por abogado dominicano
      (`LEGAL_COMPLIANCE.md`, aviso de privacidad, términos, consentimiento).
- [ ] Política de retención y eliminación de datos aprobada (Ley 172-13).
- [ ] Registro/contrato de encargado de tratamiento si aplica.
- [ ] Confirmación con las entidades financieras de que la precalificación
      independiente y el uso de sus nombres/condiciones es aceptable
      (`BANK_REQUIREMENTS_MATRIX.md`).
- [ ] Definir responsable de atención de titulares (acceso/rectificación/borrado).
- [ ] Seguro/aviso de que **no** se otorgan créditos ni se garantiza aprobación.

---

## 12. Qué queda pendiente en el producto (P1)

- Bucket S3 cifrado con URLs firmadas (hoy: volumen privado local).
- MFA obligatorio para admins + códigos de recuperación.
- CSP con nonce (hoy `script-src 'unsafe-inline'` documentado).
- Rate-limit compartido entre instancias.
- Ancla externa del hash de auditoría.
- Sesiones por dispositivo con revocación individual.

Ver `SECURITY.md` y `SEGURIDAD_REVIEW_FASE7B.md`.
