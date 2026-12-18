# CHANGELOG.md — KalificaRD

Formato: cada entrada deja el handoff para la siguiente IA (qué se hizo, qué falta, qué riesgos).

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
