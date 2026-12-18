# TESTING.md — KalificaRD

## Comando
```bash
npm test           # Vitest — motor financiero y reglas (actual: 16 tests)
npm run typecheck  # tsc --noEmit
npm run build      # build de producción Next.js
```
No se declara una fase terminada sin tests verdes + build verde.

## Cobertura actual (`tests/financial-engine.test.ts`, 16 tests)
- **Cuota (amortización francesa):** caso dorado RD$1,000,000 al 10%/20 años ≈ 9,650.22; tasa 0% lineal; principal 0; rechazo de plazo 0 y negativos; inversa préstamo↔cuota.
- **FX trazable:** convierte conservando traza (origen/destino/tasa/fuente/fecha); rechaza tasa 0 y fuente vacía (nada inventado). La tasa 60 de los tests es fixture ficticia.
- **Perfiles ficticios:** dominicano empleado (DTI 12.5%, cuota de escenario), ingreso 0 → DTI `null` + “insufficient” (nunca 0% falso), sin consentimiento → advertencia de borrador, comprador de contado con reserva y costos configurables.
- **Checklist documental por perfil:** empleado pide carta/nómina; contado no exige obligaciones; pensionado no recibe carta de trabajo.
- **Multibanco:** sin fuente verificada jamás devuelve “cumple”; exceso sobre máximo publicado → “no cumple criterio identificado”.

## Plan de expansión (Fase 7/9)
Tests T01–T15 de FINANCIAL_ENGINE.md con paridad al portar a Python si aplica · conversión EUR/USD con fixtures históricos · permisos y aislamiento entre organizaciones (negativos: agente de otra org no ve expediente) · validación de archivos (tipo/tamaño/vacío) · generación de PDF · recorrido móvil (responsive) y modos de error/vacío · accesibilidad básica (foco visible, reduced-motion ya en CSS).

## Datos de prueba
Solo perfiles **ficticios**. Ninguna información financiera real de terceros en tests ni en el repo.
