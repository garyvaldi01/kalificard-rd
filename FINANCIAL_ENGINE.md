# KalificaRD — Motor financiero determinista

> Motor puro: `(entradas decimales) → (resultado)`, sin red, sin reloj, sin BD, sin aleatoriedad. Versión inicial: `engine_version = "1.0.0"`. Toda fórmula cambia ⇒ nueva versión. Todo redondeo monetario: `ROUND_HALF_UP` al exponente de la moneda (ISO 4217 vía tabla en código: DOP/USD/EUR = 2, JPY = 0, etc.). Precisión intermedia: `Decimal` con ≥28 dígitos; **prohibido `float`** en cualquier ruta de dinero. Serialización JSON: decimales como *string*.

**Principio rector:** ningún porcentaje bancario es universal. Todo % vive en `bank_param_version` por banco y versión (§ `DATABASE_SCHEMA.md` 2.7). **Vacío = `NO DISPONIBLE`** — nunca se sustituye por 0 ni por un valor “típico”.

---

## 1. Entradas (todas explícitas, con procedencia)

| Entrada | Origen | Notas |
|---|---|---|
| Ingresos mensuales (bruto/neto, por concepto y frecuencia) | Perfil C/D con `include_in_calc` | El motor lista qué incluyó y qué excluyó |
| Deudas mensuales vigentes (por deuda, con `replaces_with_new`) | Perfil F | Pago mensual declarado, no saldo |
| Activo líquido disponible para inicial | Perfil G | Moneda declarada |
| Precio del inmueble, monto, plazo (meses), moneda | Sección I/J + escenario | |
| Tasa y tipo (`NOMINAL_ANNUAL`/`EFFECTIVE_ANNUAL`) | Parámetro del banco **o** tasa manual del escenario* | *Manual = hipótesis del consultor, etiquetada `HIPOTETICA_NO_BANCO` |
| Inicial mínima %, LTV máx., DTI máx., gastos | Parámetro del banco (nullable) | Vacío ⇒ `NO DISPONIBLE` |
| FX (base, cotizada, tasa, fecha, fuente) | `fx_rate` copiado al escenario | Sin FX no hay conversión (§6) |

## 2. Normalización de ingresos

Cada ingreso recurrente se convierte a **mensual en su moneda** antes de cualquier suma:

- Mensual declarado → ×1. Anual → ÷12. Diario/semanal/quincenal → ×(días promedio configurado en el campo; si la periodicidad no es convertible sin ambigüedad, el campo se marca no incluido con motivo).
- Variable (comisiones, horas extra, negocio propio): promedio de los últimos N meses declarados (N en C07; si N ausente y hay periodicidad variable ⇒ **excluido con motivo**, no se inventa N).
- `ingreso_mensual_total[m] = Σ incluidos` por moneda `m`. Nunca se suman monedas distintas sin FX.

Se calculan **dos bases** y se etiqueta cuál se usa: bruta (C01…) y neta (C02…). El DTI de referencia usa la **bruta** si existe; si solo hay neta, el resultado se titula `DTI_SOBRE_INGRESO_NETO` (transparencia, no corrección silenciosa).

## 3. DTI y ratios (definiciones exactas)

Sea `I` = ingreso mensual de la base elegida (>0), `D_act` = Σ cuotas mensuales vigentes excluidas las marcadas `replaces_with_new=true` en el escenario prospectivo, `C_prop` = cuota total mensual propuesta (§4: capital+intereses **+ seguros/comisiones mensuales configuradas** del banco).

- `DTI_actual = D_act / I` (sin vivienda nueva).
- `DTI_prospectivo = (D_act + C_prop) / I`.
- `HousingRatio = C_prop / I`.
- Resultados como porcentaje con 4 decimales internos; presentación 2 decimales.
- **Casos límite:** `I = 0` o sin ingresos incluidos ⇒ ratios `NO DISPONIBLE` (jamás ∞/999%); `I < 0` = inválido (bloqueante); deuda sin cuota mensual declarada ⇒ excluida con motivo visible (el DTI se etiqueta “sobre deudas declaradas completas” solo si no hubo exclusiones).

## 4. Cuota — amortización francesa (sistema francés)

Datos: principal `P ≥ 0` (moneda del préstamo), tasa anual `T` (%), plazo `n` meses enteros ≥1, tipo de tasa.

Tasa mensual:
- Si `NOMINAL_ANNUAL`: `r = T / 100 / 12`.
- Si `EFFECTIVE_ANNUAL`: `r = (1 + T/100)^(1/12) − 1` (potencia racional vía `ln/exp` en `Decimal` o `float` solo como paso intermedio re-cuantizado — **preferir** cálculo con `Decimal` y documentar la vía al implementar; el test dorado fija el valor).

Cuota fija (capital + interés):
```
si r = 0:  C = P / n
si r > 0:  C = P · r / (1 − (1+r)^(−n))
```
Redondeo: `C` se cuantiza a la moneda al exponerse; el cronograma usa la cuota **ya cuantizada** y ajusta la última cuota para cerrar el saldo en cero exactamente (§7 tests).

Cronograma (para totales): `interés_t = saldo_(t−1) · r`; `capital_t = C − interés_t`; `saldo_t = saldo_(t−1) − capital_t`. Totales: `total_pagado = Σ cuotas`, `total_intereses = total_pagado − P`.

**Ejemplo de verificación (test dorado):** `P = 1,000,000.00`, `T = 12.00% NOMINAL_ANNUAL` (`r = 0.01`), `n = 360` ⇒ `C = DS 10,286.13` (DOP, 2 dec.). P=5,000,000, misma tasa, n=180 ⇒ `C = 60,008.40`.

**Casos límite:** `P = 0` ⇒ `C = 0` (válido, no error); `n ≤ 0` o no entero ⇒ inválido bloqueante; `T < 0` ⇒ inválido; `T` ausente ⇒ cuota `NO DISPONIBLE` (no se asume tasa); `r` diminuta pero >0 ⇒ fórmula general (no rama especial salvo `r` exactamente 0).

## 5. Capacidad de compra, inicial y caja

### 5.1 Inicial requerida (por precio `V`)
Componentes **solo si configurados** (se listan los usados y los ausentes):
- `inicial_pct_requerida = V · down_payment_min_percent / 100` (si `%` presente).
- `inicial_ltv_requerida = V · (1 − max_ltv_percent/100)` (si LTV presente; exige `0 < LTV ≤ 100`, si no ⇒ inválido del parámetro, se reporta y no se usa).
- `inicial_fija_minima` (monto fijo configurado, si presente).
`inicial_requerida = máx(componentes presentes)`; si ninguno presente ⇒ `NO DISPONIBLE`. No se suman entre sí: son tres formas de expresar un mínimo, se toma el mayor y se dice de cuál viene. Caja disponible para inicial: `caja = activo_líquido_declarado(G03 o Σ G incluidos) − gastos_cierre_upfront_en_efectivo` (si los gastos son `NO DISPONIBLE`, la caja se muestra **sin restar** y etiquetada como tal; la reserva de emergencia G04 **no** se resta automáticamente: se muestra como referencia separada, porque decidirla es criterio del consultor, no del banco).
`brecha_inicial = inicial_requerida − caja` (positiva = falta; negativa = excedente). `ahorro_mensual_para_cerrar_brecha = brecha / plazo_ahorro_meses` solo si el escenario declara plazo >0; si no, `NO DISPONIBLE`.

### 5.2 Capacidad máxima (solo con parámetros existentes)
Capacidad de pago mensual para vivienda:
```
si max_dti_percent presente:  cap_dti = I · max_dti/100 − D_act
si max_housing_ratio presente: cap_hr = I · max_housing/100
capacidad_mensual = mín(caps presentes)   (si ninguno ⇒ capacidad por ingreso NO DISPONIBLE)
```
Principal máximo por ingreso = préstamo cuya cuota (con la tasa/plazo del escenario) = `capacidad_mensual`, despejando §4:
```
P_max_ingreso = capacidad_mensual · (1 − (1+r)^(−n)) / r     (r>0);  = capacidad_mensual · n  (r=0)
P_max_ltv     = V · max_ltv_percent/100                       (si LTV y V presentes)
P_max_banco   = loan_amount_max configurado                   (si presente)
P_max         = mín(P_max_* presentes);  si ninguno ⇒ NO DISPONIBLE
precio_max_por_caja = caja_para_inicial + P_max  (solo lectura con gastos ya tratados en §5.1)
```
Frontera: `capacidad_mensual ≤ 0` ⇒ capacidad de compra `0` con motivo (“sin capacidad según parámetros configurados”), no negativa. Precio objetivo y PMax son conceptos distintos: el motor nunca “ajusta” el precio del inmueble; reporta ambos.

### 5.3 Gastos de cierre (configurables, por banco)
Por cada `bank_fee_item`:
- `PERCENT_OF_PRICE`: `V · pct/100` · `PERCENT_OF_LOAN`: `P · pct/100` · `FIXED_AMOUNT`: monto fijo.
Totales **separados por timing** y nunca mezclados: `gastos_upfront` (afecta caja), `gastos_financed` (se suma al principal solo si el escenario/banco lo declara financiable ⇒ genera nuevo `P` y nueva cuota; se recalcula en cadena explícita y se etiqueta), `recurrentes_mensuales` (entran a `C_prop` en §3). Sin filas ⇒ total `NO DISPONIBLE` en cada timing que corresponda. Moneda de cada cargo: si difiere de la del préstamo, se convierte con el FX del snapshot o se reporta en su moneda sin sumar.

## 6. FX con trazabilidad

Convención: `fx_rate` = unidades de cotizada por 1 de base. `monto_cotizada = monto_base · rate`; inversa: `monto_base = monto_cotizada / rate`. Sin atajos “1 USD = 58” ni tasas del motor: **toda** conversión usa una fila `fx_rate` copiada al snapshot con `{base, quote, rate, rate_date, source, source_reference}`. Sin par directo: el motor **no** triangula en silencio en el MVP (reporta `FX_NO_DISPONIBLE`); triangulación futura exige nueva versión del motor y registro de ambos tramos. Tasa ≤0 o fecha futura ⇒ inválida bloqueante. Antigüedad: si la org configura `fx_max_age_days`, una tasa más vieja genera alerta visible (no invalida el cálculo histórico ya guardado). Redondeo: convertir con precisión completa y cuantizar solo el resultado final a la moneda destino.

## 7. Determinismo y reproducibilidad
`input_snapshot` canónico (claves ordenadas, decimales como string, sin marcas temporales de ejecución dentro de los datos calculables) → `SHA-256` = `input_hash`. Mismo input + misma `engine_version` ⇒ mismo output y mismo hash, siempre (test de idempotencia obligatorio). El PDF y la UI leen el snapshot; nunca “recalculan” para mostrar.

## 8. Evaluación multi-banco — 5 estados (nunca probabilidad)

Por banco: se evalúa cada regla **configurada** (p. ej.: DTI_prospectivo ≤ máx, Housing ≤ máx, LTV = P/V ≤ máx, P entre mín/máx, n entre mín/máx, I ≥ ingreso mínimo, inicial ≥ requerida, antigüedad L02 ≥ mínima si está configurada, tipo de inmueble elegible si está configurado). Cada regla: `PASS | FAIL | UNKNOWN` (UNKNOWN = parámetro o dato ausente). Agregación con precedencia:

```
1. si faltan datos del expediente para evaluar alguna regla CONF. ⇒ NO_EVALUABLE_SIN_DATOS_EXPEDIENTE
2. si el banco no tiene versión vigente o ninguna regla es evaluable ⇒ NO_EVALUABLE_SIN_DATOS_BANCO
3. si alguna regla evaluable = FAIL                                  ⇒ NO_COMPATIBLE_PARAMS_CONOCIDOS
4. si todo lo evaluable pasa pero ≥1 regla es UNKNOWN                ⇒ COMPATIBLE_PARCIAL_INFO_INSUFICIENTE
5. si todo aplica y todo = PASS                                      ⇒ COMPATIBLE_PARAMS_CONOCIDOS
```
Orden entre 1 y 2: si ambos aplican, manda `..._SIN_DATOS_EXPEDIENTE` (el usuario puede corregir sus datos; el mensaje orienta la acción). La cuota de un banco con tasa `NO DISPONIBLE` es `null` aunque el estado sea parcial. Mediciones del expediente vs parámetros: todo en la **moneda del parámetro** vía FX del snapshot; sin FX ⇒ esa regla = `UNKNOWN` con motivo `FX_NO_DISPONIBLE`.

**Prohibido terminantemente:** puntaje, probabilidad, “suerte”, semáforo verde=aprobado. La UI puede usar color neutro por estado y texto obligatorio (§9).

## 9. Textos obligatorios de interfaz (copiar al implementar)

- Global: “Escenarios y compatibilidad según parámetros configurados por su organización. Esto no es una preaprobación ni garantiza el otorgamiento de crédito por ninguna entidad.”
- `NO DISPONIBLE`: “Dato no configurado para este banco. No se asume ningún valor.”
- Parcial: “Cumple los parámetros conocidos; faltan parámetros de este banco por configurar.”
- Aviso FX: “Conversión según tasa registrada el {rate_date} · fuente: {source}.”

## 10. Plan de tests (perfiles ficticios — ningún dato real)

Golden files numerados calculados de forma independiente (hoja/`Decimal` de referencia) y fijados en el repo de tests del motor:

| ID | Perfil ficticio | Qué verifica |
|---|---|---|
| T01 | Asalariado: Ibruto 120,000 DOP/mes, sin deudas, V=6,000,000, P=4,200,000, 12% nom. a 240 m, inicial disp. 1,800,000 | Cuota, DTI_actual=0, brecha inicial con/sin % banco |
| T02 | Comisionista: promedio 6 mde C03, un mes atípico declarado | Normalización de variables; exclusión si falta C07 |
| T03 | Ingreso 0 / sin ingresos incluidos | DTI `NO DISPONIBLE`, nunca ∞; capacidad bloqueada |
| T04 | Tasa 0% explícita confirmada | `C = P/n`; cronograma cierra en 0 |
| T05 | Tasa ausente (NULL) | Cuota `NO DISPONIBLE`; jamás tasa por defecto |
| T06 | Dólares: precio USD, ingreso DOP, FX presente | Conversión con trazabilidad completa en snapshot |
| T07 | Ídem sin FX | `FX_NO_DISPONIBLE`, sumas no mezcladas, reglas cruzadas UNKNOWN |
| T08 | Deuda marcada `replaces_with_new` | DTI prospectivo la excluye; DTI actual la incluye |
| T09 | Banco sin parámetros (versión vacía) | Estado `NO_EVALUABLE_SIN_DATOS_BANCO` |
| T10 | Banco con solo DTI máx. (pasa) | Estado `COMPATIBLE_PARCIAL_INFO_INSUFICIENTE` |
| T11 | Banco con DTI máx. incumplido | `NO_COMPATIBLE_PARAMS_CONOCIDOS` aunque cumpla todo lo demás |
| T12 | Plazos extremos 1 y 480 meses; P=0 | Sin división por cero; cuota de P=0 es 0 |
| T13 | Co-solicitante con ingresos en otra moneda | Consolidación solo vía FX; ambos `applicant_id` trazables |
| T14 | Gastos: 1% precio + fijo + mensual | Totales separados por timing; recurrente entra al DTI prospectivo |
| T15 | Consentimiento revocado | API rechaza escenario nuevo (error de dominio, no del motor) |

**Propiedades (property-based):** cuota monótona creciente en P y en T, decreciente en n; el cronograma siempre termina en saldo 0.00; `Σcapital = P`; jamás NaN/∞/`float` en salida; misma entrada ⇒ mismo `input_hash`. **Integración/API:** persistencia de snapshot, nueva versión al recalcular, budget de parámetros nuevos no altera escenarios viejos. **Seguridad:** aislamiento entre organizaciones (§ arquitectura 4.2) y rechazo de campos monetarios como número JSON no-string en endpoints financieros.

## 11. Casos límite consolidados (checklist del implementador)
División por ingreso 0; `r=0` exacto; `n=1`; redondeo de última cuota; LTV = 100% (inicial_ltv = 0) y >100% (parámetro inválido); DTI exactamente en el umbral (≤ pasa: comparación con el valor sin redondear, nunca con el % mostrado); FX inversa; montos enormes (precisión 28+ dígitos); moneda de exponente 0; tasa `EFFECTIVE_ANNUAL` (test dorado separado: TEA 12% ⇒ r = 1.12^(1/12)−1 ≈ 0.9489% mensual).
