# CONCEPT_REFERENCE_ANALYSIS.md — Referencia: grovehomelending.com (EE. UU.)

- **Fecha:** 2026-12-18 · **Alcance:** análisis de concepto comunicado en la página pública (lectura directa). No se copia marca, textos, imágenes ni estructura literal: se extraen ideas de producto y se adaptan a República Dominicana con identidad y redacción propias de KalificaRD.

## Qué hace bien Grove Home Lending (concepto)
1. **Una sola página, un solo objetivo:** todo empuja a un CTA único ("Get Pre-Qualified"). Cero distracciones.
2. **Promesa cuantificada arriba:** gratis ($0), rápido (3–8 minutos), "conoce tu rango antes de ver casas".
3. **Proceso en 4 pasos simples** numerados: aplicar → conectar con un profesional → revisar opciones → siguiente paso.
4. **Resultados, no producto:** "saber tu rango / estimar presupuesto / prepararte para ofertas / conocer tu posición" — beneficios del comprador, no características del préstamo.
5. **Confianza humana identificable:** profesional nombrado con licencia (NMLS), guía personalizada, comunicación clara, acompañamiento.
6. **Manejo de objeciones:** FAQ (qué es precalificar, cuánto toma, si garantiza un préstamo, precalificación vs aprobación, costo) + divulgación legal extensa al pie.
7. **CTA final repetido** con la misma promesa (gratis, sin obligación, ~8 minutos).

## Debilidades observables (oportunidad para KalificaRD)
- La promesa crediticia es contradictoria: arriba dice "quick credit check / credit check required" y el CTA final afirma "no impact to your credit". Un comprador no sabe si le consultarán el crédito.
- La sección de valor repite 4 veces el mismo titular ("See Your Range") — relleno sin contenido diferenciado.
- Las respuestas del FAQ son texto comodín sin responder; la divulgación conserva corchetes `[LENDER]`, `[Legal Entity Name]` sin sustituir: señal de plantilla no terminada.
- Es un *lender* (vende su préstamo vía originador con licencia NMLS): su incentivo es colocar su producto, no comparar el mercado.

## Traducción del concepto a RD — propuesta KalificaRD (única)
| Concepto Grove (EE. UU.) | Versión KalificaRD (RD) |
|---|---|
| CTA único "Get Pre-Qualified" | **"Precalificarme gratis"** como acción dominante del sitio; simulador anónimo como puerta sin fricción |
| $0 · 3–8 minutos | **$0 · ~5 minutos** orientativos, 10 pasos cortos con progreso guardado |
| Credit check rápido (ambigüedad) | **Sin buró en la calculadora, declarado sin contradicción** (Ley 172-13); la consulta crediticia, si un día existe, será consentimiento expreso y separado vía SIC autorizada |
| "See your range" ×4 | Cuatro resultados reales y distintos: **rango de compra · cuota del escenario · preparación documental · plan de mejora (DTI/inicial)** |
| Originador nombrado (NMLS) | **Independencia como confianza:** no vendemos un préstamo; analistas humanos revisan; cada dato bancario lleva fuente oficial y fecha. Sin inventar personas ni licencias |
| Proceso: aplicar → conectar → opciones | 1) Calcula en anónimo → 2) Completa tu perfil (se adapta a diáspora/extranjero) → 3) Revisión humana de documentos → 4) Informe + comparativa multibanco con fuentes |
| Disclosure legal con placeholders | Disclosure RD completo y sin corchetes: preliminar, basado en lo declarado, no aprobación/oferta/compromiso, decisión final del banco |
| Solo mercado US, USD, inglés | **RD$: US$: EUR:**, ES (con ruta EN futura), perfiles A–F de residencia y G–O de actividad, checklist por país de residencia |

## Decisión
Adoptar de Grove: **embudo de un solo CTA, promesa cuantificada ($0 / ~5 min / sin buró en la calculadora), proceso en 4 pasos, resultados orientados al comprador, confianza humana, FAQ que maneja objeciones y CTA final.** Rechazar: ambigüedad crediticia, relleno repetitivo, placeholders legales y el modelo de originador único — KalificaRD es independiente y multibanco por diseño.

**Implementación:** aplicada en `src/app/page.tsx` (hero con chips de promesa, proceso 4 pasos, sección de resultados, confianza/independencia, FAQ ampliado con precalificación vs aprobación bancaria, CTA final y divulgación).
