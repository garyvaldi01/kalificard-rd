# SECURITY.md — KalificaRD

## Principios
- **Privacidad por diseño (Ley 172-13):** consentimiento expreso antes de persistir datos financieros; minimización por perfil; sin datos personales en logs; derechos ARCO (acceso/rectificación/eliminación) a hola@kalificard.com.
- **Defensa por capas:** validación de entrada en cliente Y servidor; el número oficial lo recalcula el servidor (`/api/evaluate`); documentos solo en almacenamiento privado (`private-documents/`, gitignored), jamás en `public/`.
- **Nunca:** credenciales reales en el repo (`.env.example` con placeholders), documentos en rutas públicas, "aprobación" bancaria sin fuente.

## Implementado (MVP + Fase 7, verificado 2026-12-18)
| Control | Estado |
|---|---|
| Subida: allowlist PDF/JPG/PNG por content-type, máx. 10 MB, nombre aleatorio, carpeta privada | ✅ `/api/documents` |
| Recálculo autoritativo en servidor (el cliente no es la fuente del número) | ✅ `/api/evaluate` + snapshot recalculado en `POST /api/expedientes` (se ignora el del cliente) |
| FX: tasa solo con fuente+fecha; sin traza no hay conversión | ✅ motor |
| Autenticación servidor: scrypt+salt, cookie httpOnly SameSite=Lax firmada HMAC, secreto aleatorio persistido (nunca fallback conocido), Secure en producción | ✅ `/api/auth/*` (MFA pendiente, no simulado) |
| RBAC + aislamiento por organización APLICADO EN SERVIDOR (no en la UI) | ✅ `/api/expedientes` (tests + smoke: agente otra org = 403, comprador PATCH = 403) |
| Persistencia servidor privada (`private-data/`, 0600, gitignored) con auditoría de creación/cambios | ✅ (migración a PostgreSQL pendiente, misma interfaz) |
| Código de expediente con 64 bits de entropía (no enumerable) | ✅ |
| Defensa CSRF por Origin en mutaciones + consentimiento obligatorio para crear expediente | ✅ |
| Consentimientos granulares: tratamiento / compartir / buró | ✅ wizard paso 9 |
| Revisión adversarial multiagente de este incremento | ✅ `SEGURIDAD_REVIEW_FASE7.md` (R-01…R-08) y `QA_CHECKLIST_FASE7.md` |

**Decisión registrada (resuelve ISO-09 de QA):** SUPERADMIN de plataforma ve todo — es el diseño del prompt maestro («SUPERADMIN: control total del sistema»). El aislamiento aplica entre organizaciones cliente.

## Implementado Fase 7b (verificado 2026-12-18: 33 tests + humos en archivo y PostgreSQL real)
| Control | Estado |
|---|---|
| MFA TOTP RFC 6238 (puro, vectores oficiales en tests) con secreto **cifrado AEAD** (clave dedicada, AAD=userId), anti-replay persistido (`mfaLastStep`), destrucción del desafío tras 5 fallos, token MFA separado de 5 min | ✅ `/api/auth/mfa/*` |
| Revocación de sesiones por versión en DB (logout invalida todas; rol/org se leen frescos de DB) | ✅ |
| Rate-limiting deslizante (login 10/10min por IP+correo, MFA, creación y subidas) con `Retry-After`; XFF solo con `TRUST_PROXY=1` y la IP real se toma de `CF-Connecting-IP` (Cloudflare/Render) o del 3.er salto XFF, nunca del salto interno variable | ✅ (en memoria por proceso; 429 verificado en Render) |
| Cabeceras: CSP (object-src none, fonts por link), nosniff, DENY frame, Referrer/Permissions, HSTS | ✅ `next.config.mjs` |
| Auditoría hash-chain por expediente (crear, cambio de estado, descarga PDF) + registro de consentimiento (versión/fecha/canal) | ✅ |
| PostgreSQL como backend (schema + seed, misma interfaz que archivo) | ✅ verificado con PG 19 embebido (`tests/pg-smoke.mjs`) |
| PDF binario desde snapshot del servidor con descarga auditada y `no-store` | ✅ `/api/informe-pdf` |
| **Producción fail-closed:** sin `SESSION_SECRET`/`MFA_ENCRYPTION_KEY` el proceso **aborta al arrancar** (Next, por sí solo, solo loguea el error del hook y sigue: por eso `instrumentation.ts` hace `process.exit(1)`) | ✅ verificado: sin secretos → exit 1 y puerto cerrado |
| **Cero cuentas demo en producción:** la siembra con contraseñas conocidas solo ocurre en dev/test o con `KALIFICARD_SEED_DEMO=1`; el admin inicial es opt-in por variables o `npm run create-admin` | ✅ verificado: login demo → 401 en build de producción |
| **Artefacto sin secretos:** el build standalone se limpia de `private-data/`, `private-documents/`, `tests/` y `.env*` (`scripts/clean-standalone.mjs`); `.dockerignore` los excluye del contexto | ✅ |
| **Healthcheck real** `GET /api/health` (200/503 según PostgreSQL; sin datos sensibles) + `HEALTHCHECK` en Docker | ✅ |
| **Despliegue reproducible:** `Dockerfile` (Node 22, no root, volumen), `docker-compose.yml` (app+PG loopback), `render.yaml` (web+PG+disco), `DEPLOYMENT.md` | ✅ build standalone ejecutado; Docker no verificable en esta máquina (sin runtime de contenedores) |

## Pendiente antes de producción (no lanzar sin esto)
1. **MFA obligatorio para SUPERADMIN/ADMINISTRADOR** + códigos de recuperación hasheados + procedimiento break-glass (hoy MFA es opt-in por usuario; el enrolamiento no exige contraseña reciente).
2. **CSP sin `unsafe-inline` en scripts** (nonce de Next) — excepción documentada en `next.config.mjs`; ancla externa del hash de auditoría (hoy la cadena vive en la misma DB).
3. **Contador de rate-limit compartido** (hoy en memoria = por instancia): no escalar a más de 1 réplica hasta moverlo a PostgreSQL/Redis. Los secretos ya se exigen por entorno (fail-closed) y nunca se leen de archivo en producción.
4. Bucket privado cifrado (S3/MinIO) con URLs firmadas; hoy documentos en volumen privado. Respaldo lógico disponible (`npm run backup`) y `pg_dump` documentado: falta **ensayar la restauración** en un entorno real.
5. Sesiones por dispositivo con revocación individual (hoy logout = revocación global, decidido y documentado en UI), idle timeout, rotación de secretos.
6. Retención/eliminación automática según Ley 172-13 + revisión jurídica dominicana completada (LEGAL_COMPLIANCE.md) y cierre de `QA_CHECKLIST_FASE7B.md` / `SEGURIDAD_REVIEW_FASE7B.md` (P0 residuales listados allí).

## Clasificación de datos
Datos financieros y documentos = sensibles: acceso solo por rol autorizado + consentimiento del titular; toda descarga queda auditada. KPIs y estadísticas, solo agregados sin identidad.
