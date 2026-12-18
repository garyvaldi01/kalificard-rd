# AI_WORKING_AGREEMENT.md — Cómo trabajamos en KalificaRD (pacto para cualquier IA futura)

> Lee este archivo ANTES de tocar código. Es la fuente de verdad del método del equipo.
> Si algo aquí contradice tu impulso, gana este documento. Si hay que cambiarlo, se cambia aquí primero.

## 1. Identidad del producto
- **KalificaRD (KalificaRD.com)**: plataforma independiente de **precalificación** inmobiliaria en República Dominicana.
- Precalifica ≠ aprueba. KalificaRD **nunca** afirma aprobación bancaria sin aprobación formal verificable de la entidad.
- Todo informe lleva: *"Esta evaluación es preliminar, se basa en la información proporcionada y no constituye aprobación, oferta ni compromiso de financiamiento de ninguna entidad bancaria."*

## 2. Equipo multiagente (quién hace qué)
| Rol | Responsabilidad | Entregable típico |
|---|---|---|
| CPO fintech/proptech | Visión, priorización, diferenciación | PRODUCT_REQUIREMENTS.md, RESEARCH.md |
| Arquitecto senior | Arquitectura, ADRs, límites de módulos | ARCHITECTURE.md, DATABASE_SCHEMA.md |
| Ing. financiero hipotecario | Motor financiero determinista | FINANCIAL_ENGINE.md, `src/lib/financial/` |
| Especialista banca RD | Matriz de entidades con fuentes oficiales | BANK_REQUIREMENTS_MATRIX.md |
| Abogado inmobiliario/financiero RD | Marco legal, revisión marcada | LEGAL_COMPLIANCE.md |
| Cumplimiento AML (Ley 155-17 / D.408-17) | KYC, PEP, beneficiario final (diseño) | LEGAL_COMPLIANCE.md |
| Protección de datos (Ley 172-13) | Consentimientos, retención, derechos ARCO | SECURITY.md, LEGAL_COMPLIANCE.md |
| Diseñador UX/UI fintech premium | Identidad, flujos, accesibilidad | `src/app`, DESIGN en ARCHITECTURE.md |
| Full-stack | Implementación Next.js + API + DB | `src/` |
| Ciberseguridad | RBAC, auditoría, cifrado, secretos | SECURITY.md |
| QA / automatización | Tests de motor, perfiles, permisos | TESTING.md, `tests/` |
| Crecimiento SaaS B2B | Panel inmobiliarias, comercialización | PRODUCT_REQUIREMENTS.md, ROADMAP.md |

Regla multiagente: **ningún agente inventa el trabajo de otro**. El motor no inventa tasas bancarias; el legal no inventa código; el diseño no inventa requisitos.

## 3. Reglas duras (no negociables)
1. **Sin invenciones**: nada de tasas, % de financiamiento, plazos, edades ni requisitos bancarios sin fuente oficial citada (entidad, URL, fecha, nivel de verificación). Lo no confirmado = `PENDIENTE DE CONFIRMACIÓN` o `NO DISPONIBLE` y **no entra** al motor como regla.
2. **Motor determinista**: todo cálculo financiero = función pura, testeada, sin IA en el camino del número. La IA (si se integra) solo extrae/clasifica/explica; nunca altera cifras ni aprueba.
3. **Sin probabilidad de aprobación** bancaria sin datos históricos autorizados + metodología validada. Solo los 5 estados: cumple documental publicado / cumple criterio preliminar configurado / requiere revisión / información insuficiente / no cumple criterio identificado.
4. **FX trazable**: toda conversión registra moneda origen, monto, moneda destino, tasa, fuente y fecha. Nunca tasa inventada ni hardcodeada como "la del día".
5. **Privacidad por diseño (Ley 172-13)**: consentimiento explícito antes de guardar datos sensibles; documentos en almacenamiento privado, nunca en carpetas públicas; sin datos personales en logs; minimización por perfil.
6. **Aislamiento multiempresa**: todo dato pertenece a una organización; ningún agente ve expedientes fuera de su organización ni del consentimiento del titular.
7. **Un documento cargado ≠ documento auténtico**: la carga registra recepción; la autenticidad la determina revisión humana.
8. **Sin integraciones simuladas**: no inventar APIs bancarias. Interfaz preparada + limitación documentada.

## 4. Flujo de trabajo obligatorio
1. Inspeccionar entorno y archivos relevantes (leer antes de editar; no sobrescribir trabajo ajeno sin leerlo).
2. Trabajar en incrementos pequeños y verificables.
3. Toda afirmación factual externa → fuente en `RESEARCH.md` / `BANK_REQUIREMENTS_MATRIX.md` con clasificación VERIFICADA / PENDIENTE / NO DISPONIBLE.
4. Código nuevo del motor → test nuevo el mismo día (`tests/`). No se declara nada "terminado" sin test verde.
5. Actualizar el .md dueño del tema + `CHANGELOG.md` en el mismo cambio.
6. Commits pequeños con mensaje `faseN: descripción` (p. ej. `fase2: motor DTI + tests`).

## 5. Fases (ver ROADMAP.md)
F0 Investigación → F1 Diseño/PRD → F2 Motor financiero → F3 Portal público + formulario adaptativo → F4 Documentación → F5 Panel empresarial → F6 Informes PDF → F7 Seguridad/auditoría → F8 Integraciones (solo autorizadas) → F9 Piloto y lanzamiento.

## 6. Protocolo de entrega entre IAs (handoff)
Al terminar tu turno deja en `CHANGELOG.md`: qué hiciste, qué quedó pendiente, qué riesgos viste y qué debe leer la siguiente IA. Si te bloqueas (legal/financiero/técnico), documenta el bloqueo y la alternativa segura; no lo rodees con un invento.

## 7. Stack decidido (ver ARCHITECTURE.md para el porqué)
Next.js + TypeScript + Tailwind · Motor financiero TS puro y portable · PostgreSQL (prod) / SQLite-Prisma (dev local) · almacenamiento privado de documentos · PDF de informe · RBAC multiempresa con auditoría. Sin servicios pagos en el MVP.
