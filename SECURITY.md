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

## Pendiente antes de producción (Fase 7 — no lanzar sin esto)
1. Autenticación real con MFA (sustituir cuentas de desarrollo `/panel`), sesiones opacas httpOnly, rotación de secretos.
2. PostgreSQL con aislamiento por `org_id` a nivel de consulta + tests de separación entre organizaciones.
3. Bucket privado cifrado (S3/MinIO) con URLs firmadas cortas; cifrado en tránsito TLS y en reposo; backups probados.
4. Rate-limiting, headers de seguridad (CSP/HSTS), protección CSRF en endpoints con sesión, escaneo de dependencias.
5. Auditoría con hash-chain (ADR-003/006 en ARCHITECTURE.md), retención/eliminación automática según Ley 172-13.
6. Revisión jurídica dominicana completada (LEGAL_COMPLIANCE.md) y política de retención aprobada.

## Clasificación de datos
Datos financieros y documentos = sensibles: acceso solo por rol autorizado + consentimiento del titular; toda descarga queda auditada. KPIs y estadísticas, solo agregados sin identidad.
