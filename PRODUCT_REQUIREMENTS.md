# PRODUCT_REQUIREMENTS.md — KalificaRD (PRD)

**Versión:** 0.1.0 (MVP Fases 0–7) · **Fecha:** 2026-12-18 · **Estado:** en construcción por incrementos (ver ROADMAP.md)

## 1. Visión
La referencia dominicana de precalificación inmobiliaria independiente: transparente (fuente y fecha en cada dato bancario), accesible para la diáspora y el extranjero, y sin humo — nunca promete aprobación.

## 2. Usuario y perfiles (A–O)
- **Residencia:** dominicano en RD / EE. UU. / Europa / otro país; extranjero residente en RD / no residente.
- **Actividad:** asalariado, independiente/profesional autónomo, empresario/accionista, pensionado, rentista, inversionista, ingresos compartidos, recursos propios.
- **B2B:** inmobiliarias con panel multiempresa (SUPERADMIN, ADMINISTRADOR, AGENTE, ANALISTA, COMPRADOR).

## 3. Problema (evidencia: RESEARCH.md)
Ningún actor RD observable publica una calculadora DTI anónima; la capacidad se conoce solo tras entregar identidad y consentimiento a burós, o tras hablar con un asesor. La diáspora tiene canal telefónico/ferias, no autoservicio completo. KalificaRD ataca ese vacío con calculadora anónima + checklist por perfil + comparativa multibanco con fuentes.

## 4. Alcance MVP (implementado)
Landing + simulador anónimo · wizard 10 pasos adaptativo con guardado de progreso · motor determinista (DTI, cuota francesa, capacidad contado/financiada, FX trazable) · compatibilidad preliminar multibanco solo con datos oficiales verificados · subida privada de documentos por checklist de perfil · informe imprimible a PDF · panel con roles, aislamiento por organización y auditoría.

## 5. Fuera de alcance (deliberado)
Aprobación o probabilidad de aprobación bancaria · consulta/servicio de buró de crédito · tasas bancarias no publicadas · verificación automática de autenticidad documental · integraciones bancarias inventadas · impuestos hardcodeados (se configuran con fuente).

## 6. Reglas de producto no negociables
Disclaimer obligatorio en todo resultado/informe · dato bancario sin fuente oficial = “pendiente/no disponible” y no entra al motor como regla · IA futura solo extrae/clasifica/explica, nunca calcula ni aprueba · consentimiento granular (tratamiento ≠ compartir ≠ buró) · documento cargado ≠ documento auténtico.

## 7. Métricas de éxito del piloto (Fase 9)
% de expedientes que completan el wizard sin fricción por perfil · tiempo mediana a informe · % documentos obligatorios completados · inmobiliarias activas/semana · cero afirmaciones de aprobación en QA de copy · satisfacción (NPS) de diáspora y residentes.

## 8. Riesgos principales
Bloqueo 403 de 4 bancos (requiere verificación manual en sucursal) · revisión jurídica pendiente (172-13, 155-17, SB) · riesgo cambiario al comparar monedas (mitigado con FX trazable y escenarios) · obsolescencia de % publicados (revisión trimestral con fecha).
