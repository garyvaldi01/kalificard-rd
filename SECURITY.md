# SECURITY.md — KalificaRD

## Principios
- **Privacidad por diseño (Ley 172-13):** consentimiento expreso antes de persistir datos financieros; minimización por perfil; sin datos personales en logs; derechos ARCO (acceso/rectificación/eliminación) a hola@kalificard.com.
- **Defensa por capas:** validación de entrada en cliente Y servidor; el número oficial lo recalcula el servidor (`/api/evaluate`); documentos solo en almacenamiento privado (`private-documents/`, gitignored), jamás en `public/`.
- **Nunca:** credenciales reales en el repo (`.env.example` con placeholders), documentos en rutas públicas, "aprobación" bancaria sin fuente.

## Implementado en el MVP
| Control | Estado |
|---|---|
| Subida: allowlist PDF/JPG/PNG por content-type, máx. 10 MB, nombre aleatorio, carpeta privada | ✅ `/api/documents` |
| Recálculo autoritativo en servidor (el cliente no es la fuente del número) | ✅ `/api/evaluate` |
| FX: tasa solo con fuente+fecha; sin traza no hay conversión | ✅ motor |
| RBAC por rol + aislamiento por organización en panel | ✅ (MVP local; ver abajo) |
| Auditoría de acciones (creación, cambio de estado) | ✅ registro por expediente |
| Consentimientos granulares: tratamiento / compartir / buró | ✅ wizard paso 9 |
| Secretos fuera del repo; `.gitignore` de `.env*` y documentos | ✅ |

## Pendiente antes de producción (Fase 7 — no lanzar sin esto)
1. Autenticación real con MFA (sustituir cuentas de desarrollo `/panel`), sesiones opacas httpOnly, rotación de secretos.
2. PostgreSQL con aislamiento por `org_id` a nivel de consulta + tests de separación entre organizaciones.
3. Bucket privado cifrado (S3/MinIO) con URLs firmadas cortas; cifrado en tránsito TLS y en reposo; backups probados.
4. Rate-limiting, headers de seguridad (CSP/HSTS), protección CSRF en endpoints con sesión, escaneo de dependencias.
5. Auditoría con hash-chain (ADR-003/006 en ARCHITECTURE.md), retención/eliminación automática según Ley 172-13.
6. Revisión jurídica dominicana completada (LEGAL_COMPLIANCE.md) y política de retención aprobada.

## Clasificación de datos
Datos financieros y documentos = sensibles: acceso solo por rol autorizado + consentimiento del titular; toda descarga queda auditada. KPIs y estadísticas, solo agregados sin identidad.
