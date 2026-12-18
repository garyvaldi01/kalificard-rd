# ROADMAP.md — KalificaRD

| Fase | Alcance | Estado |
|---|---|---|
| **F0 Investigación** | Competencia, bancos, legal, perfiles (fuentes oficiales con fecha y clasificación V/P/ND) | ✅ Completada 2026-12-18 (con 4 bancos ND por 403, documentado) |
| **F1 Diseño del producto** | PRD, arquitectura (ADR-001…008), modelo de datos, identidad UX/UI | ✅ Completada |
| **F2 Motor financiero** | Fórmulas deterministas, FX trazable, perfiles, escenarios, tests | ✅ Completada (16 tests verdes) |
| **F3 Portal público** | Landing, simulador anónimo, wizard 10 pasos adaptativo con progreso guardado | ✅ Completada (MVP) |
| **F4 Documentación** | Checklist por perfil, subida privada validada, estados recepción/revisión | ✅ MVP (revisión humana = estado manual) |
| **F5 Panel empresarial** | Multiempresa, roles, expedientes, seguimiento, auditoría | ✅ MVP local (persistencia navegador) |
| **F6 Informes** | Informe desde snapshot con próximos pasos y disclaimer | ✅ Hoja imprimible a PDF (PDF binario con hash: perfil standard) |
| **F7 Seguridad** | Auth servidor ✅, aislamiento ✅, persistencia ✅, **MFA TOTP cifrado+anti-replay ✅, revocación ✅, rate-limit ✅, cabeceras ✅, hash-chain ✅, PostgreSQL verificado ✅** · bucket S3, MFA obligatorio (admins), CSP nonce, backups ⏳ | 🔶 Avanzada — controles implementados y verificados en archivo+PG; residuales pre-producción en SECURITY.md |
| **F8 Integraciones** | CRM/inmobiliarias y alianzas bancarias **solo autorizadas**; verificación manual de Popular/Banreservas/Caribe/Cibao | ⏳ Pendiente (sin APIs inventadas) |
| **F9 Lanzamiento** | Piloto con inmobiliarias, capacitación, despliegue seguro, revisión jurídica cerrada | ⏳ Pendiente |

## Próximos incrementos sugeridos (en orden)
1. Verificación manual (sucursal/navegador real) de los 4 bancos ND + vigencia tasa APAP → actualizar BANK_REQUIREMENTS_MATRIX.md y `src/lib/banks.ts`.
2. Persistencia PostgreSQL (DATABASE_SCHEMA.md) sustituyendo localStorage, manteniendo la interfaz.
3. Auth real con MFA y sesiones opacas; tests de aislamiento entre organizaciones.
4. PDF binario determinista desde snapshot (ADR-007) para el perfil standard.
5. Revisión jurídica dominicana y cierre de LEGAL_COMPLIANCE.md antes de cualquier cobro.
