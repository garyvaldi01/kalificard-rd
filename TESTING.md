# TESTING.md — KalificaRD

## Comando
```bash
npm test           # Vitest — motor, auth y Fase 7b (actual: 33 tests en 3 suites)
npm run typecheck  # tsc --noEmit
npm run build      # build de producción Next.js
```
No se declara una fase terminada sin tests verdes + build verde.

### Despliegue (F8) — verificado localmente el 2026-12-18
- **Build standalone** (`output: 'standalone'`) y arranque con `node .next/standalone/server.js`.
- **Fail-closed sin secretos:** sin `SESSION_SECRET`/`MFA_ENCRYPTION_KEY` el proceso aborta (`exit 1`) y el puerto queda cerrado. (Comprobado que Next, por sí solo, solo loguea el error del hook y sigue vivo; de ahí el `process.exit` explícito.)
- **Cero cuentas demo en producción:** login `superadmin@kalificard.com/super123` → **401** en build de producción; `npm run create-admin` crea el usuario y el login devuelve 200 con cookie `Secure; HttpOnly; SameSite=Lax`.
- **Artefacto limpio:** `.next/standalone` no contiene `private-data/`, `private-documents/`, `tests/` ni `.env*`; sí incluye `static` y `public`.
- **Healthcheck:** `GET /api/health` → 200 con `backend` correcto (archivo/PG).
- **PostgreSQL real:** `node tests/pg-smoke.mjs` usa el **standalone** (el mismo artefacto que se despliega) con `DATABASE_URL` y ejecuta las dos baterías de humo.
- **No verificado aquí:** construcción de la imagen Docker (esta máquina no tiene runtime de contenedores). El `Dockerfile` replica el standalone ya probado; verifícalo con `docker build` en el host.

### Producción real en Render — verificado el 2026-12-18
URL: `https://kalificard-demo.onrender.com` (plan free, sin PG ni disco: demo efímera con `KALIFICARD_SEED_DEMO=1`).
- Health público `200 {"ok":true,"backend":"file"}`; landing 200 (56 KB); CSP/nosniff/X-Frame-Options DENY/HSTS presentes; sin `X-Powered-By`.
- Login demo 200 con cookie `Secure; HttpOnly; SameSite=Lax`; `/api/auth/me` 200.
- Crear expediente 201: snapshot recalculado por servidor (DTI 12.5 vs 999 enviado), consentimiento `privacidad-v1-2026-12-18`, hash-chain `GENESIS`.
- PDF binario `%PDF` (4 KB) autenticado; aislamiento org (compradora no ve expediente ajeno); logout revoca sesión (401).
- Rate-limit: intento 11 → **429** (tras corregir IP real).
- `/panel` sin sesión: 200 con formulario de login y **sin** credenciales demo en el HTML.
- Fallos del host que esto destapó y quedaron corregidos: `npm ci --include=dev` (NODE_ENV=production omitía postcss), `HOSTNAME=0.0.0.0` (Render lo define con el hostname del contenedor), `pingDatabase()` crea `private-data/` en host nuevo (antes 503), `clientIp()` usa `CF-Connecting-IP`/3.er salto XFF (el último es una IP interna 10.x variable).
- Script de verificación (temporal, no versionado): `verify-live.mjs` con 20 checks. Repetir tras cada deploy.

### Fase 7b (`tests/fase7b.test.ts`, 9 tests) + humo Node (`tests/smoke-fase7b.mjs`)
- TOTP: vectores RFC 6238 (SHA-1 `94287082` a 8 dígitos), ventana ±1, basura rechazada, formato con guiones.
- Secreto TOTP AEAD: round-trip, el blob no contiene el claro, AAD de otro usuario y manipulación se detectan (null).
- Anti-replay: el paso aceptado no se acepta de nuevo (`step <= lastStep` rechazado en rutas).
- Rate-limit: permite N, bloquea con retry-after, libera tras ventana; claves independientes.
- Hash-chain: cadena válida, `prevHash`/hash encadenados, manipulación detectada.
- Tokens por propósito: el token MFA no sirve como sesión ni viceversa.
- Humo E2E (19 checks, archivo y PG): login, MFA setup/enable/verify (malo/bueno), **revocación tras logout**, consentimiento registrado, PDF `%PDF`, CSP/nosniff/DENY, rate-limit 429.
- **PostgreSQL real:** `node tests/pg-smoke.mjs` levanta PG 19 embebido + servidor con `DATABASE_URL` y corre ambas baterías (PS + Node): TODO OK.

### Fase 7 — auth + autorización (`tests/auth.test.ts`, 8 tests) + humo E2E (`tests/smoke-fase7.ps1`)
- scrypt: verifica correcta, rechaza incorrecta, hashes distintos por salt, hash no contiene la clave.
- Sesión HMAC: round-trip válido; token manipulado/sin punto/vacío rechazados.
- Aislamiento: agente no ve otra org; comprador solo su correo; SUPERADMIN todo; COMPRADOR no cambia estados.
- **Humo en vivo ejecutado el 2026-12-18** (build de producción + `next start`): login malo 401 · crear expediente con snapshot falso (DTI 999) → servidor devuelve el real **12.5** · lista anónima 401 · agente org-demo ve **0** del expediente público · PATCH agente otra-org 403 · PATCH comprador 403 · PATCH superadmin OK con auditoría · informe por código OK. Ejecutar: `powershell -ExecutionPolicy Bypass -File tests\smoke-fase7.ps1` con el servidor en :3100 y `KALIFICARD_DB_PATH` a un temporal.
- Checklist QA exhaustiva (AUTH/SES/ISO/RBAC/CRUD/INF/NEG): `QA_CHECKLIST_FASE7.md`. Pendiente de ejecutar el resto antes de producción es **bloqueante** (rate-limit, revocación, CSRF completo, cabeceras).

## Cobertura (`tests/financial-engine.test.ts`, 16 tests)
- **Cuota (amortización francesa):** caso dorado RD$1,000,000 al 10%/20 años ≈ 9,650.22; tasa 0% lineal; principal 0; rechazo de plazo 0 y negativos; inversa préstamo↔cuota.
- **FX trazable:** convierte conservando traza (origen/destino/tasa/fuente/fecha); rechaza tasa 0 y fuente vacía (nada inventado). La tasa 60 de los tests es fixture ficticia.
- **Perfiles ficticios:** dominicano empleado (DTI 12.5%, cuota de escenario), ingreso 0 → DTI `null` + “insufficient” (nunca 0% falso), sin consentimiento → advertencia de borrador, comprador de contado con reserva y costos configurables.
- **Checklist documental por perfil:** empleado pide carta/nómina; contado no exige obligaciones; pensionado no recibe carta de trabajo.
- **Multibanco:** sin fuente verificada jamás devuelve “cumple”; exceso sobre máximo publicado → “no cumple criterio identificado”.

## Plan de expansión (Fase 7/9)
Tests T01–T15 de FINANCIAL_ENGINE.md con paridad al portar a Python si aplica · conversión EUR/USD con fixtures históricos · permisos y aislamiento entre organizaciones (negativos: agente de otra org no ve expediente) · validación de archivos (tipo/tamaño/vacío) · generación de PDF · recorrido móvil (responsive) y modos de error/vacío · accesibilidad básica (foco visible, reduced-motion ya en CSS).

## Datos de prueba
Solo perfiles **ficticios**. Ninguna información financiera real de terceros en tests ni en el repo.
