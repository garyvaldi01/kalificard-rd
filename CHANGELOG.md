# CHANGELOG.md — KalificaRD

Formato: cada entrada deja el handoff para la siguiente IA (qué se hizo, qué falta, qué riesgos).

## 2026-12-18 (6) — Primer despliegue REAL en Render (demo efímera verificada)

- **URL pública:** https://kalificard-demo.onrender.com (servicio `srv-dcirsgl6e07s73c4uo00`, web free en Virginia, sin PostgreSQL ni disco → modo demo efímero, `KALIFICARD_SEED_DEMO=1`; **no usar con datos reales**). Cuenta `drailin0102@gmail.com`, repo público `garyvaldi01/kalificard-rd`.
- **`scripts/render-deploy.mjs`:** despliegue idempotente por API v1 (crea/reutiliza servicio, config env, dispara deploy y espera `live`). `DEMO=1` → plan free sin disco/PG; sin `DEMO` → PostgreSQL `basic_256mb` + disco 1 GB (requiere método de pago en Render; devolvió 402 en esta cuenta).
- **Fallos reales destapados por el deploy y corregidos:**
  1. `npm ci` con `NODE_ENV=production` omitía `postcss`/Tailwind/TypeScript → build fallaba (`Cannot find module 'postcss'`). Build ahora `npm ci --include=dev && npm run build` (script + `render.yaml`).
  2. Render define `HOSTNAME` con el hostname del contenedor y el server standalone de Next escucha en `process.env.HOSTNAME` → no accesible para el proxy/healthcheck. Se fija `HOSTNAME=0.0.0.0` (script + `render.yaml` + `DEPLOYMENT.md`).
  3. `pingDatabase()` (archivo) devolvía 503 si `private-data/` aún no existía en un host nuevo → healthcheck nunca pasaba (deploy colgado en `update_in_progress`). Ahora crea el directorio con `mkdirSync recursive`.
  4. `clientIp()` tomaba el último salto de `X-Forwarded-For`, que en Render es una IP interna 10.x **variable por conexión** → el rate-limit no contaba (12 intentos sin 429). Ahora usa `CF-Connecting-IP` (lo fija Cloudflare; se verificó que no es spoofeable) y, si falta, el 3.er salto desde la derecha. Re-test: 429 al intento 11.
  5. `/panel` mostraba las credenciales demo también en producción. El bloque queda gateado por `NODE_ENV !== 'production'`.
- **Verificación contra la URL pública (script `verify-live.mjs`, 20 checks):** health 200 `backend=file`; landing + CSP/nosniff/DENY/HSTS sin `X-Powered-By`; login demo 200 con cookie `Secure; HttpOnly; SameSite=Lax`; expediente 201 con snapshot recalculado (DTI 12.5, no el 999 enviado), consentimiento y hash-chain; PDF `%PDF` 4 KB; aislamiento entre orgs; logout revoca (401); rate-limit 429; `/panel` sin credenciales demo.
- **Pendiente para producción real:** agregar método de pago en Render y re-desplegar sin `DEMO` (PostgreSQL + disco), o VPS/Docker; conectar GitHub App de Render si el repo vuelve a privado; reactivar secretos de bootstrap tras primer login; revisión jurídica.

## 2026-12-18 (5) — Preparación de despliegue a producción (fail-closed)

- **Hallazgo crítico corregido:** `db.ts` sembraba las cuentas demo (`superadmin@kalificard.com/super123`) en cualquier base vacía, incluida producción. Ahora la siembra demo exige `NODE_ENV != production` o `KALIFICARD_SEED_DEMO=1`; en producción el primer admin es opt-in (`KALIFICARD_BOOTSTRAP_ADMIN_*` o `npm run create-admin`).
- **Hallazgo crítico corregido:** `SESSION_SECRET` y `MFA_ENCRYPTION_KEY` caían a archivos locales (secretos efímeros por deploy/instancia). Ahora son **obligatorios en producción**; `src/instrumentation.ts` aborta el proceso si faltan. Verificado: Next solo loguea el error del hook y sigue sirviendo, así que el guard hace `process.exit(1)` explícito → exit code 1, puerto cerrado.
- **Healthcheck** `GET /api/health` (200/503, backend postgres/file, `no-store`) + `HEALTHCHECK` en Docker.
- **Artefacto limpio:** `output: 'standalone'` con `outputFileTracingExcludes` y limpieza post-build (`scripts/clean-standalone.mjs`) que elimina `private-data/`, `private-documents/`, `tests/`, `db/`, `.env*` del standalone y copia `static`/`public`. Verificado: sin `private-data` en `.next/standalone`.
- **Despliegue reproducible:** `Dockerfile` (multi-stage, Node 22 alpine, usuario no root, volumen `/data`, healthcheck), `docker-compose.yml` (app + PostgreSQL 18, puerto solo en loopback), `render.yaml` (web Node + PostgreSQL + disco 1 GB + secretos generados), `DEPLOYMENT.md` (Render/VPS, variables, verificación, backups, rollback, troubleshooting, checklist legal).
- **Operación:** `npm run gen-secrets`, `npm run create-admin`, `npm run backup`; `npm run start:standalone`. `.env.example` reescrito para producción.
- **Verificación ejecutada:** typecheck ✅ · 33 tests ✅ · build ✅ · sin secretos → arranque abortado (exit 1) ✅ · con secretos + archivo: health 200, **demo seed ausente (401)**, admin creado por script y login 200 con cookie `Secure; HttpOnly` ✅ · PostgreSQL real + ambas baterías de humo (ver entrada de verificación en TESTING.md).
- **Residual honesto:** no hay runtime de contenedores en esta máquina, así que el `Dockerfile` se validó por su artefacto (standalone) pero **no se construyó la imagen**; el despliegue real requiere cuenta de host (Render/VPS) y dominio. Vercel sigue no soportado sin backend S3.

## 2026-12-18 (4) — Fase 7b completa: MFA, revocación, rate-limit, hash-chain, PostgreSQL verificado, PDF binario

- **Agentes:** seguridad y QA entregaron `SEGURIDAD_REVIEW_FASE7B.md` y `QA_CHECKLIST_FASE7B.md` (P0/P1); el agente de bancos alcanzó el límite de uso de la plataforma, así que el integrador re-verificó APAP/Banesco/BHD directamente (`BANCA_CONFIRMACIONES_2026-12-18.md`): APAP sigue enlazando el mismo tarifario (vigencia PENDIENTE), el tarifario de Banesco redirige a un PDF que devuelve 404 (tasa post-promo = NO DISPONIBLE). Sin cambios en el registro: ya figuraban [P]/[ND].
- **MFA TOTP propio** (`src/lib/server/totp.ts`, RFC 4226/6238, vectores oficiales en tests): secreto guardado **cifrado AES-256-GCM** con clave dedicada y AAD=userId (`secretbox.ts`), enrolamiento en 2 pasos, token MFA separado de 5 min, **anti-replay persistido** (`mfaLastStep`), destrucción del desafío a los 5 fallos, rate-limit propio.
- **Revocación:** `sessionVersion` en DB contrastada en cada request (rol/org frescos de DB); logout revoca todas las sesiones (decidido y rotulado en UI).
- **Rate-limit** deslizante en login/MFA/creación/subidas (429 + Retry-After); `X-Forwarded-For` ignorado salvo `TRUST_PROXY=1` (fail-closed).
- **Cabeceras:** CSP endurecida (`object-src 'none'`, fuentes por `<link>`, sin `@import`), nosniff, frame DENY, Referrer/Permissions, HSTS. Residual documentado: `script-src 'unsafe-inline'` (nonce de Next pendiente).
- **Auditoría hash-chain** (crear/cambiar estado/descargar PDF) + **registro de consentimiento** por expediente (versión `privacidad-v1-2026-12-18`, fecha, canal, compartir sí/no).
- **PostgreSQL real:** backend dual tras la misma interfaz async (`DATABASE_URL` → PG 18/19; sin ella → archivo 0600). La instalación local de PG estaba incompleta (sin `postgres.bki`), así que verifiqué con **embedded-postgres**: `node tests/pg-smoke.mjs` levanta PG, corre ambas baterías de humo contra el servidor con `DATABASE_URL` — **TODO OK en PG y en archivo**.
- **PDF binario** con pdf-lib desde el snapshot del servidor (`/api/informe-pdf`), descarga auditada, `no-store`.
- **Verificación:** 33 tests (16 motor + 8 auth + 9 fase7b) · typecheck · build · smoke 7b 19/19 en archivo y PG. Hallazgo útil: el humo destapó que el código TOTP del alta quedaba consumido por anti-replay (correcto) — el humo ahora usa el paso siguiente.
- **Residual (producción):** MFA obligatorio para admins + códigos de recuperación, nonce CSP, rate-limit compartido, bucket S3, ancla externa de auditoría, backups, revisión jurídica. Detalle en SECURITY.md.

## 2026-12-18 (3) — Fase 7 núcleo: persistencia + auth en servidor (multiagente)

- **Agentes en paralelo:** seguridad (`SEGURIDAD_REVIEW_FASE7.md`, hallazgos V-01…/R-01…R-08), banca (`BANCA_REINTENTO_2026-12-18.md`: **Cibao desbloqueado** — 90% tasación/40 años VERIFICADOS, registrado en `src/lib/banks.ts` + addendum en la matriz; Popular/Banreservas/Caribe siguen ND con evidencia de bloqueo), QA/legal (`QA_CHECKLIST_FASE7.md`, checklist ejecutable AUTH/SES/ISO/RBAC/CRUD/INF + Ley 172-13).
- **Implementado:** DB servidor privada (`src/lib/server/db.ts`, solo desarrollo/MVP — PostgreSQL conserva la interfaz), auth scrypt + cookie httpOnly firmada (`src/lib/server/auth.ts`), autorización pura testeable (`authz.ts`), APIs `/api/auth/{login,logout,me}` y `/api/expedientes` (GET filtrado en servidor, POST con consentimiento obligatorio, PATCH con rol+org+Origin). Panel, wizard e informe conectados a la API (respaldo local solo si el servidor no responde).
- **Correcciones desde la revisión de seguridad:** secreto HMAC ya no tiene fallback conocido (aleatorio persistido 0600 o `SESSION_SECRET`); código de expediente de 32→64 bits; el snapshot del cliente se ignora — el servidor recalcula (probado con DTI falso 999 → real 12.5); cookie `Secure` en producción.
- **Verificación:** `npm test` **24/24** (16 motor + 8 auth) · typecheck · build · **smoke E2E en vivo** (`tests/smoke-fase7.ps1`): 401s, aislamiento (agente ve 0 de otra org, PATCH ajeno 403), comprador PATCH 403, superadmin OK con auditoría.
- **Decisión ISO-09:** SUPERADMIN ve todo (diseño del prompt maestro); el aislamiento es entre organizaciones cliente. **Residual:** MFA, revocación de sesiones, rate-limit, cabeceras, PostgreSQL y bucket privado quedan como bloqueantes pre-producción en `SECURITY.md`.

## 2026-12-18 (2) — Concepto de referencia US adaptado a RD (Grove Home Lending)

- Análisis en `CONCEPT_REFERENCE_ANALYSIS.md`: se adopta el **concepto** de embudo único (un CTA dominante, promesa cuantificada $0/~5 min, proceso en 4 pasos, resultados para el comprador, confianza humana, FAQ de objeciones, CTA final + disclosure) y se rechazan sus fallas (ambigüedad sobre consulta de crédito, secciones repetidas sin contenido, placeholders legales `[LENDER]`, modelo de originador de un solo lender).
- Traducción única RD en la portada (`src/app/page.tsx`): promesa sin contradicción — **$0 · ≈5 min · sin buró en la calculadora · RD$/US$/EUR**; proceso 1) calcula en anónimo 2) perfil adaptativo 3) revisión humana 4) informe + comparativa multibanco con fuentes; sección "Guía que no te vende un préstamo" (independencia vs originador); FAQ ampliado con *precalificación vs aprobación bancaria* y *costo/tiempo* con respuestas reales; CTA final con divulgación completa sin placeholders.
- Sin copiar marca, textos ni imágenes de Grove: redacción, identidad y datos son propios de KalificaRD (verificado contra BANK_REQUIREMENTS_MATRIX.md).

## 2026-12-18 — Fundación del producto + MVP F0–F6 (equipo multiagente)

### Investigación (F0) — 4 agentes en paralelo
- **Bancos:** `BANK_REQUIREMENTS_MATRIX.md`. Verificados: APAP (90%, 40 años), BHD (80% por tramos/70%/50% turístico), Banesco (90% dominicanos, 65% extranjero US$ — la UI lo advierte), Scotiabank (90%, 30 años), Vimenca Diáspora (80%, 20 años; vía general pendiente). **NO DISPONIBLE honesto:** Popular, Banreservas, Caribe, Cibao (403/Incapsula el 2026-12-18). Nada inventado.
- **Legal/AML/datos:** `LEGAL_COMPLIANCE.md` (20 filas). Ley 172-13 sí aplica directamente; KalificaRD **no** puede operar como SIC (art. 30-31/43) ni presentarse como sujeto obligado AML sin clasificación verificada; impuestos no hardcodeados. **REQUIERE REVISIÓN JURÍDICA DOMINICANA.**
- **Competidores:** `RESEARCH.md`. Vacío #1 confirmado: ningún actor RD observable publica calculadora DTI anónima (Mobiliapp deriva a bancos; BHD/Scotia publican % y requisitos, sin simulador de capacidad legible). Rocket/Zillow/Popular/Banreservas: bot-wall, marcados no verificados.
- **Arquitectura/motor (diseño):** `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `FINANCIAL_ENGINE.md` con ADR-001…007.

### Implementación — otro agente (integración)
- Esqueleto Next.js 15 + TS + Tailwind; identidad visual banca privada caribeña (tinta atlántico + laguna + ámbar dominicano; Fraunces + Manrope).
- **Motor TS puro** `src/lib/financial/` (engine + profiles + types): cuota francesa, DTI, inversa, FX trazable, checklist por perfil A–O, compatibilidad multibanco en 5 estados. Tests: **16/16 verdes** + `typecheck` + `build` OK.
- **ADR-008:** se adopta el motor TS único para el MVP (fin de ADR-001 aplazado a la migración de escala); prohíbo tener dos motores calculando lo mismo. El servidor recalcula en `/api/evaluate` como fuente autoritativa.
- **Rutas:** `/` landing + simulador anónimo · `/simulador` · `/precalificar` (wizard 10 pasos, borrador en navegador, consentimientos granulares, subida validada) · `/informe` (imprimible a PDF desde snapshot) · `/panel` (login dev, roles, aislamiento por org, auditoría) · `/legal` · APIs `/api/evaluate`, `/api/documents`.
- Registro multibanco `src/lib/banks.ts` sembrado SOLO con datos verificados de la matriz F0; el resto ND/PENDIENTE con su nota.

### Pendiente / riesgos para la siguiente IA
1. **F7 antes de producción:** auth real+MFA, PostgreSQL, bucket privado, rate-limit (detalle en SECURITY.md). Hoy la persistencia es navegador local y las cuentas del panel son de desarrollo (rotuladas).
2. Verificación manual de los 4 bancos ND y de la vigencia de la tasa APAP; luego actualizar matriz + `banks.ts` en el mismo commit.
3. PDF binario con hash (ADR-007) pendiente; hoy es hoja imprimible a PDF fiel al snapshot.
4. Revisión jurídica dominicana: sin cerrar, no hay lanzamiento comercial. La IA de extracción (Fase 8) solo bajo las reglas de AI_WORKING_AGREEMENT.md §3.
5. Lee `AI_WORKING_AGREEMENT.md` antes de tocar código.
