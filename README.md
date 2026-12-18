# KalificaRD — KalificaRD.com

Plataforma independiente de **precalificación inmobiliaria** de República Dominicana. Estés donde estés (RD, EE. UU., Europa, otro país; dominicano o extranjero), conoce tu capacidad de compra —de contado o financiada— antes de hablar con un banco.

> Esta evaluación es preliminar, se basa en la información proporcionada y no constituye aprobación, oferta ni compromiso de financiamiento de ninguna entidad bancaria.

## Cómo correrlo (MVP local, coste 0)

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # motor financiero: casos dorados y de borde
npm run build      # build de producción
```

Requisitos: Node ≥ 20. Sin servicios pagos. Los documentos subidos van a `./private-documents/` (fuera de `public/`, gitignored).

## Qué incluye hoy (Fases 0–7 del MVP)

- **Landing premium** + simulador de capacidad **anónimo** (sin registro, sin consulta a buró).
- **Wizard de precalificación en 10 pasos** adaptativo por perfil (residencia A–F × actividad G–O): solo pregunta y pide documentos lo que aplica a ti, con el motivo de cada documento. Progreso guardado en el navegador.
- **Motor financiero determinista** (`src/lib/financial/`): cuota por amortización francesa, DTI, capacidad de contado/financiada, FX **siempre trazable** (nunca tasa inventada). Recalculado en servidor en `POST /api/evaluate`.
- **Matriz multibanco honesta**: solo % publicados en fuente oficial (APAP 90%, BHD 80% por tramos, Banesco 90%/65% extranjero, Scotiabank 90% — verifica-dos 2026-12-18). Popular, Banreservas, Caribe y Cibao figuran **NO DISPONIBLE** (403/Incapsula en la verificación): jamás se inventa un dato bancario ni una “probabilidad de aprobación”.
- **Documentación**: subida validada (PDF/JPG/PNG, ≤10 MB) a almacenamiento privado; estado “recibido ≠ revisión”.
- **Informe** imprimible a PDF desde snapshot, con el disclaimer obligatorio, documentos recibidos/pendientes y próximos pasos.
- **Panel multiempresa** (roles SUPERADMIN/ADMINISTRADOR/AGENTE/ANALISTA/COMPRADOR) con aislamiento por organización aplicado en servidor, auditoría con hash-chain y registro de consentimiento por expediente. Cuentas semilla de desarrollo en `/panel` (hash scrypt en servidor).
- **Seguridad Fase 7/7b:** autenticación scrypt + sesión firmada con revocación, **MFA TOTP** (secreto cifrado AEAD, anti-replay), rate-limiting, cabeceras CSP/HSTS, PDF binario auditado. Persistencia dual verificada: archivo privado (dev) o **PostgreSQL** (`DATABASE_URL`). Pendientes pre-producción en SECURITY.md.

## Documentación del proyecto (leer en este orden)

1. `AI_WORKING_AGREEMENT.md` — **pacto de trabajo multiagente**: reglas duras, handoff entre IAs. Léelo primero.
2. `PRODUCT_REQUIREMENTS.md` · `RESEARCH.md` · `CONCEPT_REFERENCE_ANALYSIS.md` (referencia US adaptada a RD) · `BANK_REQUIREMENTS_MATRIX.md` · `LEGAL_COMPLIANCE.md`
3. `ARCHITECTURE.md` (ADR-001…008) · `DATABASE_SCHEMA.md` · `FINANCIAL_ENGINE.md`
4. `SECURITY.md` · `TESTING.md` · `ROADMAP.md` · `CHANGELOG.md`

## Stack

Next.js 15 + TypeScript + Tailwind CSS · motor TS puro (ADR-008) · PostgreSQL destino / persistencia local MVP · almacenamiento privado de documentos · sin servicios pagos en el MVP.

## Estado y límites honestos

- Persistencia MVP en navegador + documentos en filesystem privado local. La migración a PostgreSQL + bucket privado está diseñada (`DATABASE_SCHEMA.md`), no ejecutada aún.
- Sin integraciones bancarias (no hay APIs inventadas): la compatibilidad es contra datos **publicados** por cada banco.
- Textos legales marcados **REQUIERE REVISIÓN JURÍDICA DOMINICANA** antes de lanzamiento comercial.
- KalificaRD no es sociedad de información crediticia ni sujeto obligado financiero declarado: no consulta burós en la calculadora ni emite reportes de crédito (ver LEGAL_COMPLIANCE.md).
