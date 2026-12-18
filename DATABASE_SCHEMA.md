# KalificaRD — Modelo de datos

> Complementa `ARCHITECTURE.md` (ADR-002/004/005) y `FINANCIAL_ENGINE.md`.
> Convenciones globales: PK `uuid` generada por la aplicación; `created_at/updated_at timestamptz NOT NULL` (UTC); toda tabla de dominio lleva `organization_id NOT NULL`; dinero y tasas como `NUMERIC(20,6)` en BD (nunca `float`, nunca `money`); JSON solo para diffs de auditoría y snapshot canónico; borrado lógico `deleted_at` en expedientes/documentos, **nunca** en auditoría ni en versiones de banco/escenario.

## 1. Diagrama de relaciones (texto)

```
organization ──< org_membership >── user
organization ──< invitation
organization ──< bank ──< bank_param_version ──< bank_fee_item
organization ──< fx_rate
organization ──< case_file (expediente) ──< case_applicant        (titular / co-solicitante)
                                      ├──< profile_field_value   (valores A–O, ver §2.5)
                                      ├──< document ──< document_version
                                      ├──< consent_record
                                      └──< scenario ──< scenario_bank_result
                                                       └──< pdf_artifact
user ──< session        user ──< audit_log (actor)      organization ──< audit_log
case_file ──< audit_log (cuando aplica)     scenario ── input_hash + engine_version
```

## 2. Entidades

### 2.1 `organization`
| Campo | Tipo | Reglas |
|---|---|---|
| `id` | uuid PK | |
| `name`, `legal_name` | varchar(160) NOT NULL | |
| `slug` | varchar(80) | único global (subdominio futuro); minúsculas |
| `status` | enum `ACTIVE, SUSPENDED, ARCHIVED` | `SUSPENDED` bloquea login de sus miembros |
| `retention_policy_text` | text NULL | vacío = política no definida (se advierte, no se inventa) |
| `created_at, updated_at` | timestamptz | |

### 2.2 `user`
| Campo | Tipo | Reglas |
|---|---|---|
| `id` | uuid PK | |
| `email` | citext/varchar(254) | único global, normalizado minúsculas |
| `full_name` | varchar(160) NOT NULL | |
| `password_hash` | varchar NULL | NULL solo si `auth_provider <> 'local'`; Argon2id |
| `auth_provider` | enum `LOCAL, OIDC` NOT NULL | |
| `external_subject` | varchar(255) NULL | único por proveedor si presente |
| `mfa_secret_encrypted` | text NULL | fase 2; nunca en logs |
| `status` | enum `ACTIVE, DISABLED` | |
| `last_login_at` | timestamptz NULL | |
| `created_at, updated_at` | tz | |

### 2.3 `org_membership` y roles
Campos: `id`, `organization_id` FK, `user_id` FK, `role` enum, `status ACTIVE/DISABLED`, `joined_at`.
Único `(organization_id, user_id)`. Un usuario puede pertenecer a varias organizaciones con roles distintos.

Roles: `PLATFORM_ADMIN` (solo operador; no es membresía de org) · `ORG_OWNER` · `ORG_ADMIN` · `ANALYST` · `VIEWER_AUDITOR` · `CLIENT_INVITED`.

Matriz de permisos (✔ sí · — no · ◐ según configuración de la org):

| Acción | OWNER | ADMIN | ANALYST | VIEWER | CLIENT_INVITED |
|---|:---:|:---:|:---:|:---:|:---:|
| Gestionar miembros/roles (su org) | ✔ | ✔ | — | — | — |
| Configurar bancos y FX | ✔ | ✔ | — | — | — |
| Crear/editar expedientes y perfil A–O | ✔ | ✔ | ✔ | — | ◐ solo su expediente/secciones habilitadas |
| Subir documentos | ✔ | ✔ | ✔ | — | ◐ íd. |
| Verificar documentos | ✔ | ✔ | ✔ | — | — |
| Crear/ver escenarios, generar PDF | ✔ | ✔ | ✔ | — | ◐ ver (sin descargar PDF salvo habilitación) |
| Ver auditoría de su org | ✔ | ✔ | ◐ eventos propios | ✔ | — |
| Exportar/borrar expediente | ✔ | ◐ con OWNER | — | — | — (solicita) |

### 2.4 `invitation` y `session`
- `invitation`: `id, organization_id, email, role, token_hash` (nunca el token en claro), `case_file_id NULL` (invitaciones de solicitante acotadas a un expediente), `expires_at NOT NULL`, `accepted_at NULL`, `invited_by NULL`.
- `session`: `id, user_id, token_hash único, created_at, expires_at, revoked_at NULL, ip, user_agent`. Sin `organization_id`: el tenant activo se resuelve por membresía y se valida en cada request (ADR-003).

### 2.5 `case_file` (expediente) + perfil A–O

**`case_file`:** `id, organization_id, code` (secuencia legible por org, p. ej. `EXP-2026-000123`; único por org), `status` enum `DRAFT, IN_REVIEW, READY_FOR_SCENARIOS, ARCHIVED` (las transiciones se auditan), `property_purpose` (texto libre corto), `created_by`, `assigned_analyst_id NULL`, `archived_at NULL`, timestamps.

**`case_applicant`:** `id, organization_id, case_file_id, kind TITULAR|CO_APPLICANT, full_name, document_id_type/value` (sensible: visible solo a OWNER/ADMIN/ANALYST asignado), `created_at`. Soporta co-solicitante sin duplicar el expediente.

**Valores del perfil A–O:** en lugar de 15 tablas (frágil), tabla única tipada por código de campo + diccionario de metadatos en código/configuración:

`profile_field_value`: `id, organization_id, case_file_id, applicant_id NULL, section` enum `A..O`, `field_code varchar(40)` (p. ej. `C01`), `value_numeric NUMERIC(20,6) NULL`, `value_currency char(3) NULL`, `value_text text NULL`, `value_bool boolean NULL`, `verification_status DECLARADO|VERIFICADO|RECHAZADO`, `source_document_id NULL` (FK a `document` cuando el dato proviene de un documento), `include_in_calc boolean NOT NULL DEFAULT false` (decisión explícita del analista), `updated_by, updated_at`, `version int`. Único `(case_file_id, field_code, applicant_id)` por versión vigente; el histórico se conserva por `version` (nunca se sobrescribe sin dejar fila anterior — la UI edita creando versión).

> `include_in_calc=false` ⇒ el motor lo ignora y lo lista en `excluded_inputs` del snapshot. Moneda por valor monetario: prohibido sumar montos de distinta moneda sin FX (el motor bloquea, ver motor §6).

**Diccionario A–O** (el motor solo consume estos `field_code`; tipos/unidades definitivos al implementar, no cambiar sin nueva versión del motor):

| Sec. | Nombre | Campos clave (cód.), tipo/unidad | Relevancia |
|---|---|---|---|
| A | Identificación y contacto | A01 nombre, A02 tipo/doc. identidad, A03 fecha nac., A04 nacionalidad, A05 teléfono, A06 email | Identidad; sin efecto en cálculo |
| B | Hogar | B01 dependientes (nº), B02 otros residentes aportantes (sí/no) | Contexto; no entra al DTI salvo que el analista incluya sus ingresos en C/D |
| C | Ingresos laborales | C01 salario bruto mensual, C02 salario neto mensual, C03 comisiones/promedios variables (periodicidad y meses de promedio), C04 horas extra recurrentes, C05 bonificaciones (frecuencia), C06 ingreso negocio propio mensual neto, C07 meses de historial usados | **Numerador DTI/capacidad** |
| D | Otros ingresos recurrentes | D01 pensión/jubilación mensual, D02 rentas recibidas, D03 remesas recurrentes, D04 otros (con `include_in_calc` explícito) | Numerador si se incluyen |
| E | Gastos del hogar declarados | E01 gastos mensuales declarados totales, E02 detalle por categoría (texto) | Contexto/confrontación; **no** resta del DTI en este MVP (el DTI usa deudas, § motor) |
| F | Deudas y obligaciones | F01..Fn: por deuda → tipo, acreedor, saldo, **cuota/pago mínimo mensual**, moneda, vigente sí/no. Una fila por deuda en tabla hija `case_debt` (ver abajo) | **Numerador DTI** |
| G | Activos líquidos | G01 cuentas/ahorros (moneda), G02 inversiones líquidas, G03 disponible para inicial (declarado), G04 reserva de emergencia (declarado) | Inicial y caja (§ motor) |
| H | Patrimonio no líquido | H01 inmuebles (valor, gravamen), H02 vehículos, H03 otros activos | Contexto; no suma a la caja salvo venta declarada en G03 |
| I | Objetivo de compra | I01 tipo de inmueble, I02 precio objetivo (moneda), I03 ubicación/provincia, I04 uso (vivienda/inversión), I05 estado (nuevo/usado/planos) | Precio = base de LTV/cuota |
| J | Financiamiento deseado | J01 monto deseado (moneda), J02 plazo deseado (meses), J03 moneda preferida, J04 inicial deseado, J05 cuota máxima deseada declarada | Escenario por defecto propuesto (editable) |
| K | Historial crediticio **declarado** | K01 atrasos >30/60/90 días (sí/no y fecha), K02 deudas castigadas, K03 garantías otorgadas | Contexto obligatorio para el analista; **nunca** puntúa ni aprueba (no hay bureau en MVP) |
| L | Empleo y estabilidad | L01 tipo de contrato, L02 antigüedad (meses), L03 empleador (razón social), L04 sector | Contexto; algunos bancos configuran antigüedad mínima |
| M | Documentación y verificación | derivado de `document` (§2.6): estado por sección | Trazabilidad |
| N | Consentimientos y declaraciones | derivado de `consent_record` (§2.9) | Puerta de proceso |
| O | Preferencias y notas | O01 moneda de presentación preferida, O02 tolerancia declarada, O03 notas del analista (texto, nunca cifras) | Presentación |

`case_debt`: `id, organization_id, case_file_id, applicant_id, creditor_name, debt_type` enum libre controlado (`HIPOTECA_ACTUAL, PRESTAMO_PERSONAL, VEHICULO, TARJETA, OTRO`), `balance_amount, balance_currency, monthly_payment_amount, monthly_payment_currency, is_active bool, replaces_with_new boolean` (si la deuda actual se saldará con la nueva compra — afecta al DTI prospectivo, ver motor), timestamps.

### 2.6 `document` y `document_version`
- `document`: `id, organization_id, case_file_id, category_section A–O NULL, category_label` (p. ej. “Carta salarial”, “Estado bancario”, “Título/contrato”, “Identificación”), `status` enum `PENDING_VERIFICATION, VERIFIED, REJECTED, SUPERSEDED`, `required bool`, `uploaded_by`, timestamps.
- `document_version`: `id, document_id, organization_id, version int, storage_driver, storage_key único, original_filename, mime_sniffed, size_bytes, sha256 char(64), scan_status PENDING|CLEAN|FLAGGED|SKIPPED_NO_SCANNER, uploaded_by, created_at`. Único `(document_id, version)`. Una versión nueva ⇒ la anterior queda `SUPERSEDED` conservada (no se borra el binario en MVP).
- Límites validados en API (§ arquitectura §5): MIME lista blanca por sniffing, tamaño máx. configurable.

### 2.7 `bank`, `bank_param_version`, `bank_fee_item` (configuración bancaria)
**`bank`:** `id, organization_id, display_name, legal_name NULL, status ACTIVE/INACTIVE, notes NULL`. Único `(organization_id, display_name)` activo.

**`bank_param_version`** (inmutable; editar = nueva versión): `id, organization_id, bank_id, version int, effective_from date NOT NULL, effective_to date NULL, param_status` enum `COMPLETE_REFERENCE, PARTIAL_REFERENCE, INCOMPLETE` (derivado de campos nulos al publicar; lo fija el servicio, no el usuario), `source_reference text` (documento/URL/nota de donde salió el dato; obligatorio), `entered_by, confirmed_by NULL, confirmed_at NULL`, `created_at`. Único `(bank_id, version)`; solapes de vigencia prohibidos por validación de servicio + índice de exclusión en PG (en SQLite, validación de servicio).

Columnas **todas anulables** (vacío = `NO DISPONIBLE`, ADR-004):
`loan_rate_percent_annual NUMERIC NULL`, `loan_rate_type` enum `NOMINAL_ANNUAL, EFFECTIVE_ANNUAL, NULL`, `loan_rate_explicit_zero bool NOT NULL DEFAULT false` (desambigua 0 real de vacío), `down_payment_min_percent NUMERIC NULL`, `max_ltv_percent NUMERIC NULL`, `min_down_payment_fixed_amount NUMERIC NULL + currency`, `loan_amount_min/max NUMERIC NULL + currency`, `term_months_min/max int NULL`, `min_monthly_income_amount NUMERIC NULL + currency`, `max_dti_percent NUMERIC NULL`, `max_housing_ratio_percent NUMERIC NULL`, `insurance_monthly_percent_on_loan NULL`, `insurance_monthly_fixed_amount NULL`, `employment_min_months int NULL`, `eligible_property_types text NULL` (CSV/enum controlado), `notes NULL`.

**`bank_fee_item`** (gastos de cierre/comisiones por banco): `id, organization_id, bank_param_version_id, code, label, fee_type` enum `PERCENT_OF_PRICE, PERCENT_OF_LOAN, FIXED_AMOUNT`, `value_percent NUMERIC NULL`, `fixed_amount NUMERIC NULL`, `currency char(3) NULL`, `timing` enum `UPFRONT, FINANCED, MONTHLY`, `is_optional bool`. Valida: porcentaje ⇒ `value_percent NOT NULL`; fijo ⇒ `fixed_amount + currency NOT NULL`. Lista vacía ⇒ gastos `NO DISPONIBLE` (jamás 0 por defecto; un cargo 0 exige fila explícita con `0` confirmado).

### 2.8 `fx_rate` (FX con trazabilidad)
`id, organization_id, base_currency char(3), quote_currency char(3), rate NUMERIC(20,8) NOT NULL` (unidades de cotizada por 1 base), `rate_date date NOT NULL, source varchar(120) NOT NULL, source_reference text NOT NULL, entered_by, created_at`. Único `(org, base, quote, rate_date, source)`. Sin scraping en MVP: carga manual con fuente citada. El escenario guarda **copia** del tipo usado (no referencia viva).

### 2.9 `consent_record`
`id, organization_id, case_file_id, applicant_id NULL, purpose` enum `PROCESS_CASE, SHARE_WITH_BANK, CONTACT, DOCUMENT_REVIEW, OTHER`, `purpose_detail text`, `consent_text_version varchar(20), consent_text_hash char(64)`, `status GRANTED|REVOKED`, `granted_at, revoked_at NULL, channel` (p. ej. `IN_PERSON, ELECTRONIC_FORM`), `evidence_document_id NULL`, `captured_by`. Reglas: sin `PROCESS_CASE` vigente no se crean escenarios ni se comparten documentos; revocar bloquea usos nuevos al instante y se audita (el histórico y la auditoría se conservan).

### 2.10 `scenario` y `scenario_bank_result`
**`scenario`:** `id, organization_id, case_file_id, name, version int, status` enum `DRAFT, CALCULATED, LOCKED_FOR_PDF, SUPERSEDED`, `input_snapshot JSONB→JSON` (canónico: perfil incluido, precio, monto, plazo, moneda, tipo de tasa, FX copiado, referencia a versión de parámetros), `input_hash char(64)`, `engine_version varchar(20)`, `output_snapshot JSON` (cifras + `unavailable` lista + ingresos/deudas excluidos), `created_by, created_at`. Inmutable salvo `status`; recalcular = versión nueva. Único `(case_file_id, version)`.

**`scenario_bank_result`:** `id, organization_id, scenario_id, bank_id, bank_param_version_id NULL, compatibility_status` enum de 5 estados (§ motor), `evaluation_detail JSON` (regla por regla: PASS/FAIL/UNKNOWN con umbral usado y valor del expediente), `monthly_payment_amount NULL` (NULL si desconocido), `created_at`. Una fila por banco evaluado por escenario.

### 2.11 `pdf_artifact`
`id, organization_id, scenario_id, template_version varchar(20), storage_key, sha256, size_bytes, generated_by, created_at`. El PDF nunca se regenera sobre un escenario `LOCKED_FOR_PDF`: se crea artefacto nuevo si cambia la plantilla.

### 2.12 `audit_log`
`id, organization_id, actor_user_id NULL` (NULL = sistema), `action varchar(80)` (vocabulario cerrado en código: `AUTH_LOGIN, CASE_CREATE, PROFILE_UPDATE, DOCUMENT_UPLOAD, DOCUMENT_DOWNLOAD, SCENARIO_CREATE, BANK_PARAM_CREATE, FX_CREATE, CONSENT_GRANT, CONSENT_REVOKE, PDF_GENERATE, MEMBER_ROLE_CHANGE…`), `entity_type, entity_id NULL`, `case_file_id NULL`, `before_diff JSON NULL, after_diff JSON NULL` (redactado), `ip inet/varchar NULL, user_agent NULL`, `prev_hash char(64) NULL, entry_hash char(64) NOT NULL, created_at`. Índice `(organization_id, created_at)` y `(case_file_id, created_at)`. Append-only (§ arquitectura §6).

## 3. Integridad entre organizaciones (clave)
FKs simples en `minimal`, **FKs compuestas `(organization_id, <padre>_id)`** en PG para que ni por error de código filas de Org A referencien a Org B. Índices en toda FK y en `(organization_id, case_file_id)`. Unicidades de negocio: `case_file(org, code)`, `scenario(case_file, version)`, `bank_param_version(bank, version)`, `document_version(document, version)`, `profile_field_value(case_file, field_code, applicant, version)`.

## 4. Migraciones y versionado de dominio
Alembic, una cadena válida en PG y SQLite (sin tipos solo-PG en MVP: `JSON` en vez de `JSONB` a nivel modelo — PG lo mapea a `jsonb` vía variante, cuidado al implementar). Cambios en diccionario A–O o en fórmulas exigen `engine_version` nueva y nota en `FINANCIAL_ENGINE.md`; jamás reinterpretar snapshots viejos.

## 5. Datos que NO se almacenan
Contraseñas en claro, tokens en claro, puntaje/probabilidad de aprobación, % bancarios “de referencia universal”, contenido íntegro de documentos en BD (solo metadatos + hash), datos de bureau (no existe integración MVP), saldos bancarios reales más allá de lo declarado en G.
