# ROADMAP.md — KalificaRD

| Fase | Alcance | Estado |
|---|---|---|
| **F0 Investigación** | Competencia, bancos, legal, perfiles (fuentes oficiales con fecha y clasificación V/P/ND) | ✅ Completada 2026-12-18 (con 4 bancos ND por 403, documentado) |
| **F1 Diseño del producto** | PRD, arquitectura (ADR-001…008), modelo de datos, identidad UX/UI | ✅ Completada |
| **F2 Motor financiero** | Fórmulas deterministas, FX trazable, perfiles, escenarios, tests | ✅ Completada (16 tests verdes) |
| **F3 Portal público** | Landing, simulador anónimo, wizard 10 pasos adaptativo con progreso guardado | ✅ Completada (MVP) |
| **F4 Documentación** | Checklist por perfil, subida privada validada, estados recepción/revisión | ✅ MVP (revisión humana = estado manual) |
| **F5 Panel empresarial** | Multiempresa, roles, expedientes, seguimiento, auditoría | ✅ Persistencia en servidor (archivo/PG), aislamiento por org y hash-chain |
| **F6 Informes** | Informe desde snapshot con próximos pasos y disclaimer | ✅ PDF binario real desde snapshot del servidor, descarga auditada |
| **F7 Seguridad** | Auth servidor ✅, aislamiento ✅, persistencia ✅, **MFA TOTP cifrado+anti-replay ✅, revocación ✅, rate-limit ✅, cabeceras ✅, hash-chain ✅, PostgreSQL verificado ✅** · bucket S3, MFA obligatorio (admins), CSP nonce, rate-limit compartido ⏳ | 🔶 Avanzada — controles implementados y verificados en archivo+PG; residuales pre-producción en SECURITY.md |
| **F8 Despliegue** | Build standalone, fail-closed sin secretos, cero cuentas demo en prod, healthcheck, Docker/Compose, blueprint Render, respaldos, runbook | ✅ Preparado y verificado localmente (build + PG real); ⏳ ejecución en host real con dominio/TLS |
| **F9 Integraciones** | CRM/inmobiliarias y alianzas bancarias **solo autorizadas**; verificación manual de Popular/Banreservas/Caribe | ⏳ Pendiente (sin APIs inventadas) |
| **F10 Lanzamiento** | Piloto con inmobiliarias, capacitación, revisión jurídica cerrada | ⏳ Pendiente |

## Próximos incrementos sugeridos (en orden)
1. **Desplegar** con `DEPLOYMENT.md` (Render o VPS), dominio + TLS, admin real y MFA activo.
2. Revisión jurídica dominicana y cierre de LEGAL_COMPLIANCE.md antes de cualquier cobro.
3. Confirmación manual (sucursal) de Popular/Banreservas/Caribe y tasa post-promo de Banesco → actualizar matriz y `src/lib/banks.ts`.
4. P1 de seguridad: MFA obligatorio para admins, nonce CSP, rate-limit compartido, ancla externa de auditoría, bucket S3.
5. Piloto con una inmobiliaria: onboarding, métricas de expedientes y feedback de agentes.
